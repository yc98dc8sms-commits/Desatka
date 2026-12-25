import { useEffect, useMemo, useState } from "react";
import { ref, onValue, update, remove } from "firebase/database";
import {
  EmailAuthProvider,
  reauthenticateWithCredential,
  updatePassword,
  signOut,
} from "firebase/auth";
import { auth, db } from "../firebase";
import { THEMES, findTheme, formatWhen } from "../lib/constants";
import {
  compressImage,
  generateTotpSecret,
  hashCloudPassword,
  totpUri,
  verifyCloudPassword,
  verifyTotp,
} from "../lib/security";
import RulesModal from "./RulesModal";

const TABS = [
  { id: "themes", label: "🎨 Темы" },
  { id: "account", label: "🔑 Пароль" },
  { id: "security", label: "🛡 2FA и облачный пароль" },
  { id: "sessions", label: "📱 Сессии" },
];

const REAUTH_ERRORS = {
  "auth/wrong-password": "Неверный текущий пароль.",
  "auth/invalid-credential": "Неверный текущий пароль.",
  "auth/weak-password": "Слишком простой пароль. Нужно минимум 6 символов.",
  "auth/too-many-requests": "Слишком много попыток. Попробуй позже.",
  "auth/requires-recent-login": "Войди заново и повтори действие.",
  "auth/network-request-failed": "Нет связи с сервером. Проверь интернет.",
};

export default function SettingsModal({ uid, profile, settings, security, sid, onClose }) {
  const [tab, setTab] = useState("themes");
  const [showRules, setShowRules] = useState(false);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal modal-wide settings-modal"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Настройки"
      >
        <div className="modal-head">
          <h3>⚙️ Настройки</h3>
          <button className="btn-icon" onClick={onClose} aria-label="Закрыть">
            ✕
          </button>
        </div>

        <div className="tabs modal-tabs settings-tabs">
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

        <div className="modal-body">
          {tab === "themes" && <ThemesTab uid={uid} settings={settings} />}
          {tab === "account" && <AccountTab profile={profile} />}
          {tab === "security" && <SecurityTab uid={uid} profile={profile} security={security} />}
          {tab === "sessions" && <SessionsTab uid={uid} sid={sid} />}
        </div>

        <div className="modal-foot">
          <button type="button" className="btn-ghost" onClick={() => setShowRules(true)}>
            📜 Правила
          </button>
          <button type="button" className="btn-ghost" onClick={onClose}>
            Закрыть
          </button>
        </div>

        {showRules && <RulesModal onClose={() => setShowRules(false)} />}
      </div>
    </div>
  );
}

/* ================== Темы и фото-фон ================== */

export function ThemesTab({ uid, settings }) {
  const themeId = settings?.theme || "violet";
  const [bgUrl, setBgUrl] = useState("");
  const [dim, setDim] = useState(typeof settings?.dim === "number" ? settings.dim : 0.45);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");

  useEffect(() => {
    if (typeof settings?.dim === "number") setDim(settings.dim);
  }, [settings?.dim]);

  async function saveTheme(id) {
    setError("");
    setOk("");
    try {
      await update(ref(db, `settings/${uid}`), { theme: id });
    } catch (err) {
      setError("Не удалось сохранить тему: " + err.message);
    }
  }

  async function saveBg(value, message) {
    setError("");
    setOk("");
    try {
      await update(ref(db, `settings/${uid}`), { bg: value || null, dim });
      setOk(message);
    } catch (err) {
      setError("Не удалось сохранить фон: " + err.message);
    }
  }

  async function onFile(e) {
    const file = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Выбери файл изображения (JPG или PNG).");
      return;
    }
    setBusy(true);
    setError("");
    setOk("");
    try {
      const dataUrl = await compressImage(file, 1400, 0.7);
      await update(ref(db, `settings/${uid}`), { bg: dataUrl, dim });
      setOk("Фото установлено на фон.");
    } catch (err) {
      setError("Не удалось загрузить фото: " + (err.message || "ошибка"));
    } finally {
      setBusy(false);
    }
  }

  function applyUrl() {
    const url = bgUrl.trim();
    if (!/^https?:\/\//i.test(url)) {
      setError("Вставь ссылку на фото, которая начинается с http:// или https://");
      return;
    }
    saveBg(url, "Фон установлен по ссылке.");
  }

  function commitDim(v) {
    setDim(v);
    update(ref(db, `settings/${uid}`), { dim: v }).catch(() => {});
  }

  const hasBg = !!settings?.bg;

  return (
    <div className="settings-pane">
      <div className="settings-section-title">Тема оформления</div>
      <div className="theme-grid">
        {THEMES.map((t) => (
          <button
            key={t.id}
            type="button"
            className={"theme-card" + (themeId === t.id ? " theme-card-active" : "")}
            onClick={() => saveTheme(t.id)}
          >
            <span
              className="theme-preview"
              style={{ background: `linear-gradient(135deg, ${t.accent}, ${t.accent2})` }}
            >
              <span style={{ background: t.bg }} />
            </span>
            <span className="theme-name">{t.name}</span>
            {themeId === t.id && <span className="theme-check">✓</span>}
          </button>
        ))}
      </div>
      <p className="settings-hint">
        Тема меняет цвет кнопок, ссылок и фон мессенджера. Сейчас: {findTheme(themeId).name}.
      </p>

      <div className="settings-section-title">Фото на фон</div>
      <div
        className="bg-preview"
        style={{
          backgroundImage: hasBg
            ? `linear-gradient(rgba(4,4,12,${dim}), rgba(4,4,12,${dim})), url("${String(settings.bg).replace(/"/g, "%22")}")`
            : `linear-gradient(135deg, ${findTheme(themeId).accent}55, ${findTheme(themeId).accent2}55)`,
        }}
      >
        {!hasBg && <span>Фон без фото</span>}
      </div>

      <div className="settings-actions">
        <label className="btn-primary btn-file">
          {busy ? "Загружаем…" : "📷 Выбрать фото"}
          <input type="file" accept="image/*" onChange={onFile} disabled={busy} hidden />
        </label>
        {hasBg && (
          <button
            type="button"
            className="btn-ghost"
            onClick={() => saveBg(null, "Фото убрано с фона.")}
          >
            Убрать фото
          </button>
        )}
      </div>

      <div className="field">
        <span>Или ссылка на фото</span>
        <div className="inline-row">
          <input
            type="url"
            value={bgUrl}
            onChange={(e) => setBgUrl(e.target.value)}
            placeholder="https://example.com/photo.jpg"
          />
          <button type="button" className="btn-primary btn-small" onClick={applyUrl}>
            Применить
          </button>
        </div>
      </div>

      <label className="field">
        <span>Затемнение фото: {Math.round(dim * 100)}%</span>
        <input
          className="dim-range"
          type="range"
          min="0"
          max="0.85"
          step="0.05"
          value={dim}
          onChange={(e) => setDim(Number(e.target.value))}
          onMouseUp={(e) => commitDim(Number(e.currentTarget.value))}
          onTouchEnd={(e) => commitDim(Number(e.currentTarget.value))}
          onKeyUp={(e) => commitDim(Number(e.currentTarget.value))}
        />
      </label>

      {error && (
        <div className="auth-error" role="alert">
          {error}
        </div>
      )}
      {ok && <div className="ok-msg">{ok}</div>}
    </div>
  );
}

/* ================== Смена пароля ================== */

export function AccountTab({ profile }) {
  const [oldPass, setOldPass] = useState("");
  const [newPass, setNewPass] = useState("");
  const [repeat, setRepeat] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");

  async function changePassword(e) {
    e.preventDefault();
    if (busy) return;
    setError("");
    setOk("");
    const user = auth.currentUser;
    if (!user || !user.email) {
      setError("Нет активного пользователя.");
      return;
    }
    if (!oldPass) {
      setError("Введи текущий пароль.");
      return;
    }
    if (newPass.length < 6) {
      setError("Новый пароль должен быть минимум 6 символов.");
      return;
    }
    if (newPass !== repeat) {
      setError("Новый пароль и повтор не совпадают.");
      return;
    }
    setBusy(true);
    try {
      const cred = EmailAuthProvider.credential(user.email, oldPass);
      await reauthenticateWithCredential(user, cred);
      await updatePassword(user, newPass);
      setOldPass("");
      setNewPass("");
      setRepeat("");
      setOk("Пароль изменён. Теперь входи с новым паролем.");
    } catch (err) {
      setError(REAUTH_ERRORS[err.code] || "Не удалось изменить пароль: " + (err.code || err.message));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="settings-pane">
      <div className="settings-section-title">Аккаунт</div>
      <div className="settings-info-card">
        <div>
          <b>{profile.name}</b>
        </div>
        <div className="settings-muted">{profile.email || "без email"}</div>
      </div>

      <div className="settings-section-title">Смена пароля входа</div>
      <form onSubmit={changePassword} noValidate>
        <label className="field">
          <span>Текущий пароль</span>
          <input
            type="password"
            value={oldPass}
            onChange={(e) => setOldPass(e.target.value)}
            autoComplete="current-password"
            placeholder="Текущий пароль"
          />
        </label>
        <label className="field">
          <span>Новый пароль</span>
          <input
            type="password"
            value={newPass}
            onChange={(e) => setNewPass(e.target.value)}
            autoComplete="new-password"
            placeholder="Минимум 6 символов"
          />
        </label>
        <label className="field">
          <span>Повтори новый пароль</span>
          <input
            type="password"
            value={repeat}
            onChange={(e) => setRepeat(e.target.value)}
            autoComplete="new-password"
            placeholder="Ещё раз"
          />
        </label>

        {error && (
          <div className="auth-error" role="alert">
            {error}
          </div>
        )}
        {ok && <div className="ok-msg">{ok}</div>}

        <button className="btn-primary" type="submit" disabled={busy}>
          {busy ? "Меняем…" : "Сменить пароль"}
        </button>
      </form>
      <p className="settings-hint">
        Пароль входа хранит Firebase Authentication. Облачный пароль и 2FA — во вкладке «🛡 2FA и
        облачный пароль».
      </p>
    </div>
  );
}

/* ================== 2FA и облачный пароль ================== */

export function SecurityTab({ uid, profile, security }) {
  const hasCloud = !!security?.cloudHash;
  const totpEnabled = security?.totpEnabled === true;
  const totpSecret = security?.totpSecret || "";

  const [cloudCurrent, setCloudCurrent] = useState("");
  const [cloudNew, setCloudNew] = useState("");
  const [cloudBusy, setCloudBusy] = useState(false);
  const [cloudError, setCloudError] = useState("");
  const [cloudOk, setCloudOk] = useState("");

  const [pendingSecret, setPendingSecret] = useState("");
  const [totpCodeInput, setTotpCodeInput] = useState("");
  const [totpBusy, setTotpBusy] = useState(false);
  const [totpError, setTotpError] = useState("");
  const [totpOk, setTotpOk] = useState("");
  const [showSecret, setShowSecret] = useState(false);

  async function saveCloudPassword() {
    if (cloudBusy) return;
    setCloudError("");
    setCloudOk("");
    if (cloudNew.trim().length < 4) {
      setCloudError("Облачный пароль должен быть минимум 4 символа.");
      return;
    }
    setCloudBusy(true);
    try {
      if (hasCloud) {
        const ok = await verifyCloudPassword(cloudCurrent, {
          hash: security.cloudHash,
          salt: security.cloudSalt,
        });
        if (!ok) {
          setCloudError("Неверный текущий облачный пароль.");
          setCloudBusy(false);
          return;
        }
      }
      const { hash, salt } = await hashCloudPassword(cloudNew);
      await update(ref(db, `private/${uid}/security`), { cloudHash: hash, cloudSalt: salt });
      setCloudCurrent("");
      setCloudNew("");
      setCloudOk(hasCloud ? "Облачный пароль изменён." : "Облачный пароль установлен.");
    } catch (err) {
      setCloudError("Не удалось сохранить: " + (err.message || "ошибка"));
    } finally {
      setCloudBusy(false);
    }
  }

  async function removeCloudPassword() {
    if (cloudBusy) return;
    setCloudError("");
    setCloudOk("");
    if (hasCloud) {
      const ok = await verifyCloudPassword(cloudCurrent, {
        hash: security.cloudHash,
        salt: security.cloudSalt,
      });
      if (!ok) {
        setCloudError("Введи текущий облачный пароль, чтобы убрать его.");
        return;
      }
    }
    setCloudBusy(true);
    try {
      await update(ref(db, `private/${uid}/security`), { cloudHash: null, cloudSalt: null });
      setCloudCurrent("");
      setCloudNew("");
      setCloudOk("Облачный пароль убран.");
    } catch (err) {
      setCloudError("Не удалось убрать: " + (err.message || "ошибка"));
    } finally {
      setCloudBusy(false);
    }
  }

  function startTotp() {
    setTotpError("");
    setTotpOk("");
    setTotpCodeInput("");
    setShowSecret(true);
    setPendingSecret(generateTotpSecret());
  }

  async function confirmTotp() {
    if (totpBusy) return;
    setTotpError("");
    setTotpOk("");
    if (!pendingSecret) return;
    const ok = await verifyTotp(pendingSecret, totpCodeInput);
    if (!ok) {
      setTotpError("Код не подходит. Проверь время на устройстве и попробуй новый код.");
      return;
    }
    setTotpBusy(true);
    try {
      await update(ref(db, `private/${uid}/security`), {
        totpEnabled: true,
        totpSecret: pendingSecret,
      });
      setPendingSecret("");
      setTotpCodeInput("");
      setTotpOk("Двухфакторная аутентификация включена.");
    } catch (err) {
      setTotpError("Не удалось включить 2FA: " + (err.message || "ошибка"));
    } finally {
      setTotpBusy(false);
    }
  }

  async function disableTotp() {
    if (totpBusy) return;
    setTotpError("");
    setTotpOk("");
    const ok = await verifyTotp(totpSecret, totpCodeInput);
    if (!ok) {
      setTotpError("Введи верный код из приложения-аутентификатора, чтобы выключить 2FA.");
      return;
    }
    setTotpBusy(true);
    try {
      await update(ref(db, `private/${uid}/security`), { totpEnabled: false, totpSecret: null });
      setTotpCodeInput("");
      setTotpOk("Двухфакторная аутентификация выключена.");
    } catch (err) {
      setTotpError("Не удалось выключить 2FA: " + (err.message || "ошибка"));
    } finally {
      setTotpBusy(false);
    }
  }

  const uri = totpUri(profile?.email || "", pendingSecret);

  return (
    <div className="settings-pane">
      <div className="settings-section-title">Облачный пароль</div>
      <div className="settings-info-card">
        <span className={"status-pill " + (hasCloud ? "status-on" : "status-off")}>
          {hasCloud ? "Облачный пароль установлен" : "Облачный пароль не установлен"}
        </span>
        <div className="settings-muted">
          Облачный пароль спрашивается при каждом входе. Он хранится в базе только как хеш.
        </div>
      </div>

      <label className="field">
        <span>{hasCloud ? "Текущий облачный пароль" : "Текущий облачный пароль (не нужен)"}</span>
        <input
          type="password"
          value={cloudCurrent}
          onChange={(e) => setCloudCurrent(e.target.value)}
          placeholder={hasCloud ? "Введи текущий облачный пароль" : "Пока не задан"}
          autoComplete="off"
        />
      </label>
      <label className="field">
        <span>{hasCloud ? "Новый облачный пароль" : "Новый облачный пароль"}</span>
        <input
          type="password"
          value={cloudNew}
          onChange={(e) => setCloudNew(e.target.value)}
          placeholder="Минимум 4 символа"
          autoComplete="new-password"
        />
      </label>

      {cloudError && (
        <div className="auth-error" role="alert">
          {cloudError}
        </div>
      )}
      {cloudOk && <div className="ok-msg">{cloudOk}</div>}

      <div className="settings-actions">
        <button type="button" className="btn-primary" disabled={cloudBusy} onClick={saveCloudPassword}>
          {cloudBusy ? "Сохраняем…" : hasCloud ? "Изменить облачный пароль" : "Установить облачный пароль"}
        </button>
        {hasCloud && (
          <button type="button" className="btn-ghost" disabled={cloudBusy} onClick={removeCloudPassword}>
            Убрать облачный пароль
          </button>
        )}
      </div>

      <div className="settings-section-title">Двухфакторная аутентификация (2FA)</div>
      <div className="settings-info-card">
        <span className={"status-pill " + (totpEnabled ? "status-on" : "status-off")}>
          {totpEnabled ? "2FA включена" : "2FA выключена"}
        </span>
        <div className="settings-muted">
          При входе нужен 6-значный код из приложения-аутентификатора (Google Authenticator, Aegis,
          1Password и другие).
        </div>
      </div>

      {!totpEnabled && !pendingSecret && (
        <button type="button" className="btn-primary" onClick={startTotp}>
          Включить 2FA
        </button>
      )}

      {!totpEnabled && pendingSecret && (
        <div className="totp-setup">
          <p className="settings-hint">
            Добавь ключ в приложение-аутентификатор: нажми на ссылку на телефоне или введи ключ
            вручную.
          </p>
          <a className="totp-link" href={uri}>
            Открыть в приложении-аутентификаторе
          </a>
          <div className="totp-secret-row">
            <code className="totp-secret">{showSecret ? pendingSecret : "•".repeat(32)}</code>
            <button type="button" className="btn-ghost btn-small" onClick={() => setShowSecret((v) => !v)}>
              {showSecret ? "Скрыть" : "Показать"}
            </button>
          </div>
          <label className="field">
            <span>Код из приложения (6 цифр)</span>
            <input
              type="text"
              inputMode="numeric"
              value={totpCodeInput}
              onChange={(e) => setTotpCodeInput(e.target.value.replace(/\D/g, "").slice(0, 6))}
              placeholder="000000"
              autoComplete="one-time-code"
            />
          </label>
          {totpError && (
            <div className="auth-error" role="alert">
              {totpError}
            </div>
          )}
          <div className="settings-actions">
            <button type="button" className="btn-primary" disabled={totpBusy} onClick={confirmTotp}>
              {totpBusy ? "Проверяем…" : "Подтвердить и включить"}
            </button>
            <button
              type="button"
              className="btn-ghost"
              onClick={() => {
                setPendingSecret("");
                setTotpCodeInput("");
                setTotpError("");
              }}
            >
              Отмена
            </button>
          </div>
        </div>
      )}

      {totpEnabled && (
        <>
          <label className="field">
            <span>Код из приложения, чтобы выключить 2FA</span>
            <input
              type="text"
              inputMode="numeric"
              value={totpCodeInput}
              onChange={(e) => setTotpCodeInput(e.target.value.replace(/\D/g, "").slice(0, 6))}
              placeholder="000000"
              autoComplete="one-time-code"
            />
          </label>
          {totpError && (
            <div className="auth-error" role="alert">
              {totpError}
            </div>
          )}
          <div className="settings-actions">
            <button type="button" className="btn-ghost" disabled={totpBusy} onClick={disableTotp}>
              {totpBusy ? "Проверяем…" : "Выключить 2FA"}
            </button>
          </div>
        </>
      )}

      {totpOk && <div className="ok-msg">{totpOk}</div>}
    </div>
  );
}

/* ================== Сессии ================== */

export function SessionsTab({ uid, sid }) {
  const [sessions, setSessions] = useState({});
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const unsub = onValue(
      ref(db, `sessions/${uid}`),
      (s) => setSessions(s.val() || {}),
      () => {}
    );
    return unsub;
  }, [uid]);

  const list = useMemo(
    () =>
      Object.entries(sessions)
        .map(([id, s]) => ({ id, ...(s || {}) }))
        .sort((a, b) => (b.lastActive || 0) - (a.lastActive || 0)),
    [sessions]
  );

  async function endSession(id) {
    setError("");
    setBusyId(id);
    try {
      await remove(ref(db, `sessions/${uid}/${id}`));
    } catch (err) {
      setError("Не удалось завершить сессию: " + (err.message || "ошибка"));
    } finally {
      setBusyId(null);
    }
  }

  async function leaveHere() {
    setError("");
    setBusyId(sid);
    try {
      await remove(ref(db, `sessions/${uid}/${sid}`));
    } catch {
      // даже если запись не удалилась, выходим
    }
    signOut(auth).catch(() => {});
  }

  return (
    <div className="settings-pane">
      <div className="settings-section-title">Активные сессии</div>
      <p className="settings-hint">
        Здесь видно, где открыт твой аккаунт. Заверши сессию, если не узнаёшь устройство.
      </p>

      {error && (
        <div className="auth-error" role="alert">
          {error}
        </div>
      )}

      {list.length === 0 && (
        <div className="panel-empty">Сессии пока не загрузились. Подожди секунду.</div>
      )}

      <div className="session-list">
        {list.map((s) => {
          const current = s.id === sid;
          return (
            <div className="session-row" key={s.id}>
              <span className="session-icon">{current ? "💻" : "📱"}</span>
              <span className="session-info">
                <span className="session-device">
                  {s.ua || "Устройство"}
                  {current && <span className="self-tag">это устройство</span>}
                </span>
                <span className="session-meta">
                  Вход: {formatWhen(s.createdAt)} · Активность: {formatWhen(s.lastActive)}
                </span>
              </span>
              {current ? (
                <button
                  type="button"
                  className="btn-ghost btn-small"
                  disabled={busyId === s.id}
                  onClick={leaveHere}
                >
                  Выйти
                </button>
              ) : (
                <button
                  type="button"
                  className="btn-ghost btn-small"
                  disabled={busyId === s.id}
                  onClick={() => endSession(s.id)}
                >
                  {busyId === s.id ? "…" : "Завершить"}
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
