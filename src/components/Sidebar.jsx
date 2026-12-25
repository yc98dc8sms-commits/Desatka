import { useMemo, useState } from "react";
import {
  chatDisplay,
  chatTypeIcon,
  desBalance,
  formatTime,
  isPremium,
  previewText,
} from "../lib/constants";

const TABS = [
  { id: "all", label: "Все" },
  { id: "direct", label: "Личные" },
  { id: "group", label: "Группы" },
  { id: "channel", label: "Каналы" },
  { id: "bot", label: "Боты" },
];

export default function Sidebar({
  profile,
  users,
  chats,
  lastMsgs,
  activeChatId,
  onSelect,
  onNew,
  onAdmin,
  onShop,
  onSettings,
  onLogout,
  isAdmin,
}) {
  const [tab, setTab] = useState("all");
  const [search, setSearch] = useState("");

  const visibleChats = useMemo(() => {
    const q = search.trim().toLowerCase();
    return chats.filter((chat) => {
      if (tab !== "all" && chat.type !== tab) return false;
      if (!q) return true;
      const d = chatDisplay(chat, profile.uid, users);
      const last = lastMsgs[chat.id];
      return (
        d.title.toLowerCase().includes(q) ||
        (last?.text || "").toLowerCase().includes(q) ||
        (chat.type === "direct" && (d.peer?.emailLower || "").includes(q))
      );
    });
  }, [chats, tab, search, profile.uid, users, lastMsgs]);

  const premium = isPremium(profile);
  const des = desBalance(profile);

  return (
    <aside className="sidebar">
      <div className="sidebar-head">
        <div className="me">
          <span className={"avatar avatar-lg" + (premium ? " avatar-premium" : "")}>
            {profile.avatar || "🙂"}
          </span>
          <div className="me-info">
            <div className="me-brand">⚡ Desatka</div>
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
            <div className="me-email">{profile.email || "без email"}</div>
          </div>
        </div>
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
        <span className="des-chip" title="Внутренняя валюта Desatka">
          💎 {des} Des
        </span>
        <button className="btn-icon" onClick={onShop} title="Подарки за Des" aria-label="Подарки за Des">
          🎁
        </button>
        <button className="btn-icon" onClick={onSettings} title="Настройки" aria-label="Настройки">
          ⚙️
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
              <span className={"avatar avatar-md" + (peerPremium ? " avatar-premium" : "")}>
                {d.avatar}
              </span>
              <span className="chat-item-body">
                <span className="chat-item-top">
                  <span className={"chat-item-name" + (peerPremium ? " name-premium" : "")}>
                    {chatTypeIcon(chat) && <span className="type-icon">{chatTypeIcon(chat)}</span>}
                    {d.title}
                  </span>
                  <span className="chat-item-time">{formatTime(last?.createdAt)}</span>
                </span>
                <span className="chat-item-last">{previewText(last, chat)}</span>
              </span>
            </button>
          );
        })}
      </div>
    </aside>
  );
}
