import { useMemo, useState } from "react";
import { ref, set, update } from "firebase/database";
import { db } from "../firebase";
import AvatarContent from "./AvatarContent";
import { desBalance, isBanned, isPremium } from "../lib/constants";

export default function AdminPanel({ uid, adminUid, users, profile, onClose }) {
  const [search, setSearch] = useState("");
  const [desInput, setDesInput] = useState({});
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState("");
  const [okMsg, setOkMsg] = useState("");

  const isAdmin = adminUid === uid;
  const adminUser = adminUid ? users[adminUid] : null;

  const list = useMemo(() => {
    const q = search.trim().toLowerCase();
    return Object.values(users || {})
      .filter((u) => u && u.uid)
      .filter(
        (u) =>
          !q ||
          (u.name || "").toLowerCase().includes(q) ||
          (u.emailLower || u.email || "").toLowerCase().includes(q)
      )
      .sort(
        (a, b) =>
          Number(isBanned(b)) - Number(isBanned(a)) ||
          Number(isPremium(b)) - Number(isPremium(a)) ||
          (a.name || "").localeCompare(b.name || "")
      );
  }, [users, search]);

  async function claimAdmin() {
    setError("");
    setBusyId("claim");
    try {
      await set(ref(db, "config/admin"), uid);
      setOkMsg("Ты стал администратором. Теперь можешь выдавать премиум, банить и пополнять Des.");
    } catch (err) {
      setError("Не удалось стать администратором: " + err.message);
    } finally {
      setBusyId(null);
    }
  }

  async function togglePremium(user) {
    setError("");
    setOkMsg("");
    const next = !isPremium(user);
    setBusyId(user.uid);
    try {
      await update(ref(db, `users/${user.uid}`), { premium: next });
      setOkMsg(next ? `Премиум выдан: ${user.name}.` : `Премиум снят: ${user.name}.`);
    } catch (err) {
      setError("Не удалось изменить премиум: " + err.message);
    } finally {
      setBusyId(null);
    }
  }

  async function toggleBan(user) {
    setError("");
    setOkMsg("");
    if (user.uid === uid) {
      setError("Нельзя забанить самого себя.");
      return;
    }
    const next = !isBanned(user);
    setBusyId(user.uid);
    try {
      await update(ref(db, `users/${user.uid}`), { banned: next });
      setOkMsg(next ? `Аккаунт забанен: ${user.name}.` : `Аккаунт разбанен: ${user.name}.`);
    } catch (err) {
      setError("Не удалось изменить бан: " + err.message);
    } finally {
      setBusyId(null);
    }
  }

  async function setDes(user) {
    setError("");
    setOkMsg("");
    const raw = desInput[user.uid];
    if (raw === undefined || String(raw).trim() === "") {
      setError("Введи новый баланс для " + (user.name || "пользователя") + ".");
      return;
    }
    const next = Math.floor(Number(raw));
    if (!Number.isFinite(next) || next < 0) {
      setError("Баланс должен быть числом от 0 и больше.");
      return;
    }
    setBusyId(user.uid);
    try {
      await update(ref(db, `users/${user.uid}`), { des: next });
      setDesInput((prev) => ({ ...prev, [user.uid]: "" }));
      setOkMsg(`Новый баланс ${user.name}: ${next} Des.`);
    } catch (err) {
      setError("Не удалось изменить Des: " + err.message);
    } finally {
      setBusyId(null);
    }
  }

  async function giveDes(user, delta) {
    setError("");
    setOkMsg("");
    const next = Math.max(0, desBalance(user) + delta);
    setBusyId(user.uid);
    try {
      await update(ref(db, `users/${user.uid}`), { des: next });
      setOkMsg(`Баланс ${user.name}: ${next} Des.`);
    } catch (err) {
      setError("Не удалось изменить Des: " + err.message);
    } finally {
      setBusyId(null);
    }
  }

  const allUsers = Object.values(users || {});
  const premiumCount = allUsers.filter((u) => isPremium(u)).length;
  const bannedCount = allUsers.filter((u) => isBanned(u)).length;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal modal-wide" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="modal-head">
          <h3>👑 Админ-панель</h3>
          <button className="btn-icon" onClick={onClose} aria-label="Закрыть">
            ✕
          </button>
        </div>

        <div className="modal-body">
          {!adminUid && (
            <div className="admin-bootstrap">
              <p>
                В проекте ещё нет администратора. Первый, кто нажмёт кнопку, станет им и сможет
                выдавать премиум, банить и пополнять Des.
              </p>
              <button
                type="button"
                className="btn-primary"
                disabled={busyId === "claim"}
                onClick={claimAdmin}
              >
                {busyId === "claim" ? "Секунду…" : "Стать администратором"}
              </button>
            </div>
          )}

          {adminUid && !isAdmin && (
            <div className="lock-note">
              🔒 Панель доступна только администратору
              {adminUser ? ` (${adminUser.name})` : ""}. Премиум, бан и Des меняет один аккаунт —
              администратор.
            </div>
          )}

          {isAdmin && (
            <>
              <div className="admin-summary">
                Ты администратор. Премиум-аккаунтов: <b>{premiumCount}</b>. Забанено:{" "}
                <b>{bannedCount}</b>.
                <br />
                Премиум даёт золотое оформление имени и аватара и открывает создание каналов. Бан
                блокирует вход в мессенджер. Des — валюта для подарков.
              </div>

              <input
                className="search"
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Поиск пользователя"
              />

              <div className="user-pick-list">
                {list.map((u) => {
                  const premium = isPremium(u);
                  const banned = isBanned(u);
                  const self = u.uid === uid;
                  const busy = busyId === u.uid;
                  return (
                    <div className={"user-pick admin-row" + (banned ? " admin-row-banned" : "")} key={u.uid}>
                      <span className={"avatar avatar-md" + (premium ? " avatar-premium" : "")}>
                        <AvatarContent value={u.avatar} />
                      </span>
                      <span className="user-pick-info">
                        <span className={"user-pick-name" + (premium ? " name-premium" : "")}>
                          {u.name}
                          {self && <span className="self-tag">это ты</span>}
                          {premium && <span className="badge-premium">👑 PRO</span>}
                          {banned && <span className="badge-banned">🚫 БАН</span>}
                        </span>
                        <span className="user-pick-email">
                          {u.email || "—"} · 💎 {desBalance(u)} Des
                        </span>
                      </span>
                      <div className="admin-row-actions">
                        <button
                          type="button"
                          className={premium ? "btn-ghost btn-small" : "btn-primary btn-small"}
                          disabled={busy}
                          onClick={() => togglePremium(u)}
                        >
                          {premium ? "Снять премиум" : "Выдать премиум"}
                        </button>
                        <button
                          type="button"
                          className={banned ? "btn-primary btn-small" : "btn-danger btn-small"}
                          disabled={busy || self}
                          onClick={() => toggleBan(u)}
                          title={self ? "Нельзя забанить себя" : undefined}
                        >
                          {banned ? "Разбанить" : "Забанить"}
                        </button>
                        <button
                          type="button"
                          className="btn-ghost btn-small"
                          disabled={busy}
                          onClick={() => giveDes(u, -100)}
                          title="Снять 100 Des"
                        >
                          −100 Des
                        </button>
                        <button
                          type="button"
                          className="btn-ghost btn-small"
                          disabled={busy}
                          onClick={() => giveDes(u, 100)}
                          title="Начислить 100 Des"
                        >
                          +100 Des
                        </button>
                        <span className="admin-des-set" style={{ display: "inline-flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                          <input
                            style={{ width: 120, padding: "8px 10px", borderRadius: 10, border: "1px solid var(--mono-line, rgba(255,255,255,0.2))", background: "transparent", color: "inherit", fontSize: 14 }}
                            type="number"
                            min="0"
                            step="1"
                            inputMode="numeric"
                            value={desInput[u.uid] ?? ""}
                            onChange={(e) =>
                              setDesInput((prev) => ({ ...prev, [u.uid]: e.target.value }))
                            }
                            placeholder={`Баланс: ${desBalance(u)}`}
                            aria-label={`Новый баланс для ${u.name || "пользователя"}`}
                            disabled={busy}
                          />
                          <button
                            type="button"
                            className="btn-primary btn-small"
                            disabled={busy}
                            onClick={() => setDes(u)}
                          >
                            Установить
                          </button>
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {error && (
            <div className="auth-error" role="alert">
              {error}
            </div>
          )}
          {okMsg && <div className="ok-msg">{okMsg}</div>}
        </div>

        <div className="modal-foot">
          <button type="button" className="btn-ghost" onClick={onClose}>
            Закрыть
          </button>
        </div>
      </div>
    </div>
  );
}
