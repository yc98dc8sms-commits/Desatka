import { useState } from "react";
import { verifyCloudPassword, verifyTotp } from "../lib/security";

export function BannedScreen({ profile, onLogout }) {
  return (
    <div className="gate">
      <div className="gate-card">
        <div className="gate-logo">🚫</div>
        <h1 className="gate-title">Аккаунт забанен</h1>
        <p className="gate-sub">
          {profile?.name ? `${profile.name}, твой` : "Твой"} аккаунт заблокирован администратором за
          нарушение правил Desatka. Ты не можешь отправлять сообщения, создавать чаты и менять
          настройки.
        </p>
        <p className="gate-note">
          Чтобы попросить разбан, напиши администратору. После разбана войди снова.
        </p>
        <button type="button" className="btn-primary gate-btn" onClick={onLogout}>
          Выйти из аккаунта
        </button>
      </div>
    </div>
  );
}

export default function SecurityGate({ profile, security, onUnlocked, onLogout }) {
  const needCloud = !!security?.cloudHash;
  const needTotp = security?.totpEnabled === true;
  const [cloudPass, setCloudPass] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    if (busy) return;
    setError("");
    setBusy(true);
    try {
      if (needCloud) {
        const ok = await verifyCloudPassword(cloudPass, {
          hash: security.cloudHash,
          salt: security.cloudSalt,
        });
        if (!ok) {
          setError("Неверный облачный пароль.");
          setBusy(false);
          return;
        }
      }
      if (needTotp) {
        const ok = await verifyTotp(security.totpSecret, code);
        if (!ok) {
          setError("Неверный код 2FA. Проверь код в приложении-аутентификаторе.");
          setBusy(false);
          return;
        }
      }
      onUnlocked();
    } catch (err) {
      setError("Не удалось проверить данные: " + (err.message || "ошибка"));
      setBusy(false);
    }
  }

  return (
    <div className="gate">
      <div className="gate-card">
        <div className="gate-logo">🛡</div>
        <h1 className="gate-title">Подтверди вход</h1>
        <p className="gate-sub">
          {profile?.email || profile?.name}. Аккаунт защищён. Введи данные, чтобы открыть Desatka.
        </p>

        <form onSubmit={handleSubmit} noValidate>
          {needCloud && (
            <label className="field">
              <span>Облачный пароль</span>
              <input
                type="password"
                value={cloudPass}
                onChange={(e) => setCloudPass(e.target.value)}
                placeholder="Облачный пароль"
                autoComplete="current-password"
                autoFocus
              />
            </label>
          )}

          {needTotp && (
            <label className="field">
              <span>Код двухфакторной аутентификации</span>
              <input
                type="text"
                inputMode="numeric"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                placeholder="6 цифр"
                autoComplete="one-time-code"
                autoFocus={!needCloud}
              />
            </label>
          )}

          {error && (
            <div className="auth-error" role="alert">
              {error}
            </div>
          )}

          <button className="btn-primary gate-btn" type="submit" disabled={busy}>
            {busy ? "Проверяем…" : "Открыть Desatka"}
          </button>
        </form>

        <button type="button" className="btn-ghost gate-btn" onClick={onLogout}>
          Выйти из аккаунта
        </button>
      </div>
    </div>
  );
}
