import { useEffect, useMemo, useRef, useState } from "react";
import {
  ref,
  onValue,
  push,
  query,
  orderByChild,
  limitToLast,
  remove,
  update,
  set,
  onDisconnect,
} from "firebase/database";
import { db } from "../firebase";
import { compressImage } from "../lib/security";
import { decryptText, encryptText } from "../lib/crypto";
import useCall from "../lib/useCall";
import useRecorder, { readAsDataURL } from "../lib/useRecorder";
import {
  chatDisplay,
  chatTypeLabel,
  isPremium,
  memberCount,
} from "../lib/constants";
import AvatarContent from "./AvatarContent";
import StickerPanel from "./StickerPanel";
import MessageList from "./MessageList";
import CallOverlay from "./CallOverlay";

export default function ChatView({
  chat,
  profile,
  users,
  stickers,
  settings,
  onBack,
  onOpenProfile,
}) {
  const uid = profile.uid;
  const [messages, setMessages] = useState([]);
  const [texts, setTexts] = useState({});
  const [text, setText] = useState("");
  const [peerShop, setPeerShop] = useState(null);
  const fontPx = typeof settings?.fontSize === "number" ? settings.fontSize : 15;
  const draftsOn = settings?.drafts !== false;
  const chatBg = typeof settings?.chatBg === "string" ? settings.chatBg : "";
  const lightMode = settings?.theme === "light";
  const [panelOpen, setPanelOpen] = useState(false);
  const [panelTab, setPanelTab] = useState("stickers");
  const [search, setSearch] = useState("");
  const [draft, setDraft] = useState({ emoji: "😀", label: "", photo: "" });
  const [photoBusy, setPhotoBusy] = useState(false);
  const [bgBusy, setBgBusy] = useState(false);
  const [bot, setBot] = useState(null);
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const [replyTo, setReplyTo] = useState(null);
  const [editing, setEditing] = useState(null);
  const [msgSearchOpen, setMsgSearchOpen] = useState(false);
  const [msgQuery, setMsgQuery] = useState("");
  const [typingNames, setTypingNames] = useState([]);

  const endRef = useRef(null);
  const inputRef = useRef(null);
  const photoInputRef = useRef(null);
  const fileInputRef = useRef(null);
  const bgInputRef = useRef(null);
  const typingTimer = useRef(null);
  const cacheRef = useRef(new Map());

  const d = chatDisplay(chat, uid, users);
  const myRole = chat.members?.[uid]?.role || "member";
  const canPost = chat.type !== "channel" || myRole === "owner" || myRole === "admin";
  const peerPremium = chat.type === "direct" && isPremium(d.peer);

  const call = useCall({
    chatId: chat.id,
    uid,
    name: profile.name,
    canCall: chat.type === "direct",
    peerName: d.title,
  });
  const rec = useRecorder();

  const myStickers = useMemo(
    () =>
      Object.entries(stickers || {})
        .map(([id, s]) => ({ id, ...s }))
        .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)),
    [stickers]
  );

  const visibleStickers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return myStickers;
    return myStickers.filter((s) => (s.label || "").toLowerCase().includes(q));
  }, [myStickers, search]);

  function msgText(m) {
    if (!m) return "";
    if (m.textEnc && !m.text) {
      if (texts[m.id] !== undefined) return texts[m.id];
      return cacheRef.current.get(m.id) || "";
    }
    return m.text || "";
  }

  // Черновик сообщения.
  useEffect(() => {
    if (!draftsOn) return;
    try {
      const saved = localStorage.getItem(`desatka_draft_${chat.id}`);
      if (saved) setText(saved);
    } catch {
      // ignore
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chat.id]);

  useEffect(() => {
    if (!draftsOn) return;
    try {
      if (text) localStorage.setItem(`desatka_draft_${chat.id}`, text);
      else localStorage.removeItem(`desatka_draft_${chat.id}`);
    } catch {
      // ignore
    }
  }, [text, chat.id, draftsOn]);

  // Магазин собеседника для автоответчика.
  useEffect(() => {
    if (chat.type !== "direct" || !d.peerUid) return;
    const unsub = onValue(
      ref(db, `shops/${d.peerUid}`),
      (s) => setPeerShop(s.exists() ? s.val() : null),
      () => {}
    );
    return () => {
      unsub();
      setPeerShop(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chat.id, chat.type, d.peerUid]);

  // Автоответчик для бизнес-аккаунтов: отвечает на входящие сообщения.
  useEffect(() => {
    if (chat.type !== "direct" || !d.peerUid || !peerShop?.autoReply) return;
    const lastAutoAt = messages
      .filter((m) => m.autoReply === true)
      .reduce((mx, m) => Math.max(mx, m.createdAt || 0), 0);
    const pending = messages.find(
      (m) => m.senderId === uid && !m.autoReply && (m.createdAt || 0) > lastAutoAt
    );
    if (!pending) return;
    if (messages.some((m) => m.autoReply === true && m.replyTo === pending.id)) return;
    push(ref(db, `messages/${chat.id}`), {
      senderId: d.peerUid,
      senderName: d.peer?.name || "Автоответчик",
      senderAvatar: d.peer?.avatar || "🤖",
      type: "text",
      text: peerShop.autoReply,
      createdAt: Date.now(),
      autoReply: true,
      replyTo: pending.id,
    }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages, peerShop, chat.id, chat.type, uid, d.peerUid]);

  // Индикатор «печатает…» и очистка при выходе из чата.
  useEffect(() => {
    const tRef = ref(db, `typing/${chat.id}/${uid}`);
    try {
      onDisconnect(tRef).remove();
    } catch {
      // ignore
    }
    return () => {
      if (typingTimer.current) clearTimeout(typingTimer.current);
      remove(tRef).catch(() => {});
    };
  }, [chat.id, uid]);

  function onTextChange(e) {
    const v = e.target.value;
    setText(v);
    if (typingTimer.current) clearTimeout(typingTimer.current);
    const tRef = ref(db, `typing/${chat.id}/${uid}`);
    if (v.trim()) {
      set(tRef, Date.now()).catch(() => {});
      typingTimer.current = setTimeout(() => remove(tRef).catch(() => {}), 4000);
    } else {
      remove(tRef).catch(() => {});
    }
  }

  useEffect(() => {
    const unsub = onValue(
      ref(db, `typing/${chat.id}`),
      (s) => {
        const now = Date.now();
        const all = s.val() || {};
        const names = Object.entries(all)
          .filter(([k, at]) => k !== uid && typeof at === "number" && now - at < 5000)
          .map(([k]) => users?.[k]?.name || "Кто-то");
        setTypingNames(names);
      },
      () => {}
    );
    return unsub;
  }, [chat.id, uid, users]);

  // Сообщения чата в реальном времени.
  useEffect(() => {
    setMessages([]);
    setTexts({});
    cacheRef.current = new Map();
    setError("");
    const q = query(
      ref(db, `messages/${chat.id}`),
      orderByChild("createdAt"),
      limitToLast(250)
    );
    const unsub = onValue(
      q,
      (snap) => {
        const arr = [];
        snap.forEach((c) => {
          arr.push({ id: c.key, ...c.val() });
        });
        setMessages(arr);
        // Расшифровка зашифрованных сообщений.
        arr.forEach((m) => {
          if (!m.textEnc || m.text) return;
          if (cacheRef.current.has(m.id)) return;
          decryptText(chat.id, m.textEnc).then((t) => {
            cacheRef.current.set(m.id, t);
            setTexts((prev) => ({ ...prev, [m.id]: t }));
          });
        });
      },
      (err) => setError("Не удалось загрузить сообщения: " + err.message)
    );
    return unsub;
  }, [chat.id]);

  // Настройки бота для авто-ответов.
  useEffect(() => {
    if (chat.type !== "bot" || !chat.botId) return;
    const unsub = onValue(
      ref(db, `bots/${chat.botId}`),
      (s) => setBot(s.exists() ? { id: chat.botId, ...s.val() } : null),
      () => {}
    );
    return unsub;
  }, [chat.id, chat.botId, chat.type]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [messages.length, chat.id]);

  async function pushMessage(payload) {
    const body = { ...payload };
    if (body.type === "text" && typeof body.text === "string") {
      const plain = body.text;
      body.textEnc = await encryptText(chat.id, plain);
      body.text = "";
      body.enc = "aes-gcm";
    } else if (body.type === "image" && typeof body.text === "string" && body.text) {
      body.textEnc = await encryptText(chat.id, body.text);
      body.text = "";
      body.enc = "aes-gcm";
    }
    await push(ref(db, `messages/${chat.id}`), {
      senderId: uid,
      senderName: profile.name,
      senderAvatar: profile.avatar,
      createdAt: Date.now(),
      ...body,
    });
  }

  function botReply(payload) {
    if (chat.type !== "bot" || !bot) return;
    let reply = bot.defaultReply || "Я пока не понимаю такие сообщения. Напиши /start";
    const raw = (payload.text || "").trim().toLowerCase();
    if (payload.type === "sticker") {
      reply = "Классный стикер! 😎";
    } else if (payload.type === "image") {
      reply = "Классное фото! 📸";
    } else if (Array.isArray(bot.rules)) {
      const hit = bot.rules.find(
        (r) => r && r.trigger && raw.includes(r.trigger.toLowerCase().trim()) && r.reply
      );
      if (hit) reply = hit.reply;
    }
    setTimeout(() => {
      push(ref(db, `messages/${chat.id}`), {
        senderId: `bot:${bot.id}`,
        senderName: bot.name,
        senderAvatar: bot.avatar || "🤖",
        type: "text",
        text: reply,
        createdAt: Date.now(),
      }).catch(() => {});
    }, 650);
  }

  async function sendPayload(payload) {
    if (!canPost || sending) return;
    setSending(true);
    setError("");
    try {
      await pushMessage(payload);
      botReply(payload);
    } catch (err) {
      setError("Не удалось отправить: " + err.message);
    } finally {
      setSending(false);
    }
  }

  async function handleSendText(e) {
    e?.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || !canPost) return;

    if (editing) {
      try {
        const textEnc = await encryptText(chat.id, trimmed);
        await update(ref(db, `messages/${chat.id}/${editing.id}`), {
          text: "",
          textEnc,
          editedAt: Date.now(),
          edited: true,
        });
        cacheRef.current.set(editing.id, trimmed);
        setTexts((prev) => ({ ...prev, [editing.id]: trimmed }));
        setEditing(null);
        setText("");
      } catch (err) {
        setError("Не удалось изменить сообщение: " + err.message);
      }
      return;
    }

    setText("");
    remove(ref(db, `typing/${chat.id}/${uid}`)).catch(() => {});
    const reply = replyTo
      ? {
          id: replyTo.id,
          name: replyTo.senderName || "Пользователь",
          text: msgText(replyTo).slice(0, 120),
        }
      : null;
    setReplyTo(null);
    await sendPayload({ type: "text", text: trimmed, ...(reply ? { replyTo: reply } : {}) });
    inputRef.current?.focus();
  }

  function startReply(m) {
    setEditing(null);
    setReplyTo(m);
    inputRef.current?.focus();
  }

  function startEdit(m) {
    setReplyTo(null);
    setEditing(m);
    setText(msgText(m));
    inputRef.current?.focus();
  }

  async function deleteMessage(m) {
    setError("");
    try {
      await remove(ref(db, `messages/${chat.id}/${m.id}`));
    } catch (err) {
      setError("Не удалось удалить сообщение: " + err.message);
    }
  }

  async function toggleReaction(m, emoji) {
    setError("");
    try {
      const mine = !!m.reactions?.[emoji]?.[uid];
      await update(ref(db, `messages/${chat.id}/${m.id}/reactions/${emoji}`), {
        [uid]: mine ? null : true,
      });
    } catch (err) {
      setError("Не удалось поставить реакцию: " + (err.message || "опубликуй правила базы"));
    }
  }

  function cancelComposerMode() {
    setReplyTo(null);
    setEditing(null);
    setText("");
  }

  async function sendSticker(sticker) {
    await sendPayload({
      type: "sticker",
      text: "",
      sticker: {
        emoji: sticker.emoji || "🖼",
        label: sticker.label || "",
        photo: sticker.photo || "",
      },
    });
  }

  async function onStickerPhoto(e) {
    const file = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!file) return;
    setError("");
    if (!file.type.startsWith("image/")) {
      setError("Выбери фото для стикера.");
      return;
    }
    setPhotoBusy(true);
    try {
      const dataUrl = await compressImage(file, 512, 0.75);
      setDraft((d0) => ({ ...d0, photo: dataUrl }));
    } catch (err) {
      setError("Не удалось загрузить фото: " + (err.message || "ошибка"));
    } finally {
      setPhotoBusy(false);
    }
  }

  async function onChatPhoto(e) {
    const file = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!file) return;
    setError("");
    if (!file.type.startsWith("image/")) {
      setError("Выбери фото для сообщения.");
      return;
    }
    setPhotoBusy(true);
    try {
      const dataUrl = await compressImage(file, 1280, 0.72);
      setPanelOpen(false);
      await sendPayload({ type: "image", text: "", image: dataUrl });
    } catch (err) {
      setError("Не удалось загрузить фото: " + (err.message || "ошибка"));
    } finally {
      setPhotoBusy(false);
    }
  }

  async function startRecording() {
    setError("");
    await rec.start();
  }

  async function stopRecording() {
    const res = await rec.stop();
    if (!res) return;
    await sendPayload({
      type: "audio",
      text: "",
      audio: { data: res.dataUrl, dur: res.duration, mime: res.mime },
    });
  }

  async function onChatFile(e) {
    const file = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!file) return;
    setError("");
    if (file.type.startsWith("image/")) {
      setPhotoBusy(true);
      try {
        const dataUrl = await compressImage(file, 1280, 0.72);
        setPanelOpen(false);
        await sendPayload({ type: "image", text: "", image: dataUrl });
      } catch (err) {
        setError("Не удалось загрузить фото: " + (err.message || "ошибка"));
      } finally {
        setPhotoBusy(false);
      }
      return;
    }
    if (file.size > 1.5 * 1024 * 1024) {
      setError("Файл больше 1,5 МБ. Выбери файл поменьше.");
      return;
    }
    setPhotoBusy(true);
    try {
      const dataUrl = await readAsDataURL(file);
      setPanelOpen(false);
      await sendPayload({
        type: "file",
        text: "",
        file: {
          name: String(file.name || "файл").slice(0, 80),
          size: file.size || 0,
          mime: file.type || "application/octet-stream",
          data: dataUrl,
        },
      });
    } catch (err) {
      setError("Не удалось отправить файл: " + (err.message || "ошибка"));
    } finally {
      setPhotoBusy(false);
    }
  }

  async function onChatBg(e) {
    const file = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!file) return;
    setError("");
    if (!file.type.startsWith("image/")) {
      setError("Выбери фото для фона чата.");
      return;
    }
    setBgBusy(true);
    try {
      const dataUrl = await compressImage(file, 1600, 0.72);
      await update(ref(db, `settings/${uid}`), { chatBg: dataUrl });
    } catch (err) {
      setError("Не удалось поставить фон: " + (err.message || "ошибка"));
    } finally {
      setBgBusy(false);
    }
  }

  async function removeChatBg() {
    setBgBusy(true);
    setError("");
    try {
      await update(ref(db, `settings/${uid}`), { chatBg: null });
    } catch (err) {
      setError("Не удалось убрать фон: " + (err.message || "ошибка"));
    } finally {
      setBgBusy(false);
    }
  }

  async function saveSticker() {
    if (!draft.photo && !draft.emoji.trim() && !draft.label.trim()) {
      setError("Загрузи фото или выбери эмодзи для стикера.");
      return;
    }
    try {
      await push(ref(db, `stickers/${uid}`), {
        emoji: (draft.emoji || "🖼").trim().slice(0, 8) || "🖼",
        label: draft.label.trim().slice(0, 24),
        photo: draft.photo || "",
        createdAt: Date.now(),
      });
      setDraft({ emoji: "😀", label: "", photo: "" });
      setPanelTab("stickers");
    } catch (err) {
      setError("Не удалось сохранить стикер: " + err.message);
    }
  }

  async function deleteSticker(id) {
    try {
      await remove(ref(db, `stickers/${uid}/${id}`));
    } catch (err) {
      setError("Не удалось удалить стикер: " + err.message);
    }
  }

  function onKeyDown(e) {
    if (e.key === "Enter" && !e.shiftKey && settings?.enterToSend !== false) {
      e.preventDefault();
      handleSendText();
    }
  }

  function openPeerProfile(senderId) {
    if (!onOpenProfile || !senderId) return;
    if (senderId === uid) return;
    if (typeof senderId === "string" && senderId.startsWith("bot:")) return;
    onOpenProfile(senderId);
  }

  const hasText = text.trim().length > 0;

  const shownMessages = useMemo(() => {
    const q = msgQuery.trim().toLowerCase();
    if (!q) return messages;
    return messages.filter((m) => msgText(m).toLowerCase().includes(q));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages, msgQuery, texts]);

  const messagesStyle = chatBg
    ? {
        backgroundImage: `linear-gradient(${
          lightMode ? "rgba(255,255,255,0.72)" : "rgba(0,0,0,0.6)"
        }, ${lightMode ? "rgba(255,255,255,0.72)" : "rgba(0,0,0,0.6)"}), url("${chatBg}")`,
        backgroundSize: "cover",
        backgroundPosition: "center",
      }
    : undefined;

  return (
    <section className="chat-view">
      <header className="chat-head">
        <button className="btn-icon back-btn" onClick={onBack} aria-label="Назад">
          ←
        </button>
        <button
          type="button"
          className="chat-head-person"
          onClick={() => d.peerUid && onOpenProfile && onOpenProfile(d.peerUid)}
          disabled={!d.peerUid || !onOpenProfile}
        >
          <span className={"avatar avatar-lg" + (peerPremium ? " avatar-premium" : "")}>
            <AvatarContent value={d.avatar} fallback="💬" />
          </span>
          <span className="chat-head-info">
            <span className={"chat-title" + (peerPremium ? " name-premium" : "")}>
              {d.title}
              {peerPremium && <span className="badge-premium">PRO</span>}
            </span>
            <span className="chat-sub">
              {chat.type === "direct"
                ? d.peer?.status?.text
                  ? `${d.peer.status.emoji || "💬"} ${d.peer.status.text}`
                  : "личный чат"
                : chat.type === "bot"
                  ? "бот · отвечает автоматически"
                  : `${chatTypeLabel(chat)} · ${memberCount(chat)} участн.`}
            </span>
          </span>
        </button>
        <div className="chat-head-actions">
          {chat.type === "direct" && (
            <>
              <button
                type="button"
                className="btn-icon chat-head-btn"
                title="Аудиозвонок"
                aria-label="Аудиозвонок"
                disabled={!!call.call || !!call.incoming}
                onClick={() => call.startCall("audio")}
              >
                📞
              </button>
              <button
                type="button"
                className="btn-icon chat-head-btn"
                title="Видеозвонок"
                aria-label="Видеозвонок"
                disabled={!!call.call || !!call.incoming}
                onClick={() => call.startCall("video")}
              >
                🎥
              </button>
            </>
          )}
          <button
            type="button"
            className="btn-icon chat-head-btn"
            title="Поиск по сообщениям"
            aria-label="Поиск по сообщениям"
            onClick={() => {
              setMsgSearchOpen((v) => !v);
              setMsgQuery("");
            }}
          >
            ⌕
          </button>
          <button
            type="button"
            className="btn-icon chat-head-btn"
            title={chatBg ? "Сменить фон чата" : "Поставить фото на фон чата"}
            aria-label="Фон чата"
            disabled={bgBusy}
            onClick={() => bgInputRef.current?.click()}
          >
            {bgBusy ? "…" : "🖼"}
          </button>
          {chatBg && (
            <button
              type="button"
              className="btn-icon chat-head-btn"
              title="Убрать фон чата"
              aria-label="Убрать фон чата"
              disabled={bgBusy}
              onClick={removeChatBg}
            >
              ✕
            </button>
          )}
          <input
            ref={bgInputRef}
            type="file"
            accept="image/*"
            hidden
            onChange={onChatBg}
          />
        </div>
      </header>

      {msgSearchOpen && (
        <div className="msg-search-bar">
          <input
            type="search"
            value={msgQuery}
            onChange={(e) => setMsgQuery(e.target.value)}
            placeholder="Поиск в этом чате"
            autoFocus
          />
          <span className="msg-search-count">
            {msgQuery.trim() ? `Найдено: ${shownMessages.length}` : ""}
          </span>
        </div>
      )}

      <MessageList
        messages={messages}
        shownMessages={shownMessages}
        msgQuery={msgQuery}
        error={error || call.error || rec.error}
        chatType={chat.type}
        avatar={d.avatar}
        messagesStyle={messagesStyle}
        chatBg={chatBg}
        uid={uid}
        users={users}
        onOpenProfile={onOpenProfile}
        openPeerProfile={openPeerProfile}
        editing={editing}
        msgText={msgText}
        toggleReaction={toggleReaction}
        startReply={startReply}
        startEdit={startEdit}
        deleteMessage={deleteMessage}
        canPost={canPost}
        fontPx={fontPx}
        endRef={endRef}
      />

      {(rec.recording || typingNames.length > 0) && (
        <div className="typing-line">
          {rec.recording ? (
            <>
              ● Запись… {rec.seconds}s{" "}
              <button type="button" className="link-btn" onClick={rec.cancel}>
                Отмена
              </button>
            </>
          ) : (
            `${typingNames.slice(0, 2).join(", ")} печатает…`
          )}
        </div>
      )}

      {(replyTo || editing) && (
        <div className="reply-bar">
          <div className="reply-bar-info">
            <span className="reply-bar-title">
              {editing ? "Изменение сообщения" : `Ответ: ${replyTo?.senderName || "Пользователь"}`}
            </span>
            <span className="reply-bar-text">
              {editing ? msgText(editing) : msgText(replyTo)}
            </span>
          </div>
          <button
            type="button"
            className="btn-icon"
            onClick={cancelComposerMode}
            aria-label="Отменить"
            title="Отменить"
          >
            ✕
          </button>
        </div>
      )}

      {panelOpen && (
        <StickerPanel
          panelTab={panelTab}
          setPanelTab={setPanelTab}
          search={search}
          setSearch={setSearch}
          myStickers={myStickers}
          visibleStickers={visibleStickers}
          sendSticker={sendSticker}
          sendPayload={sendPayload}
          onStickerPhoto={onStickerPhoto}
          photoBusy={photoBusy}
          draft={draft}
          setDraft={setDraft}
          saveSticker={saveSticker}
          deleteSticker={deleteSticker}
          setPanelOpen={setPanelOpen}
        />
      )}

      {canPost ? (
        <form className="composer composer-glass" onSubmit={handleSendText}>
          <button
            type="button"
            className={"composer-round" + (panelOpen ? " composer-round-active" : "")}
            onClick={() => setPanelOpen((v) => !v)}
            title="Стикеры и вложения"
            aria-label="Стикеры и вложения"
          >
            <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
              <path
                d="M8 12.5l6.4-6.4a3 3 0 014.2 4.2l-8.2 8.2a4.5 4.5 0 01-6.4-6.4l8.1-8.1"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
          <div className="composer-pill">
            <textarea
              ref={inputRef}
              className="composer-input composer-input-glass"
              rows={1}
              value={text}
              onChange={onTextChange}
              onKeyDown={onKeyDown}
              placeholder={
                editing
                  ? "Изменить сообщение…"
                  : replyTo
                    ? "Ответить…"
                    : chat.type === "bot"
                      ? "Напиши боту…"
                      : "Сообщение"
              }
            />
            <button
              type="button"
              className="composer-inner-btn"
              onClick={() => {
                setPanelTab("emoji");
                setPanelOpen(true);
              }}
              title="Стикеры и эмодзи"
              aria-label="Стикеры и эмодзи"
            >
              <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
                <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="2" />
                <path d="M8 14c1 1.6 2.4 2.4 4 2.4s3-.8 4-2.4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                <circle cx="9" cy="10" r="1.2" fill="currentColor" />
                <circle cx="15" cy="10" r="1.2" fill="currentColor" />
              </svg>
            </button>
            <button
              type="button"
              className="composer-inner-btn"
              onClick={() => photoInputRef.current?.click()}
              disabled={photoBusy}
              title="Отправить фото"
              aria-label="Отправить фото"
            >
              {photoBusy ? "…" : "📷"}
            </button>
            <input
              ref={photoInputRef}
              type="file"
              accept="image/*"
              hidden
              onChange={onChatPhoto}
            />
            <button
              type="button"
              className="composer-inner-btn"
              onClick={() => fileInputRef.current?.click()}
              disabled={photoBusy}
              title="Отправить файл"
              aria-label="Отправить файл"
            >
              📎
            </button>
            <input ref={fileInputRef} type="file" hidden onChange={onChatFile} />
          </div>
          {hasText || editing ? (
            <button
              type="submit"
              className="composer-round composer-send"
              disabled={sending || !hasText}
              aria-label={editing ? "Сохранить" : "Отправить"}
            >
              <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
                <path d="M3 11.5L21 3l-8.5 18-2.6-7.4L3 11.5z" fill="currentColor" />
              </svg>
            </button>
          ) : rec.recording ? (
            <button
              type="button"
              className="composer-round composer-round-rec"
              onClick={stopRecording}
              title="Остановить запись и отправить"
              aria-label="Остановить запись и отправить"
            >
              ■ {rec.seconds}s
            </button>
          ) : (
            <button
              type="button"
              className="composer-round"
              onClick={startRecording}
              title="Записать голосовое сообщение"
              aria-label="Записать голосовое сообщение"
            >
              <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
                <rect x="9" y="3" width="6" height="11" rx="3" fill="none" stroke="currentColor" strokeWidth="2" />
                <path d="M6 11a6 6 0 0012 0M12 17v4M8 21h8" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              </svg>
            </button>
          )}
        </form>
      ) : (
        <div className="channel-lock">
          В этом канале публикуют только владелец и администраторы.
        </div>
      )}

      <CallOverlay
        call={call.call}
        incoming={call.incoming}
        onAccept={call.acceptCall}
        onDecline={call.hangUp}
        onHangUp={call.hangUp}
        onToggleMute={call.toggleMute}
        onToggleCamera={call.toggleCamera}
        localVideoRef={call.localVideoRef}
        remoteVideoRef={call.remoteVideoRef}
        peerAvatar={d.avatar}
      />
    </section>
  );
}
