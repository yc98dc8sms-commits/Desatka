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
import {
  GRADIENTS,
  EMOJIS,
  chatDisplay,
  chatTypeLabel,
  formatTime,
  isPremium,
  memberCount,
} from "../lib/constants";

export default function ChatView({ chat, profile, users, stickers, onBack }) {
  const uid = profile.uid;
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState("");
  const [panelOpen, setPanelOpen] = useState(false);
  const [panelTab, setPanelTab] = useState("emoji");
  const [makerOpen, setMakerOpen] = useState(false);
  const [draft, setDraft] = useState({ emoji: "😀", label: "", bg: 0 });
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
        snap.forEach((c) => arr.push({ id: c.key, ...c.val() }));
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
      sticker: { emoji: sticker.emoji, label: sticker.label || "", bg: sticker.bg },
    });
  }

  async function saveSticker() {
    const emoji = (draft.emoji || "😀").trim().slice(0, 8) || "😀";
    try {
      await push(ref(db, `stickers/${uid}`), {
        emoji,
        label: draft.label.trim().slice(0, 24),
        bg: Number(draft.bg) || 0,
        createdAt: Date.now(),
      });
      setMakerOpen(false);
      setDraft({ emoji: "😀", label: "", bg: 0 });
      setPanelTab("my");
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
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSendText();
    }
  }

  return (
    <section className="chat-view">
      <header className="chat-head">
        <button className="btn-icon back-btn" onClick={onBack} aria-label="Назад">
          ←
        </button>
        <span className={"avatar avatar-lg" + (peerPremium ? " avatar-premium" : "")}>
          {d.avatar}
        </span>
        <div className="chat-head-info">
          <div className={"chat-title" + (peerPremium ? " name-premium" : "")}>
            {d.title}
            {peerPremium && <span className="badge-premium">👑 PRO</span>}
          </div>
          <div className="chat-sub">
            {chat.type === "direct"
              ? "личный чат"
              : chat.type === "bot"
                ? "бот · отвечает автоматически"
                : `${chatTypeLabel(chat)} · ${memberCount(chat)} участн.`}
          </div>
        </div>
      </header>

      <div className="messages">
        {error && <div className="chat-error">{error}</div>}
        {messages.length === 0 && !error && (
          <div className="messages-empty">
            <span className="messages-empty-icon">{d.avatar}</span>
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
          return (
            <div
              key={m.id}
              className={"msg-row" + (own ? " msg-own" : "") + (isBotMsg ? " msg-bot" : "")}
            >
              {!own && (
                <span className="avatar avatar-sm msg-avatar">{m.senderAvatar || "🙂"}</span>
              )}
              <div className="msg-col">
                {!own && (
                  <div className="msg-author">
                    {m.senderName || "Пользователь"}
                    {isBotMsg && <span className="bot-tag">бот</span>}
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
                  <div
                    className={"sticker-bubble" + (Number(m.sticker.bg) < 0 ? " sticker-plain" : "")}
                    style={
                      Number(m.sticker.bg) >= 0
                        ? { background: GRADIENTS[Number(m.sticker.bg) % GRADIENTS.length] }
                        : undefined
                    }
                  >
                    <span className="sticker-emoji">{m.sticker.emoji}</span>
                    {m.sticker.label && <span className="sticker-label">{m.sticker.label}</span>}
                  </div>
                ) : (
                  <div className="msg-bubble">{(m.text || "").split("\n").map((line, i) => (
                    <span key={i}>
                      {line}
                      {i < (m.text || "").split("\n").length - 1 && <br />}
                    </span>
                  ))}</div>
                )}

                <div className="msg-time">{formatTime(m.createdAt)}</div>
              </div>
            </div>
          );
        })}
        <div ref={endRef} />
      </div>

      {panelOpen && (
        <div className="sticker-panel">
          <div className="panel-head">
            <div className="panel-tabs">
              <button
                type="button"
                className={"tab" + (panelTab === "emoji" ? " tab-active" : "")}
                onClick={() => setPanelTab("emoji")}
              >
                Эмодзи
              </button>
              <button
                type="button"
                className={"tab" + (panelTab === "my" ? " tab-active" : "")}
                onClick={() => setPanelTab("my")}
              >
                Мои стикеры ({myStickers.length})
              </button>
              <button
                type="button"
                className={"tab" + (panelTab === "maker" ? " tab-active" : "")}
                onClick={() => {
                  setPanelTab("maker");
                  setMakerOpen(true);
                }}
              >
                ✨ Создать стикер
              </button>
            </div>
            <button
              type="button"
              className="btn-icon"
              onClick={() => setPanelOpen(false)}
              aria-label="Закрыть панель"
            >
              ✕
            </button>
          </div>

          {panelTab === "emoji" && (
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
                      sticker: { emoji: e, label: "", bg: -1 },
                    })
                  }
                >
                  {e}
                </button>
              ))}
            </div>
          )}

          {panelTab === "my" && (
            <div className="my-stickers">
              {myStickers.length === 0 && (
                <div className="panel-empty">
                  У тебя пока нет стикеров. Открой вкладку «✨ Создать стикер».
                </div>
              )}
              {myStickers.map((s) => (
                <div key={s.id} className="sticker-cell">
                  <button
                    type="button"
                    className="sticker-btn"
                    style={{
                      background:
                        Number(s.bg) >= 0 ? GRADIENTS[Number(s.bg) % GRADIENTS.length] : undefined,
                    }}
                    onClick={() => sendSticker(s)}
                    title="Отправить стикер"
                  >
                    <span className="sticker-emoji">{s.emoji}</span>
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
          )}

          {panelTab === "maker" && (
            <div className="maker">
              <div className="maker-preview-wrap">
                <div
                  className="maker-preview"
                  style={{ background: GRADIENTS[Number(draft.bg) % GRADIENTS.length] }}
                >
                  <span className="sticker-emoji">{draft.emoji || "😀"}</span>
                  {draft.label && <span className="sticker-label">{draft.label}</span>}
                </div>
              </div>
              <div className="maker-form">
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
                <div className="field">
                  <span>Фон</span>
                  <div className="swatches">
                    {GRADIENTS.map((g, i) => (
                      <button
                        key={g}
                        type="button"
                        className={"swatch" + (Number(draft.bg) === i ? " swatch-active" : "")}
                        style={{ background: g }}
                        onClick={() => setDraft({ ...draft, bg: i })}
                        aria-label={`Фон ${i + 1}`}
                      />
                    ))}
                  </div>
                </div>
                <div className="maker-actions">
                  <button type="button" className="btn-primary" onClick={saveSticker}>
                    Сохранить стикер
                  </button>
                  <button
                    type="button"
                    className="btn-ghost"
                    onClick={() => {
                      setPanelTab("my");
                      setMakerOpen(false);
                    }}
                  >
                    Отмена
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {canPost ? (
        <form className="composer" onSubmit={handleSendText}>
          <button
            type="button"
            className={"btn-icon composer-sticker" + (panelOpen ? " btn-icon-active" : "")}
            onClick={() => setPanelOpen((v) => !v)}
            title="Стикеры и эмодзи"
            aria-label="Стикеры и эмодзи"
          >
            😊
          </button>
          <textarea
            ref={inputRef}
            className="composer-input"
            rows={1}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder={
              chat.type === "bot" ? "Напиши боту…" : "Сообщение… (Enter — отправить)"
            }
          />
          <button
            type="submit"
            className="btn-send"
            disabled={!text.trim() || sending}
            aria-label="Отправить"
          >
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
              <path d="M3 11.5L21 3l-8.5 18-2.6-7.4L3 11.5z" fill="currentColor" />
            </svg>
          </button>
        </form>
      ) : (
        <div className="channel-lock">
          📢 В этом канале публикуют только владелец и администраторы.
        </div>
      )}
    </section>
  );
}
