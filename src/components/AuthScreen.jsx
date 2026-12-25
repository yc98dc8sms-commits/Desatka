import { useState } from "react";
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  updateProfile,
} from "firebase/auth";
import { auth } from "../firebase";
import RulesModal from "./RulesModal";

const ERROR_MESSAGES = {
  "auth/email-already-in-use": "Этот email уже зарегистрирован. Войди в аккаунт.",
  "auth/invalid-email": "Некорректный email.",
  "auth/weak-password": "Слишком простой пароль. Нужно минимум 6 символов.",
  "auth/user-not-found": "Аккаунт с таким email не найден.",
  "auth/wrong-password": "Неверный пароль.",
  "auth/invalid-credential": "Неверный email или пароль.",
  "auth/missing-password": "Введи пароль.",
  "auth/too-many-requests": "Слишком много попыток. Попробуй позже.",
  "auth/operation-not-allowed":
    "Вход по email и паролю выключен. Включи Email/Password в Firebase Console → Authentication → Sign-in method.",
  "auth/network-request-failed": "Нет связи с сервером. Проверь интернет.",
};

export default function AuthScreen() {
  const [mode, setMode] = useState("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [agree, setAgree] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const isRegister = mode === "register";

  async function handleSubmit(e) {
    e.preventDefault();
    if (busy) return;
    setError("");
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes("@")) {
      setError("Введи корректный email.");
      return;
    }
    if (password.length < 6) {
      setError("Пароль должен быть минимум 6 символов.");
      return;
    }
    if (isRegister && name.trim().length < 2) {
      setError("Введи имя (минимум 2 символа).");
      return;
    }
    if (isRegister && !agree) {
      setError("Поставь галочку согласия с правилами использования Desatka.");
      return;
    }
    setBusy(true);
    try {
      if (isRegister) {
        const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
        await updateProfile(cred.user, { displayName: name.trim() });
      } else {
        await signInWithEmailAndPassword(auth, cleanEmail, password);
      }
    } catch (err) {
      setError(ERROR_MESSAGES[err.code] || "Ошибка входа: " + (err.code || err.message));
      setBusy(false);
    }
  }

  return (
    <div className="auth">
      <div className="auth-bg" aria-hidden="true">
        <span className="blob blob-1" />
        <span className="blob blob-2" />
        <span className="blob blob-3" />
        <span className="splash-grid" />
      </div>

      <div className="auth-hero">
        <div className="auth-brand">
          <span className="brand-logo">
            <svg viewBox="0 0 64 64" width="34" height="34" aria-hidden="true">
              <path
                d="M32 8C18.7 8 8 17.6 8 29.4c0 6.4 3.3 12.1 8.6 15.9L14 54l10.6-5.1c2.4.6 4.8.9 7.4.9 13.3 0 24-9.6 24-21.4S45.3 8 32 8z"
                fill="rgba(255,255,255,0.14)"
                stroke="rgba(255,255,255,0.75)"
                strokeWidth="2.4"
              />
              <path d="M35 16l-11 17h8l-3 15 12-19h-8l2-13z" fill="#ffd166" />
            </svg>
          </span>
          <span className="brand-name">Desatka</span>
        </div>
        <h1 className="auth-title">
          Desatka —
          <br />
          мессенджер, который <span className="grad-text">звучит</span> в твоём ритме
        </h1>
        <ul className="auth-features">
          <li>
            <span className="feat-ico">💬</span> Личные чаты, группы и каналы в реальном времени
          </li>
          <li>
            <span className="feat-ico">🎁</span> Подарки за внутреннюю валюту Des
          </li>
          <li>
            <span className="feat-ico">🎨</span> Темы, фото на фон и конструктор стикеров
          </li>
          <li>
            <span className="feat-ico">🛡</span> 2FA, облачный пароль и список активных сессий
          </li>
        </ul>
      </div>

      <div className="auth-card">
        <div className="auth-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={!isRegister}
            className={"tab" + (!isRegister ? " tab-active" : "")}
            onClick={() => {
              setMode("login");
              setError("");
            }}
          >
            Вход
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={isRegister}
            className={"tab" + (isRegister ? " tab-active" : "")}
            onClick={() => {
              setMode("register");
              setError("");
            }}
          >
            Регистрация
          </button>
        </div>

        <h2 className="auth-card-title">{isRegister ? "Создай аккаунт" : "С возвращением!"}</h2>
        <p className="auth-card-sub">
          {isRegister
            ? "Имя, email и пароль — и ты в сети."
            : "Войди, чтобы продолжить переписку."}
        </p>

        <form onSubmit={handleSubmit} noValidate>
          {isRegister && (
            <label className="field">
              <span>Имя</span>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Как тебя зовут?"
                autoComplete="nickname"
                maxLength={40}
              />
            </label>
          )}

          <label className="field">
            <span>Email</span>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              autoComplete="email"
            />
          </label>

          <label className="field">
            <span>Пароль</span>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Минимум 6 символов"
              autoComplete={isRegister ? "new-password" : "current-password"}
            />
          </label>

          {isRegister && (
            <label className="agree-row">
              <input
                type="checkbox"
                checked={agree}
                onChange={(e) => {
                  setAgree(e.target.checked);
                  setError("");
                }}
              />
              <span>
                Я принимаю{" "}
                <button type="button" className="link-btn" onClick={() => setShowRules(true)}>
                  правила использования Desatka
                </button>
              </span>
            </label>
          )}

          {error && (
            <div className="auth-error" role="alert">
              {error}
            </div>
          )}

          <button className="btn-primary" type="submit" disabled={busy}>
            {busy ? "Секунду…" : isRegister ? "Зарегистрироваться" : "Войти"}
          </button>
        </form>

        <p className="auth-note">
          Email и пароль хранит Firebase Authentication. Данные аккаунта защищены правилами базы.
        </p>
      </div>

      {showRules && <RulesModal onClose={() => setShowRules(false)} />}
    </div>
  );
}
