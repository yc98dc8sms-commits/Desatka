import { useEffect, useMemo, useRef, useState } from "react";
import {
  ref,
  onValue,
  push,
  query,
  orderByChild,
  limitToLast,
  remove,
} from "firebase/database";
import { db } from "../firebase";
import { compressImage } from "../lib/security";
import {
  EMOJIS,
  chatDisplay,
  chatTypeLabel,
  formatTime,
  isPremium,
  memberCount,
} from "../lib/constants";
import AvatarContent from "./AvatarContent";

const QUICK_EMOJI = ["😍", "🔥", "👍", "😂", "🥰", "😎", "🎉", "💯"];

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
  const [text, setText] = useState("");
  const [peerShop, setPeerShop] = useState(null);
  const fontPx = typeof settings?.fontSize === "number" ? settings.fontSize : 15;
  const draftsOn = settings?.drafts !== false;
  const [panelOpen, setPanelOpen] = useState(false);
  const [panelTab, setPanelTab] = useState("stickers");
  const [search, setSearch] = useState("");
  const [draft, setDraft] = useState({ emoji: "😀", label: "", photo: "" });
  const [photoBusy, setPhotoBusy] = useState(false);
  const [bot, setBot] = useState(null);
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);

  const endRef = useRef(null);
  const inputRef = useRef(null);

  const d = chatDisplay(chat, uid, users);
  const myRole = chat.members?.[uid]?.role || "member";
  const canPost = chat.type !== "channel" || myRole === "owner" || myRole === "admin";
  const peerPremium = chat.type === "direct" && isPremium(d.peer);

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

  // Сообщения чата в реальном времени.
  useEffect(() => {
    setMessages([]);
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
    await push(ref(db, `messages/${chat.id}`), {
      senderId: uid,
      senderName: profile.name,
      senderAvatar: profile.avatar,
      createdAt: Date.now(),
      ...payload,
    });
  }

  function botReply(payload) {
    if (chat.type !== "bot" || !bot) return;
    let reply = bot.defaultReply || "Я пока не понимаю такие сообщения. Напиши /start";
    const raw = (payload.text || "").trim().toLowerCase();
    if (payload.type === "sticker") {
      reply = "Классный стикер! 😎";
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
    setText("");
    await sendPayload({ type: "text", text: trimmed });
    inputRef.current?.focus();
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
                ? "личный чат"
                : chat.type === "bot"
                  ? "бот · отвечает автоматически"
                  : `${chatTypeLabel(chat)} · ${memberCount(chat)} участн.`}
            </span>
          </span>
        </button>
      </header>

      <div className="messages">
        {error && <div className="chat-error">{error}</div>}
        {messages.length === 0 && !error && (
          <div className="messages-empty">
            <span className="messages-empty-icon">
              <AvatarContent value={d.avatar} fallback="💬" />
            </span>
            <p>
              {chat.type === "channel"
                ? "В канале пока нет публикаций."
                : chat.type === "bot"
                  ? "Напиши боту сообщение или команду, например /start."
                  : "Начни переписку — напиши первое сообщение."}
            </p>
          </div>
        )}

        {messages.map((m) => {
          const own = m.senderId === uid;
          const isBotMsg = typeof m.senderId === "string" && m.senderId.startsWith("bot:");
          const sender = users?.[m.senderId];
          const canOpen = !own && !isBotMsg && onOpenProfile;
          return (
            <div
              key={m.id}
              className={"msg-row" + (own ? " msg-own" : "") + (isBotMsg ? " msg-bot" : "")}
            >
              {!own && (
                <button
                  type="button"
                  className="msg-avatar-btn"
                  onClick={() => canOpen && openPeerProfile(m.senderId)}
                  disabled={!canOpen}
                  aria-label="Открыть профиль"
                >
                  <span className="avatar avatar-sm msg-avatar">
                    <AvatarContent value={m.senderAvatar || sender?.avatar} />
                  </span>
                </button>
              )}
              <div className="msg-col">
                {!own && (
                  <div className="msg-author">
                    <button
                      type="button"
                      className="msg-author-btn"
                      onClick={() => canOpen && openPeerProfile(m.senderId)}
                      disabled={!canOpen}
                    >
                      {m.senderName || "Пользователь"}
                    </button>
                    {isBotMsg && <span className="bot-tag">бот</span>}
                    {m.autoReply && <span className="bot-tag">автоответ</span>}
                  </div>
                )}

                {m.type === "gift" && m.gift ? (
                  <div className="gift-bubble">
                    <span className="gift-emoji">{m.gift.emoji || "🎁"}</span>
                    <span className="gift-info">
                      <span className="gift-title">Подарок «{m.gift.name || "Подарок"}»</span>
                      <span className="gift-price">💎 {m.gift.price || 0} Des</span>
                    </span>
                  </div>
                ) : m.type === "sticker" && m.sticker ? (
                  <div className="sticker-bubble sticker-plain">
                    {m.sticker.photo ? (
                      <img className="sticker-photo" src={m.sticker.photo} alt="Стикер" />
                    ) : (
                      <span className="sticker-emoji">{m.sticker.emoji}</span>
                    )}
                    {m.sticker.label && <span className="sticker-label">{m.sticker.label}</span>}
                  </div>
                ) : (
                  <div className="msg-bubble" style={{ fontSize: fontPx + "px" }}>
                    {(m.text || "").split("\n").map((line, i, arr) => (
                      <span key={i}>
                        {line}
                        {i < arr.length - 1 && <br />}
                      </span>
                    ))}
                  </div>
                )}

                <div className="msg-time">{formatTime(m.createdAt)}</div>
              </div>
            </div>
          );
        })}
        <div ref={endRef} />
      </div>

      {panelOpen && (
        <div className="sticker-panel sticker-panel-new">
          <div className="sp-head">
            <button
              type="button"
              className="sp-head-btn"
              title="Создать стикер"
              onClick={() => setPanelTab("maker")}
            >
              ＋
            </button>
            <button
              type="button"
              className={"sp-head-btn" + (panelTab === "stickers" ? " sp-head-active" : "")}
              title="Мои стикеры"
              onClick={() => setPanelTab("stickers")}
            >
              ▭
            </button>
            <button
              type="button"
              className={"sp-head-btn" + (panelTab === "emoji" ? " sp-head-active" : "")}
              title="Эмодзи"
              onClick={() => setPanelTab("emoji")}
            >
              ◷
            </button>
            <div className="sp-quick">
              {myStickers.slice(0, 5).map((s) => (
                <button
                  key={s.id}
                  type="button"
                  className="sp-quick-item"
                  onClick={() => sendSticker(s)}
                >
                  {s.photo ? <img src={s.photo} alt="" /> : s.emoji}
                </button>
              ))}
            </div>
          </div>

          <div className="sp-search-row">
            <div className="sp-search">
              <span>⌕</span>
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Поиск"
              />
              <span className="sp-search-ico">♡</span>
              <span className="sp-search-ico">👍</span>
              <span className="sp-search-ico">😀</span>
            </div>
            <button
              type="button"
              className="sp-close"
              onClick={() => setPanelOpen(false)}
              aria-label="Закрыть"
            >
              ✕
            </button>
          </div>

          {panelTab === "stickers" && (
            <div className="sp-body">
              <div className="sp-title">Популярные стикеры</div>
              <div className="sp-emoji-row">
                {QUICK_EMOJI.map((e) => (
                  <button
                    key={e}
                    type="button"
                    className="sp-emoji-btn"
                    onClick={() =>
                      sendPayload({
                        type: "sticker",
                        text: "",
                        sticker: { emoji: e, label: "", photo: "" },
                      })
                    }
                  >
                    {e}
                  </button>
                ))}
              </div>
              <div className="sp-title">Мои стикеры</div>
              {visibleStickers.length === 0 && (
                <div className="panel-empty">
                  {myStickers.length === 0
                    ? "Стикеров пока нет. Нажми «＋», загрузи фото с телефона и сохрани стикер."
                    : "Ничего не найдено."}
                </div>
              )}
              <div className="sp-grid">
                {visibleStickers.map((s) => (
                  <div key={s.id} className="sticker-cell">
                    <button
                      type="button"
                      className="sticker-btn sp-cell"
                      onClick={() => sendSticker(s)}
                      title="Отправить стикер"
                    >
                      {s.photo ? (
                        <img className="sticker-photo" src={s.photo} alt="" />
                      ) : (
                        <span className="sticker-emoji">{s.emoji}</span>
                      )}
                      {s.label && <span className="sticker-label">{s.label}</span>}
                    </button>
                    <button
                      type="button"
                      className="sticker-del"
                      onClick={() => deleteSticker(s.id)}
                      title="Удалить стикер"
                      aria-label="Удалить стикер"
                    >
                      ✕
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {panelTab === "emoji" && (
            <div className="sp-body">
              <div className="sp-title">Эмодзи</div>
              <div className="emoji-grid">
                {EMOJIS.map((e) => (
                  <button
                    key={e}
                    type="button"
                    className="emoji-btn"
                    onClick={() =>
                      sendPayload({
                        type: "sticker",
                        text: "",
                        sticker: { emoji: e, label: "", photo: "" },
                      })
                    }
                  >
                    {e}
                  </button>
                ))}
              </div>
            </div>
          )}

          {panelTab === "maker" && (
            <div className="sp-body">
              <div className="sp-title">Новый стикер</div>
              <div className="maker">
                <div className="maker-preview-wrap">
                  <div className="maker-preview">
                    {draft.photo ? (
                      <img className="sticker-photo" src={draft.photo} alt="" />
                    ) : (
                      <span className="sticker-emoji">{draft.emoji || "😀"}</span>
                    )}
                    {draft.label && <span className="sticker-label">{draft.label}</span>}
                  </div>
                </div>
                <div className="maker-form">
                  <label className="btn-primary btn-small btn-file">
                    {photoBusy ? "Загружаем…" : "📷 Фото с телефона"}
                    <input type="file" accept="image/*" onChange={onStickerPhoto} disabled={photoBusy} hidden />
                  </label>
                  {draft.photo && (
                    <button
                      type="button"
                      className="btn-ghost btn-small"
                      onClick={() => setDraft({ ...draft, photo: "" })}
                    >
                      Убрать фото
                    </button>
                  )}
                  <label className="field">
                    <span>Эмодзи или символы</span>
                    <input
                      type="text"
                      value={draft.emoji}
                      maxLength={8}
                      placeholder="😀"
                      onChange={(e) => setDraft({ ...draft, emoji: e.target.value })}
                    />
                  </label>
                  <label className="field">
                    <span>Подпись (необязательно)</span>
                    <input
                      type="text"
                      value={draft.label}
                      maxLength={24}
                      placeholder="Например: Топ!"
                      onChange={(e) => setDraft({ ...draft, label: e.target.value })}
                    />
                  </label>
                  <div className="maker-actions">
                    <button type="button" className="btn-primary" onClick={saveSticker}>
                      Сохранить стикер
                    </button>
                    <button
                      type="button"
                      className="btn-ghost"
                      onClick={() => setPanelTab("stickers")}
                    >
                      Отмена
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          <div className="sp-tabs">
            <div className="sp-tabs-pill">
              <button
                type="button"
                className={"sp-tab" + (panelTab === "stickers" ? " sp-tab-active" : "")}
                onClick={() => setPanelTab("stickers")}
              >
                Стикеры
              </button>
              <button
                type="button"
                className={"sp-tab" + (panelTab === "emoji" ? " sp-tab-active" : "")}
                onClick={() => setPanelTab("emoji")}
              >
                Эмодзи
              </button>
              <button
                type="button"
                className={"sp-tab" + (panelTab === "maker" ? " sp-tab-active" : "")}
                onClick={() => setPanelTab("maker")}
              >
                GIF
              </button>
            </div>
            <button
              type="button"
              className="sp-gear"
              title="Создать стикер"
              onClick={() => setPanelTab("maker")}
            >
              ⚙
            </button>
          </div>
        </div>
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
              onChange={(e) => setText(e.target.value)}
              onKeyDown={onKeyDown}
              placeholder={
                chat.type === "bot" ? "Напиши боту…" : "Сообщение"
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
          </div>
          {hasText ? (
            <button
              type="submit"
              className="composer-round composer-send"
              disabled={sending}
              aria-label="Отправить"
            >
              <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
                <path d="M3 11.5L21 3l-8.5 18-2.6-7.4L3 11.5z" fill="currentColor" />
              </svg>
            </button>
          ) : (
            <button
              type="button"
              className="composer-round"
              onClick={() => {
                setPanelTab("maker");
                setPanelOpen(true);
              }}
              title="Голосовые сообщения и стикеры"
              aria-label="Голосовые сообщения и стикеры"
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
    </section>
  );
}
