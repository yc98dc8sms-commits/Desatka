import { useEffect, useMemo, useState } from "react";
import AvatarContent from "./AvatarContent";
import WalletModal from "./WalletModal";
import ExtrasModal from "./ExtrasModal";
import { decryptText } from "../lib/crypto";
import {
  chatDisplay,
  chatTypeIcon,
  desBalance,
  formatTime,
  frameClass,
  isPremium,
  previewText,
} from "../lib/constants";

const TABS = [
  { id: "all", label: "Все" },
  { id: "direct", label: "Личные" },
  { id: "group", label: "Группы" },
  { id: "channel", label: "Каналы" },
  { id: "bot", label: "Боты" },
  { id: "archive", label: "Архив" },
];

/** Последнее сообщение чата: расшифровывает зашифрованный текст. */
function LastPreview({ chatId, msg, chat }) {
  const [dec, setDec] = useState(null);
  const enc = !!(msg && msg.textEnc && !msg.text);

  useEffect(() => {
    let on = true;
    setDec(null);
    if (!enc) return undefined;
    decryptText(chatId, msg.textEnc).then((t) => {
      if (on) setDec(t || "");
    });
    return () => {
      on = false;
    };
  }, [chatId, msg?.id, msg?.textEnc, enc]);

  if (!msg) return <>{previewText(msg, chat)}</>;
  if (enc) {
    if (dec === null) return <span className="chat-last-lock">🔒 …</span>;
    return <>{previewText({ ...msg, text: dec }, chat)}</>;
  }
  return <>{previewText(msg, chat)}</>;
}

export default function Sidebar({
  profile,
  users,
  chats,
  lastMsgs,
  activeChatId,
  onSelect,
  onNew,
  onAdmin,
  onLogout,
  onProfile,
  isAdmin,
  settings,
  initialPay,
  onPayHandled,
}) {
  const [tab, setTab] = useState("all");
  const [search, setSearch] = useState("");
  const [showWallet, setShowWallet] = useState(false);
  const [showExtras, setShowExtras] = useState(false);
  const archived = settings?.archived || {};

  useEffect(() => {
    if (initialPay) {
      setShowWallet(true);
      if (onPayHandled) onPayHandled();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialPay]);

  const visibleChats = useMemo(() => {
    const q = search.trim().toLowerCase();
    return chats.filter((chat) => {
      if (tab === "archive") {
        if (!archived[chat.id]) return false;
      } else {
        if (archived[chat.id]) return false;
        if (tab !== "all" && chat.type !== tab) return false;
      }
      if (!q) return true;
      const d = chatDisplay(chat, profile.uid, users);
      const last = lastMsgs[chat.id];
      return (
        d.title.toLowerCase().includes(q) ||
        (last?.text || "").toLowerCase().includes(q) ||
        (chat.type === "direct" && (d.peer?.emailLower || "").includes(q))
      );
    });
  }, [chats, tab, search, profile.uid, users, lastMsgs, archived]);

  const premium = isPremium(profile);
  const des = desBalance(profile);

  return (
    <>
    <aside className="sidebar">
      <div className="sidebar-head">
        <button type="button" className="me me-btn" onClick={onProfile} title="Открыть профиль">
          <span className={"avatar avatar-lg " + frameClass(profile.frame)}>
            <AvatarContent value={profile.avatar} />
          </span>
          <div className="me-info">
            <div className="me-brand">Desatka</div>
            <div className="me-name-row">
              <span className={"me-name" + (premium ? " name-premium" : "")}>
                {profile.name}
              </span>
              {premium && (
                <span className="badge-premium" title="Премиум-аккаунт">
                  👑 PRO
                </span>
              )}
            </div>
            <div className="me-email">{profile.phone || profile.email || "без email"}</div>
            {profile.status?.text ? (
              <div className="me-status">
                {profile.status.emoji || "💬"} {profile.status.text}
              </div>
            ) : null}
          </div>
        </button>
        <div className="sidebar-actions">
          <button className="btn-icon" onClick={onNew} title="Новый чат" aria-label="Новый чат">
            ＋
          </button>
          <button
            className={"btn-icon" + (isAdmin ? " btn-icon-gold" : "")}
            onClick={onAdmin}
            title="Премиум, бан и администратор"
            aria-label="Премиум, бан и администратор"
          >
            👑
          </button>
          <button className="btn-icon" onClick={onLogout} title="Выйти" aria-label="Выйти">
            ⎋
          </button>
        </div>
      </div>

      <div className="des-bar">
        <button
          type="button"
          className="des-chip des-chip-btn"
          onClick={() => setShowWallet(true)}
          title="Кошелёк: бонус, переводы, история"
        >
          💎 {des} Des
        </button>
        <button
          type="button"
          className="btn-icon"
          onClick={() => setShowExtras(true)}
          title="Статус, друзья, тема по расписанию, уведомления"
          aria-label="Ещё"
        >
          ⋯
        </button>
        <button type="button" className="btn-icon" onClick={onProfile} title="Мой профиль и QR-код">
          ▦
        </button>
      </div>

      <div className="search-wrap">
        <input
          className="search"
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Поиск по чатам"
        />
      </div>

      <div className="tabs">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            className={"tab" + (tab === t.id ? " tab-active" : "")}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="chat-list">
        {visibleChats.length === 0 && (
          <div className="empty-list">
            <div className="empty-list-icon">💬</div>
            <p>Пока пусто. Нажми «＋», чтобы создать чат, группу, канал или бота.</p>
          </div>
        )}

        {visibleChats.map((chat) => {
          const d = chatDisplay(chat, profile.uid, users);
          const last = lastMsgs[chat.id];
          const peerPremium = chat.type === "direct" && isPremium(d.peer);
          return (
            <button
              key={chat.id}
              type="button"
              className={"chat-item" + (chat.id === activeChatId ? " chat-item-active" : "")}
              onClick={() => onSelect(chat.id)}
            >
              <span className={"avatar avatar-md " + (chat.type === "direct" ? frameClass(d.peer?.frame) : "")}>
                <AvatarContent value={d.avatar} fallback="💬" />
              </span>
              <span className="chat-item-body">
                <span className="chat-item-top">
                  <span className={"chat-item-name" + (peerPremium ? " name-premium" : "")}>
                    {chatTypeIcon(chat) && <span className="type-icon">{chatTypeIcon(chat)}</span>}
                    {d.title}
                  </span>
                  <span className="chat-item-time">{formatTime(last?.createdAt)}</span>
                </span>
                <span className="chat-item-last">
                  <LastPreview chatId={chat.id} msg={last} chat={chat} />
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </aside>
      {showWallet && (
        <WalletModal
          profile={profile}
          users={users}
          initialTo={initialPay || ""}
          onClose={() => setShowWallet(false)}
        />
      )}
      {showExtras && (
        <ExtrasModal profile={profile} users={users} onClose={() => setShowExtras(false)} />
      )}
    </>
  );
}
