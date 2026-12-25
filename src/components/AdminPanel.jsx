import { useMemo, useState } from "react";
import { ref, set, update } from "firebase/database";
import { db } from "../firebase";
import { isPremium } from "../lib/constants";

export default function AdminPanel({ uid, adminUid, users, profile, onClose }) {
  const [search, setSearch] = useState("");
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
      .sort((a, b) => Number(isPremium(b)) - Number(isPremium(a)) || (a.name || "").localeCompare(b.name || ""));
  }, [users, search]);

  async function claimAdmin() {
    setError("");
    setBusyId("claim");
    try {
      await set(ref(db, "config/admin"), uid);
      setOkMsg("Ты стал администратором. Теперь можешь выдавать премиум.");
    } catch (err) {
      setError("Не удалось стать администратором: " + err.message);
    } finally {
      setBusyId(null);
    }
  }

  async function togglePremium(user) {
    setError("");
    const next = !isPremium(user);
    setBusyId(user.uid);
    try {
      await update(ref(db, `users/${user.uid}`), { premium: next });
      setOkMsg(
        next
          ? `Премиум выдан: ${user.name}.`
          : `Премиум снят: ${user.name}.`
      );
    } catch (err) {
      setError("Не удалось изменить премиум: " + err.message);
    } finally {
      setBusyId(null);
    }
  }

  const premiumCount = Object.values(users || {}).filter((u) => isPremium(u)).length;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="modal-head">
          <h3>👑 Премиум и администратор</h3>
          <button className="btn-icon" onClick={onClose} aria-label="Закрыть">
            ✕
          </button>
        </div>

        <div className="modal-body">
          {!adminUid && (
            <div className="admin-bootstrap">
              <p>
                В проекте ещё нет администратора. Первый, кто нажмёт кнопку, станет им и сможет
                выдавать премиум с одного аккаунта.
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
              {adminUser ? ` (${adminUser.name})` : ""}. Премиум выдаёт один аккаунт — администратор.
            </div>
          )}

          {isAdmin && (
            <>
              <div className="admin-summary">
                Ты администратор. Премиум-аккаунтов сейчас: <b>{premiumCount}</b>.
                <br />
                Премиум даёт золотое оформление имени и аватара и открывает создание каналов.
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
                  const self = u.uid === uid;
                  return (
                    <div className="user-pick admin-row" key={u.uid}>
                      <span className={"avatar avatar-md" + (premium ? " avatar-premium" : "")}>
                        {u.avatar || "🙂"}
                      </span>
                      <span className="user-pick-info">
                        <span className={"user-pick-name" + (premium ? " name-premium" : "")}>
                          {u.name}
                          {self && <span className="self-tag">это ты</span>}
                          {premium && <span className="badge-premium">👑 PRO</span>}
                        </span>
                        <span className="user-pick-email">{u.email || "—"}</span>
                      </span>
                      <button
                        type="button"
                        className={premium ? "btn-ghost btn-small" : "btn-primary btn-small"}
                        disabled={busyId === u.uid}
                        onClick={() => togglePremium(u)}
                      >
                        {busyId === u.uid ? "…" : premium ? "Снять премиум" : "Выдать премиум"}
                      </button>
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
