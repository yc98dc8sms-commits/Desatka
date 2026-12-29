import { useEffect, useMemo, useState } from "react";
import { ref, onValue, update, set, remove } from "firebase/database";
import { db } from "../firebase";
import { formatTime } from "../lib/constants";

const EMOJI = ["😊", "😎", "🔥", "💎", "🎮", "🎧", "💤", "🚀", "👑", "🌈", "❤️", "🤖"];

/** Дополнительные настройки: статус, друзья, тема по расписанию, уведомления. */
export default function ExtrasModal({ profile, users, onClose }) {
  const uid = profile.uid;
  const [settings, setSettings] = useState({});
  const [friends, setFriends] = useState({});
  const [requests, setRequests] = useState({});
  const [q, setQ] = useState("");
  const [emoji, setEmoji] = useState(() => profile.status?.emoji || "😊");
  const [statusText, setStatusText] = useState(() => profile.status?.text || "");
  const [darkFrom, setDarkFrom] = useState("22:00");
  const [darkTo, setDarkTo] = useState("07:00");
  const [autoTheme, setAutoTheme] = useState(false);
  const [disappear, setDisappear] = useState(0);
  const [notifyState, setNotifyState] = useState(() =>
    typeof Notification !== "undefined" ? Notification.permission : "unsupported"
  );
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const u1 = onValue(ref(db, `settings/${uid}`), (s) => {
      const v = s.val() || {};
      setSettings(v);
      setAutoTheme(!!v.autoTheme);
      if (v.darkFrom) setDarkFrom(v.darkFrom);
      if (v.darkTo) setDarkTo(v.darkTo);
      setDisappear(Number(v.disappear) || 0);
    }, () => {});
    const u2 = onValue(ref(db, `friends/${uid}`), (s) => setFriends(s.val() || {}), () => {});
    const u3 = onValue(ref(db, `friendReq/${uid}`), (s) => setRequests(s.val() || {}), () => {});
    return () => {
      u1();
      u2();
      u3();
    };
  }, [uid]);

  const friendList = useMemo(
    () => Object.entries(friends || {}).map(([id, f]) => ({ uid: id, ...(f || {}) })),
    [friends]
  );
  const reqList = useMemo(
    () => Object.entries(requests || {}).map(([id, r]) => ({ uid: id, ...(r || {}) })),
    [requests]
  );
  const found = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return [];
    return Object.entries(users || {})
      .filter(([id]) => id !== uid)
      .filter(([, u]) => u && ((u.name || "").toLowerCase().includes(s) || id === s))
      .slice(0, 6);
  }, [users, q, uid]);

  async function act(fn, okText) {
    setError("");
    setOk("");
    setBusy(true);
    try {
      await fn();
      if (okText) setOk(okText);
    } catch (err) {
      setError((err && err.message) || "Не получилось. Проверь правила базы.");
    } finally {
      setBusy(false);
    }
  }

  function saveStatus() {
    act(
      () =>
        update(ref(db, `users/${uid}`), {
          status: { emoji, text: statusText.trim().slice(0, 60) },
        }),
      "Статус сохранён."
    );
  }

  function saveSchedule() {
    act(
      () => update(ref(db, `settings/${uid}`), { autoTheme, darkFrom, darkTo }),
      "Расписание темы сохранено."
    );
  }

  function saveDisappear() {
    act(
      () => update(ref(db, `settings/${uid}`), { disappear: Number(disappear) || 0 }),
      "Исчезающие сообщения сохранены."
    );
  }

  async function askNotify() {
    setError("");
    if (typeof Notification === "undefined") {
      setError("Уведомления не поддерживаются в этом браузере.");
      return;
    }
    try {
      const res = await Notification.requestPermission();
      setNotifyState(res);
      if (res === "granted") setOk("Уведомления включены, пока открыт сайт.");
      else setError("Браузер не дал разрешение на уведомления.");
    } catch {
      setError("Не удалось включить уведомления.");
    }
  }

  function addFriend(fid) {
    const u = users?.[fid];
    const now = Date.now();
    act(
      () => set(ref(db, `friendReq/${fid}/${uid}`), { from: uid, at: now, name: profile.name || "Пользователь" }),
      "Заявка отправлена."
    );
    setQ("");
    return u;
  }

  function acceptReq(from) {
    const now = Date.now();
    const name = users?.[from]?.name || requests?.[from]?.name || "Пользователь";
    const meName = profile.name || "Пользователь";
    act(async () => {
      await update(ref(db), {
        [`friends/${uid}/${from}`]: { at: now, name },
        [`friends/${from}/${uid}`]: { at: now, name: meName },
      });
      await remove(ref(db, `friendReq/${uid}/${from}`));
    }, "Теперь вы друзья.");
  }

  function declineReq(from) {
    act(() => remove(ref(db, `friendReq/${uid}/${from}`)), "Заявка отклонена.");
  }

  function removeFriend(fid) {
    act(async () => {
      await remove(ref(db, `friends/${uid}/${fid}`));
      await remove(ref(db, `friends/${fid}/${uid}`));
    }, "Удалён из друзей.");
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal extras-modal"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
      >
        <div className="modal-head">
          <h3>Ещё</h3>
          <button type="button" className="btn-icon" onClick={onClose} aria-label="Закрыть">
            ✕
          </button>
        </div>
        <div className="modal-body">
          {error && (
            <div className="auth-error" role="alert">
              {error}
            </div>
          )}
          {ok && <div className="ok-msg">{ok}</div>}

          <div className="section-label">Статус</div>
          <p className="settings-hint">Статус виден рядом с твоим именем в чатах.</p>
          <div className="status-emoji-row">
            {EMOJI.map((e) => (
              <button
                key={e}
                type="button"
                className={"status-emoji" + (emoji === e ? " status-emoji-on" : "")}
                onClick={() => setEmoji(e)}
              >
                {e}
              </button>
            ))}
          </div>
          <div className="extras-form">
            <input
              className="extras-input"
              type="text"
              maxLength={60}
              value={statusText}
              onChange={(e) => setStatusText(e.target.value)}
              placeholder="Например: на связи"
            />
            <button type="button" className="btn-primary btn-small" disabled={busy} onClick={saveStatus}>
              Сохранить статус
            </button>
          </div>

          <div className="section-label">Уведомления</div>
          <p className="settings-hint">
            Уведомления приходят, пока сайт открыт в браузере. Нажми кнопку и разреши уведомления.
          </p>
          <button type="button" className="btn-primary btn-small" onClick={askNotify}>
            {notifyState === "granted" ? "Уведомления включены" : "Включить уведомления"}
          </button>

          <div className="section-label">Тема по расписанию</div>
          <p className="settings-hint">
            Тёмная тема включается в указанное время, светлая — в остальное.
          </p>
          <label className="extras-check">
            <input
              type="checkbox"
              checked={autoTheme}
              onChange={(e) => setAutoTheme(e.target.checked)}
            />
            <span>Включать темы по времени</span>
          </label>
          <div className="extras-row">
            <label className="extras-field">
              <span>Тёмная с</span>
              <input type="time" value={darkFrom} onChange={(e) => setDarkFrom(e.target.value)} />
            </label>
            <label className="extras-field">
              <span>Тёмная до</span>
              <input type="time" value={darkTo} onChange={(e) => setDarkTo(e.target.value)} />
            </label>
          </div>
          <button type="button" className="btn-primary btn-small" disabled={busy} onClick={saveSchedule}>
            Сохранить расписание
          </button>

          <div className="section-label">Исчезающие сообщения</div>
          <p className="settings-hint">
            Сообщения старше выбранного времени скрываются в чатах на этом устройстве.
          </p>
          <div className="extras-form">
            <select
              className="extras-input"
              value={disappear}
              onChange={(e) => setDisappear(Number(e.target.value))}
            >
              <option value={0}>Выключено</option>
              <option value={60}>1 минута</option>
              <option value={3600}>1 час</option>
              <option value={86400}>24 часа</option>
            </select>
            <button type="button" className="btn-primary btn-small" disabled={busy} onClick={saveDisappear}>
              Сохранить
            </button>
          </div>

          <div className="section-label">Друзья · {friendList.length}</div>
          <div className="extras-form">
            <input
              className="extras-input"
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Найти пользователя по имени"
            />
            {q.trim() && (
              <div className="extras-pick">
                {found.length === 0 && <span className="extras-muted">Никого не нашли.</span>}
                {found.map(([id, u]) => (
                  <button
                    key={id}
                    type="button"
                    className="extras-pick-btn"
                    disabled={busy}
                    onClick={() => addFriend(id)}
                  >
                    {u.avatar || "🙂"} {u.name || "Пользователь"} · добавить
                  </button>
                ))}
              </div>
            )}
          </div>

          {reqList.length > 0 && (
            <>
              <div className="extras-sub">Заявки в друзья</div>
              {reqList.map((r) => (
                <div className="friend-row" key={r.uid}>
                  <span className="friend-name">
                    {users?.[r.uid]?.avatar || "🙂"} {r.name || users?.[r.uid]?.name || "Пользователь"}
                  </span>
                  <span className="friend-actions">
                    <button type="button" className="btn-primary btn-small" disabled={busy} onClick={() => acceptReq(r.uid)}>
                      Принять
                    </button>
                    <button type="button" className="btn-ghost btn-small" disabled={busy} onClick={() => declineReq(r.uid)}>
                      ✕
                    </button>
                  </span>
                </div>
              ))}
            </>
          )}

          {friendList.length === 0 && reqList.length === 0 && (
            <div className="panel-empty">Друзей пока нет. Найди друга по имени и отправь заявку.</div>
          )}
          {friendList.map((f) => (
            <div className="friend-row" key={f.uid}>
              <span className="friend-name">
                {users?.[f.uid]?.avatar || "🙂"} {users?.[f.uid]?.name || f.name || "Пользователь"}
                {f.at ? <span className="friend-at"> · с {formatTime(f.at)}</span> : null}
              </span>
              <button type="button" className="btn-ghost btn-small" disabled={busy} onClick={() => removeFriend(f.uid)}>
                Убрать
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
