import { useEffect, useMemo, useState } from "react";
import { ref, get, set, update, push } from "firebase/database";
import { db } from "../firebase";
import { isPremium } from "../lib/constants";

const TABS = [
  { id: "direct", label: "Личный" },
  { id: "group", label: "Группа" },
  { id: "channel", label: "Канал" },
  { id: "bot", label: "Бот" },
];

const DEFAULT_AVATAR = { direct: "💬", group: "👥", channel: "📢", bot: "🤖" };

export default function NewChatModal({ profile, users, onClose, onCreated }) {
  const [tab, setTab] = useState("direct");
  const [search, setSearch] = useState("");
  const [name, setName] = useState("");
  const [avatar, setAvatar] = useState(DEFAULT_AVATAR.direct);
  const [selected, setSelected] = useState([]);
  const [botRules, setBotRules] = useState([
    { trigger: "/start", reply: "Привет! Я бот 🤖 Напиши /help, чтобы узнать команды." },
    { trigger: "/help", reply: "Я отвечаю на сообщения по правилам, которые задал мой создатель." },
    { trigger: "", reply: "" },
  ]);
  const [defaultReply, setDefaultReply] = useState("Я пока не понимаю такие сообщения. Напиши /start");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const uid = profile.uid;
  const premium = isPremium(profile);

  useEffect(() => {
    setAvatar(DEFAULT_AVATAR[tab]);
    setError("");
  }, [tab]);

  const otherUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return Object.values(users || {})
      .filter((u) => u && u.uid && u.uid !== uid)
      .filter(
        (u) =>
          !q ||
          (u.name || "").toLowerCase().includes(q) ||
          (u.emailLower || u.email || "").toLowerCase().includes(q)
      )
      .sort((a, b) => (a.name || "").localeCompare(b.name || ""));
  }, [users, uid, search]);

  function toggleMember(id) {
    setSelected((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  async function createDirect(other) {
    setBusy(true);
    setError("");
    try {
      const ids = [uid, other.uid].sort();
      const chatId = `dm_${ids[0]}_${ids[1]}`;
      const now = Date.now();
      let exists = false;
      try {
        const snap = await get(ref(db, `chats/${chatId}`));
        exists = snap.exists();
      } catch {
        exists = false;
      }
      if (!exists) {
        await set(ref(db, `chats/${chatId}`), {
          type: "direct",
          createdBy: uid,
          createdAt: now,
          members: {
            [uid]: { role: "owner", joinedAt: now },
            [other.uid]: { role: "member", joinedAt: now },
          },
        });
      }
      await update(ref(db), {
        [`userChats/${uid}/${chatId}`]: true,
        [`userChats/${other.uid}/${chatId}`]: true,
      });
      onCreated(chatId);
    } catch (err) {
      setError("Не удалось создать чат: " + err.message);
      setBusy(false);
    }
  }

  async function createGroupOrChannel(type) {
    if (busy) return;
    if (name.trim().length < 2) {
      setError("Введи название (минимум 2 символа).");
      return;
    }
    if (type === "channel" && !premium) {
      setError("Каналы доступны только премиум-аккаунтам. Попроси администратора выдать премиум.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const now = Date.now();
      const chatRef = push(ref(db, "chats"));
      const chatId = chatRef.key;
      const members = { [uid]: { role: "owner", joinedAt: now } };
      selected.forEach((id) => {
        members[id] = { role: "member", joinedAt: now };
      });
      await set(chatRef, {
        type,
        name: name.trim(),
        avatar: avatar || DEFAULT_AVATAR[type],
        createdBy: uid,
        createdAt: now,
        members,
      });
      const indexUpdates = {};
      Object.keys(members).forEach((memberId) => {
        indexUpdates[`userChats/${memberId}/${chatId}`] = true;
      });
      await update(ref(db), indexUpdates);
      onCreated(chatId);
    } catch (err) {
      setError("Не удалось создать: " + err.message);
      setBusy(false);
    }
  }

  async function createBot() {
    if (busy) return;
    if (name.trim().length < 2) {
      setError("Введи имя бота (минимум 2 символа).");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const now = Date.now();
      const rules = botRules
        .map((r) => ({ trigger: (r.trigger || "").trim(), reply: (r.reply || "").trim() }))
        .filter((r) => r.trigger && r.reply);

      const botRef = push(ref(db, "bots"));
      const botId = botRef.key;
      await set(botRef, {
        name: name.trim(),
        avatar: avatar || "🤖",
        owner: uid,
        defaultReply: defaultReply.trim() || "Я пока не понимаю такие сообщения.",
        rules,
        createdAt: now,
      });

      const chatRef = push(ref(db, "chats"));
      const chatId = chatRef.key;
      await set(chatRef, {
        type: "bot",
        botId,
        name: name.trim(),
        avatar: avatar || "🤖",
        createdBy: uid,
        createdAt: now,
        members: { [uid]: { role: "owner", joinedAt: now } },
      });
      await update(ref(db), { [`userChats/${uid}/${chatId}`]: true });
      onCreated(chatId);
    } catch (err) {
      setError("Не удалось создать бота: " + err.message);
      setBusy(false);
    }
  }

  function updateRule(index, field, value) {
    setBotRules((prev) => prev.map((r, i) => (i === index ? { ...r, [field]: value } : r)));
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="modal-head">
          <h3>Новый чат</h3>
          <button className="btn-icon" onClick={onClose} aria-label="Закрыть">
            ✕
          </button>
        </div>

        <div className="tabs modal-tabs">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              className={"tab" + (tab === t.id ? " tab-active" : "")}
              onClick={() => {
                setTab(t.id);
                setSelected([]);
                setSearch("");
                setError("");
              }}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="modal-body">
          {tab === "direct" && (
            <>
              <input
                className="search"
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Поиск по имени или email"
              />
              <div className="user-pick-list">
                {otherUsers.length === 0 && (
                  <div className="panel-empty">
                    Пользователи не найдены. Зарегистрируй второй аккаунт в другом браузере или окне.
                  </div>
                )}
                {otherUsers.map((u) => (
                  <button
                    key={u.uid}
                    type="button"
                    className="user-pick"
                    disabled={busy}
                    onClick={() => createDirect(u)}
                  >
                    <span className={"avatar avatar-md" + (isPremium(u) ? " avatar-premium" : "")}>
                      {u.avatar || "🙂"}
                    </span>
                    <span className="user-pick-info">
                      <span className={"user-pick-name" + (isPremium(u) ? " name-premium" : "")}>
                        {u.name}
                        {isPremium(u) && <span className="badge-premium">👑 PRO</span>}
                      </span>
                      <span className="user-pick-email">{u.email || "—"}</span>
                    </span>
                    <span className="user-pick-cta">Написать →</span>
                  </button>
                ))}
              </div>
            </>
          )}

          {(tab === "group" || tab === "channel") && (
            <>
              {tab === "channel" && !premium && (
                <div className="lock-note">
                  🔒 Каналы доступны только премиум-аккаунтам. Администратор может выдать премиум в
                  панели 👑.
                </div>
              )}
              <div className="form-row">
                <label className="field field-avatar">
                  <span>Аватар</span>
                  <input
                    type="text"
                    value={avatar}
                    maxLength={8}
                    onChange={(e) => setAvatar(e.target.value)}
                    placeholder={DEFAULT_AVATAR[tab]}
                  />
                </label>
                <label className="field">
                  <span>{tab === "group" ? "Название группы" : "Название канала"}</span>
                  <input
                    type="text"
                    value={name}
                    maxLength={60}
                    placeholder={tab === "group" ? "Например: Друзья" : "Например: Новости"}
                    onChange={(e) => setName(e.target.value)}
                  />
                </label>
              </div>
              <div className="field">
                <span>Участники (ты будешь владельцем)</span>
                <div className="user-pick-list user-pick-list-short">
                  {otherUsers.length === 0 && (
                    <div className="panel-empty">Других пользователей пока нет.</div>
                  )}
                  {otherUsers.map((u) => (
                    <button
                      key={u.uid}
                      type="button"
                      className={"user-pick" + (selected.includes(u.uid) ? " user-pick-active" : "")}
                      onClick={() => toggleMember(u.uid)}
                    >
                      <span className="avatar avatar-md">{u.avatar || "🙂"}</span>
                      <span className="user-pick-info">
                        <span className="user-pick-name">{u.name}</span>
                        <span className="user-pick-email">{u.email || "—"}</span>
                      </span>
                      <span className="check">{selected.includes(u.uid) ? "✓" : ""}</span>
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          {tab === "bot" && (
            <>
              <div className="form-row">
                <label className="field field-avatar">
                  <span>Аватар</span>
                  <input
                    type="text"
                    value={avatar}
                    maxLength={8}
                    onChange={(e) => setAvatar(e.target.value)}
                    placeholder="🤖"
                  />
                </label>
                <label className="field">
                  <span>Имя бота</span>
                  <input
                    type="text"
                    value={name}
                    maxLength={40}
                    placeholder="Например: Помощник"
                    onChange={(e) => setName(e.target.value)}
                  />
                </label>
              </div>
              <div className="field">
                <span>Правила ответов: если сообщение содержит слово — бот отвечает</span>
                <div className="rule-list">
                  {botRules.map((r, i) => (
                    <div className="rule-row" key={i}>
                      <input
                        type="text"
                        value={r.trigger}
                        maxLength={40}
                        placeholder="Слово или /команда"
                        onChange={(e) => updateRule(i, "trigger", e.target.value)}
                      />
                      <span className="rule-arrow">→</span>
                      <input
                        type="text"
                        value={r.reply}
                        maxLength={200}
                        placeholder="Ответ бота"
                        onChange={(e) => updateRule(i, "reply", e.target.value)}
                      />
                    </div>
                  ))}
                </div>
              </div>
              <label className="field">
                <span>Ответ по умолчанию</span>
                <input
                  type="text"
                  value={defaultReply}
                  maxLength={200}
                  onChange={(e) => setDefaultReply(e.target.value)}
                  placeholder="Если ни одно правило не подошло"
                />
              </label>
            </>
          )}

          {error && (
            <div className="auth-error" role="alert">
              {error}
            </div>
          )}
        </div>

        <div className="modal-foot">
          {tab === "group" && (
            <button
              type="button"
              className="btn-primary"
              disabled={busy}
              onClick={() => createGroupOrChannel("group")}
            >
              {busy ? "Создаём…" : "Создать группу"}
            </button>
          )}
          {tab === "channel" && (
            <button
              type="button"
              className="btn-primary"
              disabled={busy || !premium}
              onClick={() => createGroupOrChannel("channel")}
            >
              {busy ? "Создаём…" : "Создать канал"}
            </button>
          )}
          {tab === "bot" && (
            <button type="button" className="btn-primary" disabled={busy} onClick={createBot}>
              {busy ? "Создаём…" : "Создать бота"}
            </button>
          )}
          <button type="button" className="btn-ghost" onClick={onClose}>
            Закрыть
          </button>
        </div>
      </div>
    </div>
  );
}
