import { useRef, useState } from "react";
import { formatTime } from "../lib/constants";
import AvatarContent from "./AvatarContent";

const REACTIONS = ["❤️", "🔥", "👍", "😂"];

/** Аудио с переключателем скорости: 1x, 1.5x, 2x. */
function AudioMsg({ src, dur }) {
  const ref = useRef(null);
  const [rate, setRate] = useState(1);
  function cycle() {
    const next = rate === 1 ? 1.5 : rate === 1.5 ? 2 : 1;
    setRate(next);
    if (ref.current) ref.current.playbackRate = next;
  }
  return (
    <div className="msg-audio-wrap">
      <audio
        ref={ref}
        className="msg-audio"
        controls
        preload="metadata"
        src={src}
        onPlay={(e) => {
          e.currentTarget.playbackRate = rate;
        }}
      />
      <span className="msg-audio-dur">
        <button
          type="button"
          className="msg-rate-btn"
          onClick={cycle}
          title="Скорость воспроизведения"
        >
          {rate}x
        </button>{" "}
        🎤 {dur || 0} с
      </span>
    </div>
  );
}

/** Опрос: вопрос, варианты, голоса. */
function PollMsg({ m, uid, votes, onVote }) {
  const mine = (votes && votes[m.id]) || {};
  const opts = Array.isArray(m.poll?.options) ? m.poll.options : [];
  const total = Object.keys(mine).length;
  return (
    <div className="msg-poll">
      <div className="msg-poll-q">📊 {m.poll?.question || "Опрос"}</div>
      {opts.map((opt, i) => {
        const count = Object.values(mine).filter((x) => Number(x) === i).length;
        const pct = total ? Math.round((count / total) * 100) : 0;
        const my = Number(mine[uid]) === i;
        return (
          <button
            key={i}
            type="button"
            className={"msg-poll-opt" + (my ? " msg-poll-mine" : "")}
            onClick={() => onVote && onVote(m, i)}
          >
            <span className="msg-poll-bar" style={{ width: pct + "%" }} />
            <span className="msg-poll-text">
              {my ? "● " : ""}
              {opt}
            </span>
            <span className="msg-poll-pct">{pct}%</span>
          </button>
        );
      })}
      <div className="msg-poll-total">Голосов: {total}</div>
    </div>
  );
}

/**
 * Список сообщений чата.
 * Реакции скрыты: набор реакций открывается двойным тапом по сообщению.
 */
export default function MessageList({
  messages,
  shownMessages,
  msgQuery,
  error,
  chatType,
  avatar,
  messagesStyle,
  chatBg,
  uid,
  users,
  onOpenProfile,
  openPeerProfile,
  editing,
  msgText,
  toggleReaction,
  startReply,
  startEdit,
  deleteMessage,
  canPost,
  fontPx,
  endRef,
  pins,
  onTogglePin,
  onForward,
  votes,
  onVote,
}) {
  const [reactFor, setReactFor] = useState(null);
  const tapRef = useRef({ id: null, t: 0 });

  function onRowTap(m, e) {
    if (e.target.closest("button, input, textarea, a, img, video, audio")) return;
    const now = Date.now();
    if (tapRef.current.id === m.id && now - tapRef.current.t < 400) {
      tapRef.current = { id: null, t: 0 };
      setReactFor((cur) => (cur === m.id ? null : m.id));
    } else {
      tapRef.current = { id: m.id, t: now };
      if (reactFor && reactFor !== m.id) setReactFor(null);
    }
  }

  return (
    <div className={"messages" + (chatBg ? " messages-bg" : "")} style={messagesStyle}>
      {error && <div className="chat-error">{error}</div>}
      {messages.length === 0 && !error && (
        <div className="messages-empty">
          <span className="messages-empty-icon">
            <AvatarContent value={avatar} fallback="💬" />
          </span>
          <p>
            {chatType === "channel"
              ? "В канале пока нет публикаций."
              : chatType === "bot"
                ? "Напиши боту сообщение или команду, например /start."
                : "Начни переписку — напиши первое сообщение."}
          </p>
        </div>
      )}

      {msgQuery.trim() && shownMessages.length === 0 && messages.length > 0 && (
        <div className="messages-empty">
          <p>Ничего не найдено.</p>
        </div>
      )}

      {shownMessages.map((m) => {
        const own = m.senderId === uid;
        const isBotMsg = typeof m.senderId === "string" && m.senderId.startsWith("bot:");
        const sender = users?.[m.senderId];
        const canOpen = !own && !isBotMsg && onOpenProfile;
        const body = msgText(m);
        const reactions = m.reactions || {};
        const reactionKeys = Object.keys(reactions).filter(
          (e) => reactions[e] && Object.keys(reactions[e]).length > 0
        );
        const canEdit = own && m.type === "text" && !m.autoReply;
        const canDelete = own && !isBotMsg;
        const pinned = !!(pins && pins[m.id]);
        return (
          <div
            key={m.id}
            className={
              "msg-row" +
              (own ? " msg-own" : "") +
              (isBotMsg ? " msg-bot" : "") +
              (editing?.id === m.id ? " msg-editing" : "") +
              (pinned ? " msg-pinned" : "")
            }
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
            <div className="msg-col" onClick={(e) => onRowTap(m, e)}>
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

              {m.forwardedFrom && (
                <div className="msg-forwarded">➦ Переслано от {m.forwardedFrom}</div>
              )}

              {m.replyTo && typeof m.replyTo === "object" && m.replyTo.id && (
                <div className="msg-reply-quote">
                  <span className="msg-reply-name">{m.replyTo.name || "Ответ"}</span>
                  <span className="msg-reply-text">
                    {m.replyTo.text || "сообщение"}
                    {m.replyTo.text && m.replyTo.text.length >= 120 ? "…" : ""}
                  </span>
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
              ) : m.type === "image" && m.image ? (
                <div className="msg-image-wrap">
                  <img
                    className="msg-image"
                    src={m.image}
                    alt="Фото"
                    onClick={() => window.open(m.image, "_blank", "noopener")}
                  />
                  {body && (
                    <div className="msg-bubble msg-image-caption" style={{ fontSize: fontPx + "px" }}>
                      {body}
                    </div>
                  )}
                </div>
              ) : m.type === "audio" && m.audio ? (
                <AudioMsg src={m.audio.data || m.audio} dur={m.audio.dur} />
              ) : m.type === "circle" && m.circle ? (
                <div className="msg-circle-wrap">
                  <video
                    className="msg-circle"
                    src={m.circle.data || m.circle}
                    controls
                    playsInline
                  />
                  <span className="msg-audio-dur">⭕ {m.circle.dur || 0} с</span>
                </div>
              ) : m.type === "poll" && m.poll ? (
                <PollMsg m={m} uid={uid} votes={votes} onVote={onVote} />
              ) : m.type === "file" && m.file ? (
                <a
                  className="msg-file"
                  href={m.file.data}
                  download={m.file.name || "файл"}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <span className="msg-file-ico">📎</span>
                  <span className="msg-file-info">
                    <span className="msg-file-name">{m.file.name || "Файл"}</span>
                    <span className="msg-file-size">
                      {Math.max(1, Math.round((m.file.size || 0) / 1024))} КБ
                    </span>
                  </span>
                </a>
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
                  {body ? (
                    body.split("\n").map((line, i, arr) => (
                      <span key={i}>
                        {line}
                        {i < arr.length - 1 && <br />}
                      </span>
                    ))
                  ) : m.textEnc ? (
                    <span className="msg-locked">🔒 …</span>
                  ) : null}
                </div>
              )}

              {reactionKeys.length > 0 && (
                <div className="msg-reactions">
                  {reactionKeys.map((e) => (
                    <button
                      key={e}
                      type="button"
                      className={
                        "msg-reaction-chip" + (reactions[e]?.[uid] ? " msg-reaction-mine" : "")
                      }
                      onClick={() => toggleReaction(m, e)}
                      title="Нажми, чтобы поставить или убрать"
                    >
                      {e} {Object.keys(reactions[e] || {}).length}
                    </button>
                  ))}
                </div>
              )}

              {reactFor === m.id && (
                <div className="msg-reaction-picker">
                  {REACTIONS.map((e) => (
                    <button
                      key={e}
                      type="button"
                      className={
                        "msg-picker-btn" + (reactions[e]?.[uid] ? " msg-reaction-mine" : "")
                      }
                      title={`Реакция ${e}`}
                      onClick={() => {
                        toggleReaction(m, e);
                        setReactFor(null);
                      }}
                    >
                      {e}
                    </button>
                  ))}
                </div>
              )}

              <div className="msg-meta">
                <span className="msg-time">
                  {pinned ? "📌 " : ""}
                  {formatTime(m.createdAt)}
                  {m.edited ? " · изм." : ""}
                </span>
                <span className="msg-actions">
                  {canPost && (
                    <button
                      type="button"
                      className="msg-action-btn"
                      title={pinned ? "Открепить" : "Закрепить"}
                      onClick={() => onTogglePin && onTogglePin(m)}
                    >
                      📌
                    </button>
                  )}
                  {canPost && onForward && (
                    <button
                      type="button"
                      className="msg-action-btn"
                      title="Переслать"
                      onClick={() => onForward(m)}
                    >
                      ➦
                    </button>
                  )}
                  {canPost && (
                    <button
                      type="button"
                      className="msg-action-btn"
                      title="Ответить"
                      onClick={() => startReply(m)}
                    >
                      ↩
                    </button>
                  )}
                  {canEdit && (
                    <button
                      type="button"
                      className="msg-action-btn"
                      title="Изменить"
                      onClick={() => startEdit(m)}
                    >
                      ✎
                    </button>
                  )}
                  {canDelete && (
                    <button
                      type="button"
                      className="msg-action-btn"
                      title="Удалить"
                      onClick={() => deleteMessage(m)}
                    >
                      🗑
                    </button>
                  )}
                </span>
              </div>
            </div>
          </div>
        );
      })}
      <div ref={endRef} />
    </div>
  );
}
