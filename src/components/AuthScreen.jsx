import { useState } from "react";
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  updateProfile,
} from "firebase/auth";
import { auth } from "../firebase";
import RulesModal from "./RulesModal";

const ERROR_MESSAGES = {
  "auth/email-already-in-use": "Этот email или номер уже зарегистрирован. Войди в аккаунт.",
  "auth/invalid-email": "Некорректный email или номер телефона.",
  "auth/weak-password": "Слишком простой пароль. Нужно минимум 6 символов.",
  "auth/user-not-found": "Аккаунт не найден.",
  "auth/wrong-password": "Неверный пароль.",
  "auth/invalid-credential": "Неверный логин или пароль.",
  "auth/missing-password": "Введи пароль.",
  "auth/too-many-requests": "Слишком много попыток. Попробуй позже.",
  "auth/operation-not-allowed":
    "Вход по email и паролю выключен. Включи Email/Password в Firebase Console → Authentication → Sign-in method.",
  "auth/network-request-failed": "Нет связи с сервером. Проверь интернет.",
};

const PHONE_DOMAIN = "phone.desatka.app";

function normalizePhone(v) {
  const d = String(v || "").replace(/\D/g, "");
  return d ? "+" + d.slice(0, 15) : "";
}

function phoneEmail(phone) {
  return String(phone).replace(/\D/g, "") + "@" + PHONE_DOMAIN;
}

export default function AuthScreen() {
  const [mode, setMode] = useState("login"); // login | register
  const [method, setMethod] = useState("email"); // email | phone
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [agree, setAgree] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const isRegister = mode === "register";
  const isPhone = method === "phone";

  function switchMode(next) {
    setMode(next);
    setError("");
  }

  function switchMethod(next) {
    setMethod(next);
    setError("");
  }

  async function doEmailSubmit(e) {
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

  async function doPhoneLogin(e) {
    e.preventDefault();
    if (busy) return;
    setError("");
    const clean = normalizePhone(phone);
    if (clean.length < 8) {
      setError("Введи номер телефона.");
      return;
    }
    if (password.length < 6) {
      setError("Введи пароль.");
      return;
    }
    setBusy(true);
    try {
      await signInWithEmailAndPassword(auth, phoneEmail(clean), password);
    } catch (err) {
      setError(ERROR_MESSAGES[err.code] || "Ошибка входа: " + (err.code || err.message));
      setBusy(false);
    }
  }

  async function doPhoneRegister(e) {
    e.preventDefault();
    if (busy) return;
    setError("");
    const clean = normalizePhone(phone);
    if (clean.length < 8) {
      setError("Введи номер телефона, например +7 999 123-45-67.");
      return;
    }
    if (password.length < 6) {
      setError("Пароль должен быть минимум 6 символов.");
      return;
    }
    if (name.trim().length < 2) {
      setError("Введи имя (минимум 2 символа).");
      return;
    }
    if (!agree) {
      setError("Поставь галочку согласия с правилами использования Desatka.");
      return;
    }
    setBusy(true);
    try {
      const cred = await createUserWithEmailAndPassword(auth, phoneEmail(clean), password);
      await updateProfile(cred.user, { displayName: name.trim() });
    } catch (err) {
      setError(ERROR_MESSAGES[err.code] || "Ошибка регистрации: " + (err.code || err.message));
      setBusy(false);
    }
  }

  const submit = isPhone
    ? isRegister
      ? doPhoneRegister
      : doPhoneLogin
    : doEmailSubmit;

  return (
    <div className="auth auth-plain">
      <div className="auth-card auth-card-plain">
        <div className="auth-brand-plain">Desatka</div>
        <p className="auth-sub-plain">Мессенджер</p>

        <div className="auth-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={!isRegister}
            className={"tab" + (!isRegister ? " tab-active" : "")}
            onClick={() => switchMode("login")}
          >
            Вход
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={isRegister}
            className={"tab" + (isRegister ? " tab-active" : "")}
            onClick={() => switchMode("register")}
          >
            Регистрация
          </button>
        </div>

        <div className="auth-methods">
          <button
            type="button"
            className={"method-btn" + (!isPhone ? " method-btn-active" : "")}
            onClick={() => switchMethod("email")}
          >
            Email
          </button>
          <button
            type="button"
            className={"method-btn" + (isPhone ? " method-btn-active" : "")}
            onClick={() => switchMethod("phone")}
          >
            Телефон
          </button>
        </div>

        <form onSubmit={submit} noValidate>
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

          {isPhone ? (
            <label className="field">
              <span>Номер телефона</span>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+7 999 123-45-67"
                autoComplete="tel"
              />
            </label>
          ) : (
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
          )}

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
            {busy
              ? "Секунду…"
              : isRegister
                ? "Зарегистрироваться"
                : "Войти"}
          </button>
        </form>
      </div>

      {showRules && <RulesModal onClose={() => setShowRules(false)} />}
    </div>
  );
}
