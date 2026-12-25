import { useEffect, useMemo, useState } from "react";
import { ref, onValue, update, push, remove } from "firebase/database";
import { signOut as fbSignOut } from "firebase/auth";
import { auth, db } from "../firebase";
import { desBalance, formatWhen, chatDisplay } from "../lib/constants";
import { AccountTab, SecurityTab, SessionsTab, ThemesTab } from "./SettingsModal";
import GiftCenter from "./GiftCenter";

const CARD_ROWS = [
  {
    id: "calls",
    icon: "📞",
    color: "#2ecc71",
    title: "Звонки",
    sub: "Мелодия, журнал, проверка связи",
  },
  {
    id: "chats",
    icon: "💬",
    color: "#1abc9c",
    title: "Чаты",
    sub: "Отправка, черновики, размер текста",
  },
  {
    id: "scheduled",
    icon: "⏰",
    color: "#f39c12",
    title: "Запланированные",
    sub: "Отложенные и повторяющиеся",
  },
];

const OTHER_ROWS = [
  {
    id: "business",
    icon: "💼",
    color: "#27ae60",
    title: "Для бизнеса",
    sub: "Профиль компании, магазин и быстрые ответы",
  },
  {
    id: "verify",
    icon: "✅",
    color: "#3498db",
    title: "Верификация аккаунта",
    sub: "Отправить заявку",
  },
  {
    id: "faq",
    icon: "❓",
    color: "#9b59b6",
    title: "Вопросы и ответы",
    sub: "Частые вопросы о Desatka",
  },
  {
    id: "privacy",
    icon: "📄",
    color: "#7f8c8d",
    title: "Политика конфиденциальности",
    sub: "Как мы храним данные",
  },
];

const DESATKA_ROWS = [
  { id: "gifts", icon: "🎁", color: "#e84393", title: "Подарки", sub: "Купить, улучшить, поставить к имени" },
  { id: "referral", icon: "🤝", color: "#e67e22", title: "Реферальная программа", sub: "Пригласи друга и получи 500 Des" },
  { id: "design", icon: "🎨", color: "#8e44ad", title: "Оформление", sub: "Темы и фото на фон" },
  { id: "profile", icon: "🙂", color: "#2980b9", title: "Профиль", sub: "Имя, аватар, рамка, подарки" },
];

function Row({ row, onClick, danger }) {
  return (
    <button type="button" className={"set-row" + (danger ? " set-row-danger" : "")} onClick={onClick}>
      <span className="set-row-icon" style={{ background: row.color || "#333" }}>
        {row.icon}
      </span>
      <span className="set-row-body">
        <span className="set-row-title">{row.title}</span>
        {row.sub && <span className="set-row-sub">{row.sub}</span>}
      </span>
      <span className="set-row-chevron">›</span>
    </button>
  );
}

export default function SettingsScreen({
  uid,
  profile,
  users,
  chats,
  settings,
  security,
  sid,
  onLogout,
  onShop,
  onOpenProfile,
  onOpenCalls,
  onAdmin,
  isAdmin,
}) {
  const [sub, setSub] = useState(null);

  if (sub) {
    const titles = {
      calls: "Звонки",
      chats: "Чаты",
      scheduled: "Запланированные",
      lock: "Блокировка и вход",
      lang: "Язык приложения",
      business: "Для бизнеса",
      verify: "Верификация аккаунта",
      faq: "Вопросы и ответы",
      privacy: "Политика конфиденциальности",
      gifts: "Подарки",
      referral: "Реферальная программа",
      design: "Оформление",
      phone: "Номер телефона",
      accounts: "Мои аккаунты",
      delete: "Удалить аккаунт",
    };
    return (
      <section className="screen settings-screen">
        <header className="screen-head settings-top">
          <button type="button" className="btn-icon" onClick={() => setSub(null)} aria-label="Назад">
            ←
          </button>
          <h2>{titles[sub] || "Настройки"}</h2>
        </header>
        <div className="settings-body">
          {sub === "chats" && <ChatSettings uid={uid} settings={settings} />}
          {sub === "scheduled" && <ScheduledPanel uid={uid} profile={profile} chats={chats} users={users} />}
          {sub === "lock" && (
            <LockPanel uid={uid} profile={profile} security={security} sid={sid} />
          )}
          {sub === "design" && <ThemesTab uid={uid} settings={settings} />}
          {sub === "gifts" && <GiftCenter me={profile} onShop={onShop} />}
          {sub === "referral" && <ReferralPanel uid={uid} users={users} />}
          {sub === "business" && <BusinessPanel uid={uid} profile={profile} onVerify={() => setSub("verify")} />}
          {sub === "verify" && (
            <VerifyPanel uid={uid} profile={profile} users={users} onOpenCalls={onOpenCalls} />
          )}
          {sub === "phone" && (
            <VerifyPanel uid={uid} profile={profile} users={users} onOpenCalls={onOpenCalls} />
          )}
          {sub === "faq" && <FaqPanel />}
          {sub === "privacy" && <PrivacyPanel />}
          {sub === "lang" && (
            <div className="card">
              <div className="card-title">🌐 Русский</div>
              <div className="settings-muted">Сейчас доступен один язык — русский.</div>
            </div>
          )}
          {sub === "accounts" && <AccountsPanel profile={profile} onLogout={onLogout} />}
          {sub === "delete" && <DeletePanel uid={uid} onLogout={onLogout} />}
        </div>
      </section>
    );
  }

  const accountRows = [
    {
      id: "phone",
      icon: "📱",
      color: "#3498db",
      title: "Номер телефона",
      sub: profile.phoneVerified ? `Привязан: ${profile.phone}` : "Привязать номер к аккаунту",
    },
    { id: "logout", icon: "↩️", color: "#7f8c8d", title: "Выйти" },
    { id: "accounts", icon: "👥", color: "#00a8e8", title: "Мои аккаунты", sub: "Быстрое переключение, до 10 аккаунтов" },
    { id: "delete", icon: "⚠️", color: "#e74c3c", title: "Удалить аккаунт" },
  ];

  function onRow(id) {
    if (id === "calls") return onOpenCalls();
    if (id === "profile") return onOpenProfile(uid);
    if (id === "logout") return onLogout();
    if (id === "admin") return onAdmin();
    setSub(id);
  }

  const des = desBalance(profile);

  return (
    <section className="screen settings-screen">
      <header className="screen-head settings-head">
        <div className="settings-user">
          <span className="avatar avatar-md">{profile.avatar || "🙂"}</span>
          <div>
            <div className="settings-user-name">{profile.name}</div>
            <div className="settings-user-sub">💎 {des} Des · {profile.email || "телефон"}</div>
          </div>
        </div>
      </header>

      <div className="settings-body">
        <div className="set-card">
          {CARD_ROWS.map((r) => (
            <Row key={r.id} row={r} onClick={() => onRow(r.id)} />
          ))}
        </div>

        <div className="section-label">Безопасность</div>
        <div className="set-card">
          <Row
            row={{
              id: "lock",
              icon: "🛡",
              color: "#00a8e8",
              title: "Блокировка и вход",
              sub: "Пароль, 2FA, устройства",
            }}
            onClick={() => setSub("lock")}
          />
        </div>

        <div className="section-label">Язык</div>
        <div className="set-card">
          <Row
            row={{ id: "lang", icon: "🌐", color: "#8e44ad", title: "Язык приложения", sub: "Русский" }}
            onClick={() => setSub("lang")}
          />
        </div>

        <div className="section-label">Desatka</div>
        <div className="set-card">
          {DESATKA_ROWS.map((r) => (
            <Row key={r.id} row={r} onClick={() => onRow(r.id)} />
          ))}
          <Row
            row={{
              id: "admin",
              icon: "👑",
              color: "#d4a017",
              title: "Администрирование",
              sub: isAdmin ? "Премиум, бан, баланс Des" : "Панель администратора",
            }}
            onClick={() => onRow("admin")}
          />
        </div>

        <div className="section-label">Другое</div>
        <div className="set-card">
          {OTHER_ROWS.map((r) => (
            <Row key={r.id} row={r} onClick={() => onRow(r.id)} />
          ))}
        </div>

        <div className="section-label">Аккаунт</div>
        <div className="set-card">
          {accountRows.map((r) => (
            <Row
              key={r.id}
              row={r}
              danger={r.id === "delete"}
              onClick={() => onRow(r.id)}
            />
          ))}
        </div>
        <div className="settings-footer">Desatka · мессенджер</div>
      </div>
    </section>
  );
}

/* ================== Чаты ================== */

function ChatSettings({ uid, settings }) {
  const [error, setError] = useState("");
  const fontSize = typeof settings?.fontSize === "number" ? settings.fontSize : 15;
  const enterToSend = settings?.enterToSend !== false;
  const drafts = settings?.drafts !== false;

  async function save(patch) {
    setError("");
    try {
      await update(ref(db, `settings/${uid}`), patch);
    } catch (err) {
      setError("Не удалось сохранить: " + (err.message || "ошибка"));
    }
  }

  return (
    <div className="settings-pane">
      <div className="card">
        <div className="card-title">Отправка сообщений</div>
        <label className="set-toggle">
          <input
            type="checkbox"
            checked={enterToSend}
            onChange={(e) => save({ enterToSend: e.target.checked })}
          />
          <span>Отправлять по Enter</span>
        </label>
        <label className="set-toggle">
          <input
            type="checkbox"
            checked={drafts}
            onChange={(e) => save({ drafts: e.target.checked })}
          />
          <span>Сохранять черновики</span>
        </label>
      </div>

      <div className="card">
        <div className="card-title">Размер текста</div>
        <label className="field">
          <span>Размер текста сообщений: {fontSize}px</span>
          <input
            type="range"
            min="12"
            max="22"
            step="1"
            value={fontSize}
            onChange={(e) => save({ fontSize: Number(e.target.value) })}
          />
        </label>
      </div>
      {error && (
        <div className="auth-error" role="alert">
          {error}
        </div>
      )}
    </div>
  );
}

/* ================== Запланированные ================== */

function ScheduledPanel({ uid, profile, chats, users }) {
  const [list, setList] = useState({});
  const [chatId, setChatId] = useState("");
  const [text, setText] = useState("");
  const [when, setWhen] = useState("");
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");

  useEffect(() => {
    const unsub = onValue(
      ref(db, `scheduled/${uid}`),
      (s) => setList(s.val() || {}),
      () => {}
    );
    return unsub;
  }, [uid]);

  const items = Object.entries(list)
    .map(([id, s]) => ({ id, ...(s || {}) }))
    .sort((a, b) => (a.at || 0) - (b.at || 0));

  async function add(e) {
    e.preventDefault();
    setError("");
    setOk("");
    if (!chatId) return setError("Выбери чат.");
    if (!text.trim()) return setError("Напиши текст сообщения.");
    const at = when ? new Date(when).getTime() : 0;
    if (!at || at <= Date.now()) return setError("Выбери время в будущем.");
    try {
      const chat = chats.find((c) => c.id === chatId);
      const d = chat ? chatDisplay(chat, uid, users) : null;
      await push(ref(db, `scheduled/${uid}`), {
        chatId,
        chatTitle: d?.title || "Чат",
        text: text.trim().slice(0, 2000),
        at,
        createdAt: Date.now(),
      });
      setText("");
      setWhen("");
      setOk("Сообщение запланировано. Оно отправится, пока Desatka открыта.");
    } catch (err) {
      setError("Не удалось запланировать: " + (err.message || "ошибка"));
    }
  }

  async function del(id) {
    try {
      await remove(ref(db, `scheduled/${uid}/${id}`));
    } catch (err) {
      setError("Не удалось удалить: " + (err.message || "ошибка"));
    }
  }

  return (
    <div className="settings-pane">
      <div className="card">
        <div className="card-title">Новое запланированное сообщение</div>
        <label className="field">
          <span>Чат</span>
          <select value={chatId} onChange={(e) => setChatId(e.target.value)}>
            <option value="">— выбери чат —</option>
            {chats.map((c) => (
              <option key={c.id} value={c.id}>
                {chatDisplay(c, uid, users).title}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Текст</span>
          <textarea rows={2} value={text} onChange={(e) => setText(e.target.value)} placeholder="Текст сообщения" />
        </label>
        <label className="field">
          <span>Когда отправить</span>
          <input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
        </label>
        {error && (
          <div className="auth-error" role="alert">
            {error}
          </div>
        )}
        {ok && <div className="ok-msg">{ok}</div>}
        <button type="button" className="btn-primary btn-small" onClick={add}>
          Запланировать
        </button>
      </div>
      <div className="section-label">Отложенные ({items.length})</div>
      {items.length === 0 && <div className="panel-empty">Запланированных сообщений нет.</div>}
      <div className="call-list">
        {items.map((s) => (
          <div className="call-row" key={s.id}>
            <span className="call-ico">⏰</span>
            <span className="call-info">
              <span className="call-title">{s.chatTitle}: {s.text}</span>
              <span className="call-sub">{formatWhen(s.at)}</span>
            </span>
            <button type="button" className="btn-ghost btn-small" onClick={() => del(s.id)}>
              ✕
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ================== Блокировка и вход ================== */

function LockPanel({ uid, profile, security, sid }) {
  const [tab, setTab] = useState("pass");
  return (
    <div className="settings-pane">
      <div className="tabs modal-tabs settings-tabs">
        <button type="button" className={"tab" + (tab === "pass" ? " tab-active" : "")} onClick={() => setTab("pass")}>
          Пароль
        </button>
        <button type="button" className={"tab" + (tab === "sec" ? " tab-active" : "")} onClick={() => setTab("sec")}>
          2FA и облачный пароль
        </button>
        <button type="button" className={"tab" + (tab === "dev" ? " tab-active" : "")} onClick={() => setTab("dev")}>
          Устройства
        </button>
      </div>
      {tab === "pass" && <AccountTab profile={profile} />}
      {tab === "sec" && <SecurityTab uid={uid} profile={profile} security={security} />}
      {tab === "dev" && <SessionsTab uid={uid} sid={sid} />}
    </div>
  );
}

/* ================== Реферальная программа ================== */

function ReferralPanel({ uid, users }) {
  const [refs, setRefs] = useState({});
  const [ok, setOk] = useState("");

  useEffect(() => {
    const unsub = onValue(
      ref(db, `referrals/${uid}`),
      (s) => setRefs(s.val() || {}),
      () => {}
    );
    return unsub;
  }, [uid]);

  const link = `${window.location.origin}${window.location.pathname}?ref=${uid}`;
  const list = Object.values(refs || {});
  const total = list.length * 500;

  return (
    <div className="settings-pane">
      <div className="card">
        <div className="card-title">Приглашай друзей</div>
        <p className="settings-hint">
          Если друг перейдёт по твоей ссылке и зарегистрируется в Desatka, ты получишь 500 Des.
        </p>
        <div className="referral-link">{link}</div>
        <button
          type="button"
          className="btn-primary btn-small"
          onClick={() =>
            navigator.clipboard?.writeText(link).then(
              () => setOk("Ссылка скопирована."),
              () => setOk("Скопируй ссылку вручную.")
            )
          }
        >
          Скопировать ссылку
        </button>
        {ok && <div className="ok-msg">{ok}</div>}
      </div>
      <div className="card">
        <div className="card-title">Приглашено: {list.length} · Заработано: {total} Des</div>
        <div className="call-list">
          {list.map((r, i) => (
            <div className="call-row" key={i}>
              <span className="call-ico">👤</span>
              <span className="call-info">
                <span className="call-title">{r.name || users?.[r.uid || ""]?.name || "Пользователь"}</span>
                <span className="call-sub">{formatWhen(r.at)} · +{r.bonus || 500} Des</span>
              </span>
            </div>
          ))}
          {list.length === 0 && <div className="panel-empty">Пока никто не зарегистрировался по твоей ссылке.</div>}
        </div>
      </div>
    </div>
  );
}

/* ================== Для бизнеса ================== */

function BusinessPanel({ uid, profile, onVerify }) {
  const [shop, setShop] = useState({});
  const [name, setName] = useState("");
  const [desc, setDesc] = useState("");
  const [autoReply, setAutoReply] = useState("");
  const [pName, setPName] = useState("");
  const [pPrice, setPPrice] = useState("");
  const [pEmoji, setPEmoji] = useState("📦");
  const [pDesc, setPDesc] = useState("");
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");

  const verified = profile?.phoneVerified === true;

  useEffect(() => {
    const unsub = onValue(
      ref(db, `shops/${uid}`),
      (s) => {
        const v = s.val() || {};
        setShop(v);
        setName(v.name || "");
        setDesc(v.desc || "");
        setAutoReply(v.autoReply || "");
      },
      () => {}
    );
    return unsub;
  }, [uid]);

  async function save(e) {
    e.preventDefault();
    setError("");
    setOk("");
    if (!verified) {
      setError("Сначала подтверди номер телефона в разделе «Верификация аккаунта».");
      return;
    }
    try {
      await update(ref(db, `shops/${uid}`), {
        name: name.trim().slice(0, 60) || profile.name,
        desc: desc.trim().slice(0, 200),
        autoReply: autoReply.trim().slice(0, 300),
        verified: true,
        updatedAt: Date.now(),
      });
      setOk("Профиль компании и автоответчик сохранены.");
    } catch (err) {
      setError("Не удалось сохранить: " + (err.message || "ошибка"));
    }
  }

  async function addProduct() {
    setError("");
    setOk("");
    if (!verified) {
      setError("Товары можно добавлять только после верификации по номеру телефона.");
      return;
    }
    if (!pName.trim()) {
      setError("Введи название товара.");
      return;
    }
    const price = Math.max(0, Math.floor(Number(pPrice) || 0));
    try {
      await push(ref(db, `shops/${uid}/products`), {
        name: pName.trim().slice(0, 60),
        price,
        emoji: pEmoji.trim().slice(0, 4) || "📦",
        desc: pDesc.trim().slice(0, 120),
        createdAt: Date.now(),
      });
      setPName("");
      setPPrice("");
      setPDesc("");
      setOk("Товар добавлен в магазин.");
    } catch (err) {
      setError("Не удалось добавить товар: " + (err.message || "ошибка"));
    }
  }

  async function delProduct(id) {
    try {
      await remove(ref(db, `shops/${uid}/products/${id}`));
    } catch (err) {
      setError("Не удалось удалить товар: " + (err.message || "ошибка"));
    }
  }

  const products = Object.entries(shop.products || {});

  return (
    <div className="settings-pane">
      {!verified && (
        <div className="card lock-card">
          <div className="card-title">🔒 Нужна верификация по номеру телефона</div>
          <p className="settings-hint">
            Профиль компании, автоответчик и магазин товаров откроются после того, как ты
            подтвердишь номер телефона.
          </p>
          <button type="button" className="btn-primary btn-small" onClick={onVerify}>
            Пройти верификацию
          </button>
        </div>
      )}

      <form className="card" onSubmit={save}>
        <div className="card-title">💼 Профиль компании</div>
        <label className="field">
          <span>Название компании</span>
          <input type="text" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder="Например: Desatka Shop" disabled={!verified} />
        </label>
        <label className="field">
          <span>Описание</span>
          <input type="text" value={desc} maxLength={200} onChange={(e) => setDesc(e.target.value)} placeholder="Чем ты занимаешься" disabled={!verified} />
        </label>
        <div className="card-title card-title-gap">⚡ Автоответчик</div>
        <label className="field">
          <span>Быстрый ответ на входящие сообщения</span>
          <textarea rows={2} value={autoReply} maxLength={300} onChange={(e) => setAutoReply(e.target.value)} placeholder="Например: Спасибо за сообщение! Отвечу скоро." disabled={!verified} />
        </label>
        {error && (
          <div className="auth-error" role="alert">
            {error}
          </div>
        )}
        {ok && <div className="ok-msg">{ok}</div>}
        <button type="submit" className="btn-primary btn-small" disabled={!verified}>
          Сохранить
        </button>
      </form>

      <div className="card">
        <div className="card-title">🛍 Магазин товаров</div>
        {!verified ? (
          <div className="settings-muted">Добавление товаров доступно после верификации.</div>
        ) : (
          <>
            <div className="inline-row">
              <input type="text" value={pEmoji} maxLength={4} style={{ maxWidth: 64 }} onChange={(e) => setPEmoji(e.target.value)} placeholder="📦" />
              <input type="text" value={pName} maxLength={60} onChange={(e) => setPName(e.target.value)} placeholder="Название товара" />
              <input type="number" value={pPrice} style={{ maxWidth: 90 }} onChange={(e) => setPPrice(e.target.value)} placeholder="Цена" />
            </div>
            <div className="inline-row">
              <input type="text" value={pDesc} maxLength={120} onChange={(e) => setPDesc(e.target.value)} placeholder="Описание (необязательно)" />
              <button type="button" className="btn-primary btn-small" onClick={addProduct}>
                Добавить
              </button>
            </div>
            <div className="shop-list">
              {products.map(([id, p]) => (
                <div className="shop-item" key={id}>
                  <span className="shop-emoji">{p.emoji || "📦"}</span>
                  <span className="shop-info">
                    <span className="shop-name">{p.name}</span>
                    {p.desc && <span className="shop-desc">{p.desc}</span>}
                  </span>
                  <span className="des-chip">💎 {p.price || 0}</span>
                  <button type="button" className="btn-ghost btn-small" onClick={() => delProduct(id)}>
                    ✕
                  </button>
                </div>
              ))}
              {products.length === 0 && <div className="panel-empty">Товаров пока нет.</div>}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

/* ================== Верификация по номеру телефона ================== */

function normalizePhone(v) {
  const d = String(v || "").replace(/\D/g, "");
  return d ? "+" + d.slice(0, 15) : "";
}

function VerifyPanel({ uid, profile, users, onOpenCalls }) {
  const [phone, setPhone] = useState(profile?.phone || "");
  const [sentCode, setSentCode] = useState("");
  const [sentPhone, setSentPhone] = useState("");
  const [code, setCode] = useState("");
  const [calls, setCalls] = useState({});
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const unsub = onValue(
      ref(db, `calls/${uid}`),
      (s) => setCalls(s.val() || {}),
      () => {}
    );
    return unsub;
  }, [uid]);

  const verified = profile?.phoneVerified === true;

  async function callMe() {
    setError("");
    setOk("");
    const clean = normalizePhone(phone);
    if (clean.length < 8) {
      setError("Введи номер телефона, например +7 999 123-45-67.");
      return;
    }
    setBusy(true);
    try {
      const c = String(Math.floor(100000 + Math.random() * 900000));
      await push(ref(db, `calls/${uid}`), {
        kind: "verify",
        title: "Входящий звонок — подтверждение номера",
        phone: clean,
        code: c,
        at: Date.now(),
      });
      setSentCode(c);
      setSentPhone(clean);
      setOk("Звонок с кодом отправлен. Открой вкладку «Звонки» и посмотри код.");
    } catch (err) {
      setError("Не удалось отправить звонок: " + (err.message || "ошибка"));
    } finally {
      setBusy(false);
    }
  }

  async function confirm() {
    setError("");
    setOk("");
    const clean = normalizePhone(phone);
    if (verified && clean === normalizePhone(profile.phone)) {
      setOk("Номер уже подтверждён.");
      return;
    }
    const taken = Object.entries(users || {}).some(
      ([id, u]) => id !== uid && u && u.phoneVerified === true && normalizePhone(u.phone) === clean
    );
    if (taken) {
      setError("Этот номер уже привязан к другому аккаунту.");
      return;
    }
    const latest = Object.entries(calls || {})
      .map(([id, c]) => ({ id, ...(c || {}) }))
      .filter((c) => c && c.kind === "verify" && c.code && normalizePhone(c.phone) === clean)
      .sort((a, b) => (b.at || 0) - (a.at || 0))[0];
    const expected = latest?.code || (clean === sentPhone ? sentCode : "");
    if (!expected) {
      setError("Сначала запроси звонок с кодом.");
      return;
    }
    if (String(code).replace(/\D/g, "").length !== 6 || code !== expected) {
      setError("Неверный код. Посмотри код во вкладке «Звонки».");
      return;
    }
    setBusy(true);
    try {
      await update(ref(db, `users/${uid}`), { phone: clean, phoneVerified: true });
      if (latest?.id) {
        update(ref(db, `calls/${uid}/${latest.id}`), { used: true }).catch(() => {});
      }
      setOk("Номер привязан! Для бизнеса открыты автоответчик и магазин.");
    } catch (err) {
      setError("Не удалось подтвердить номер: " + (err.message || "ошибка"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="settings-pane">
      <div className="card">
        <div className="card-title">📱 Привязка номера телефона</div>
        <p className="settings-hint">
          Аккаунт, созданный через почту, можно привязать к номеру телефона. Код подтверждения
          приходит входящим звонком во вкладку «Звонки». После привязки откроются профиль
          компании, автоответчик и магазин товаров.
        </p>
        <span className={"status-pill " + (verified ? "status-on" : "status-off")}>
          {verified ? `Номер подтверждён: ${profile.phone}` : "Номер не подтверждён"}
        </span>
        <label className="field">
          <span>Номер телефона</span>
          <input
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+7 999 123-45-67"
            autoComplete="tel"
            disabled={verified}
          />
        </label>
        {!verified && (
          <div className="settings-actions">
            <button type="button" className="btn-primary btn-small" disabled={busy} onClick={callMe}>
              📞 Получить звонок с кодом
            </button>
            <button type="button" className="btn-ghost btn-small" onClick={onOpenCalls}>
              Открыть «Звонки»
            </button>
          </div>
        )}
        {!verified && (
          <label className="field">
            <span>Код из звонка</span>
            <input
              type="text"
              inputMode="numeric"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              placeholder="6 цифр"
            />
          </label>
        )}
        {error && (
          <div className="auth-error" role="alert">
            {error}
          </div>
        )}
        {ok && <div className="ok-msg">{ok}</div>}
        {!verified && (
          <button type="button" className="btn-primary btn-small" disabled={busy} onClick={confirm}>
            Подтвердить номер
          </button>
        )}
      </div>
    </div>
  );
}

/* ================== FAQ и политика ================== */

const FAQ = [
  ["Как купить подарок за Des?", "Открой Настройки → Подарки → «Купить подарок». Выбери подарок и получателя."],
  ["Как улучшить подарок?", "В разделе Подарки нажми «Улучшить» под обычным подарком. Это стоит 1000 Des. Подарок получит уникальный номер, модель, фон и эффект."],
  ["Как поставить подарок рядом с именем?", "Нужен премиум. В разделе Подарки нажми «К имени». Можно поставить до 3 подарков."],
  ["Как пригласить друга?", "Настройки → Реферальная программа → скопируй ссылку. Когда друг зарегистрируется по ней, ты получишь 500 Des."],
  ["Как подтвердить номер телефона?", "Настройки → Верификация аккаунта. Запроси звонок с кодом и посмотри код во вкладке «Звонки»."],
  ["Как открыть профиль по QR-коду?", "В профиле нажми «QR-код». Внизу профиля есть «Сканировать QR»."],
];

function FaqPanel() {
  return (
    <div className="settings-pane">
      {FAQ.map(([q, a]) => (
        <details className="card faq-item" key={q}>
          <summary>{q}</summary>
          <p className="settings-hint">{a}</p>
        </details>
      ))}
    </div>
  );
}

function PrivacyPanel() {
  return (
    <div className="settings-pane">
      <div className="card">
        <div className="card-title">📄 Политика конфиденциальности Desatka</div>
        <p className="settings-hint">
          Desatka хранит имя, email или номер телефона, аватар, сообщения, подарки и настройки в
          Firebase. Данные видны только участникам твоих чатов и администрации мессенджера.
        </p>
        <p className="settings-hint">
          Пароль входа хранит Firebase Authentication. Облачный пароль и секрет 2FA хранятся только
          как хеш или в закрытом разделе, доступном только тебе.
        </p>
        <p className="settings-hint">
          Мы не продаём данные и не передаём их третьим лицам. Ты можешь удалить аккаунт в
          настройках.
        </p>
      </div>
    </div>
  );
}

/* ================== Аккаунты и удаление ================== */

function AccountsPanel({ profile, onLogout }) {
  const [accounts, setAccounts] = useState([]);
  useEffect(() => {
    try {
      setAccounts(JSON.parse(localStorage.getItem("desatka_accounts") || "[]"));
    } catch {
      setAccounts([]);
    }
  }, []);

  function removeAcc(email) {
    const next = accounts.filter((a) => a.email !== email);
    setAccounts(next);
    try {
      localStorage.setItem("desatka_accounts", JSON.stringify(next));
    } catch {
      // ignore
    }
  }

  return (
    <div className="settings-pane">
      <div className="card">
        <div className="card-title">👥 Аккаунты на этом устройстве</div>
        <div className="call-list">
          {accounts.map((a) => (
            <div className="call-row" key={a.email}>
              <span className="call-ico">👤</span>
              <span className="call-info">
                <span className="call-title">{a.name || a.email}</span>
                <span className="call-sub">{a.email}</span>
              </span>
              {a.email !== (profile.email || "") && (
                <button type="button" className="btn-ghost btn-small" onClick={() => removeAcc(a.email)}>
                  Убрать
                </button>
              )}
            </div>
          ))}
          {accounts.length === 0 && <div className="panel-empty">Список аккаунтов пуст.</div>}
        </div>
        <button type="button" className="btn-primary btn-small" onClick={onLogout}>
          Выйти и войти в другой аккаунт
        </button>
      </div>
    </div>
  );
}

function DeletePanel({ uid, onLogout }) {
  const [word, setWord] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function doDelete() {
    if (word.trim().toUpperCase() !== "УДАЛИТЬ") {
      setError("Введи слово УДАЛИТЬ, чтобы подтвердить.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await remove(ref(db, `users/${uid}`)).catch(() => {});
      await remove(ref(db, `settings/${uid}`)).catch(() => {});
      await remove(ref(db, `private/${uid}`)).catch(() => {});
      await remove(ref(db, `shops/${uid}`)).catch(() => {});
      await remove(ref(db, `scheduled/${uid}`)).catch(() => {});
      await remove(ref(db, `sessions/${uid}`)).catch(() => {});
      await fbSignOut(auth).catch(() => {});
      onLogout();
    } catch (err) {
      setError("Не удалось удалить аккаунт: " + (err.message || "ошибка"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="settings-pane">
      <div className="card">
        <div className="card-title">⚠️ Удалить аккаунт</div>
        <p className="settings-hint">
          Аккаунт, профиль, настройки, магазин и личные данные будут удалены. Действие нельзя
          отменить. Для полного удаления войди заново и повтори, если Firebase попросит повторный
          вход.
        </p>
        <label className="field">
          <span>Напиши УДАЛИТЬ для подтверждения</span>
          <input type="text" value={word} onChange={(e) => setWord(e.target.value)} placeholder="УДАЛИТЬ" />
        </label>
        {error && (
          <div className="auth-error" role="alert">
            {error}
          </div>
        )}
        <button type="button" className="btn-danger" disabled={busy} onClick={doDelete}>
          {busy ? "Удаляем…" : "Удалить аккаунт"}
        </button>
      </div>
    </div>
  );
}
