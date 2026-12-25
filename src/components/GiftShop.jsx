import { useMemo, useState } from "react";
import { ref, get, set, update, push } from "firebase/database";
import { db } from "../firebase";
import { GIFTS, desBalance, isPremium } from "../lib/constants";

export default function GiftShop({ profile, users, initialRecipient, onClose, onSent }) {
  const uid = profile.uid;
  const balance = desBalance(profile);
  const [search, setSearch] = useState("");
  const [giftId, setGiftId] = useState(GIFTS[0].id);
  const [recipient, setRecipient] = useState(initialRecipient || "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");

  const gift = GIFTS.find((g) => g.id === giftId) || GIFTS[0];

  const recipients = useMemo(() => {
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

  async function buyGift() {
    if (busy) return;
    setError("");
    setOk("");
    if (!recipient) {
      setError("Выбери, кому подарить подарок.");
      return;
    }
    if (recipient === uid) {
      setError("Нельзя подарить подарок самому себе.");
      return;
    }
    if (balance < gift.price) {
      setError(
        `Не хватает Des: нужно ${gift.price}, у тебя ${balance}. Попроси администратора пополнить баланс.`
      );
      return;
    }
    setBusy(true);
    try {
      const now = Date.now();
      const ids = [uid, recipient].sort();
      const chatId = `dm_${ids[0]}_${ids[1]}`;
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
            [recipient]: { role: "member", joinedAt: now },
          },
        });
      }
      await update(ref(db), {
        [`userChats/${uid}/${chatId}`]: true,
        [`userChats/${recipient}/${chatId}`]: true,
      });
      await push(ref(db, `messages/${chatId}`), {
        senderId: uid,
        senderName: profile.name,
        senderAvatar: profile.avatar,
        type: "gift",
        text: `${profile.name} дарит подарок «${gift.name}»`,
        gift: { id: gift.id, emoji: gift.emoji, name: gift.name, price: gift.price },
        createdAt: now,
      });
      await push(ref(db, `gifts/${recipient}`), {
        giftId: gift.id,
        emoji: gift.emoji,
        name: gift.name,
        price: gift.price,
        from: uid,
        fromName: profile.name,
        at: now,
        upgraded: false,
      });
      const nextBalance = Math.max(0, balance - gift.price);
      await update(ref(db, `users/${uid}`), { des: nextBalance });
      const peer = users[recipient];
      setOk(`Подарок «${gift.name}» ${gift.emoji} отправлен: ${peer?.name || "получатель"}.`);
      setRecipient("");
      if (onSent) setTimeout(() => onSent(chatId), 700);
    } catch (err) {
      setError("Не удалось купить подарок: " + (err.message || "ошибка"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal modal-wide gift-shop"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Магазин подарков"
      >
        <div className="modal-head">
          <h3>🎁 Подарки за Des</h3>
          <button className="btn-icon" onClick={onClose} aria-label="Закрыть">
            ✕
          </button>
        </div>

        <div className="modal-body">
          <div className="gift-balance">
            <span>Твой баланс</span>
            <span className="des-chip">💎 {balance} Des</span>
          </div>

          <div className="gift-grid">
            {GIFTS.map((g) => {
              const active = g.id === giftId;
              const can = balance >= g.price;
              return (
                <button
                  key={g.id}
                  type="button"
                  className={"gift-card" + (active ? " gift-card-active" : "")}
                  onClick={() => {
                    setGiftId(g.id);
                    setError("");
                    setOk("");
                  }}
                >
                  <span className="gift-card-emoji" style={{ background: g.bg }}>
                    {g.emoji}
                  </span>
                  <span className="gift-card-name">{g.name}</span>
                  <span className={"gift-card-price" + (can ? "" : " gift-card-price-low")}>
                    💎 {g.price} Des
                  </span>
                </button>
              );
            })}
          </div>

          <div className="field">
            <span>Кому подарить</span>
            <input
              className="search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Поиск получателя по имени или email"
            />
          </div>

          <div className="user-pick-list user-pick-list-short">
            {recipients.length === 0 && (
              <div className="panel-empty">
                Других пользователей нет. Зарегистрируй второй аккаунт, чтобы дарить подарки.
              </div>
            )}
            {recipients.map((u) => (
              <button
                key={u.uid}
                type="button"
                className={"user-pick" + (recipient === u.uid ? " user-pick-active" : "")}
                onClick={() => {
                  setRecipient(u.uid);
                  setError("");
                  setOk("");
                }}
              >
                <span className={"avatar avatar-md" + (isPremium(u) ? " avatar-premium" : "")}>
                  {u.avatar || "🙂"}
                </span>
                <span className="user-pick-info">
                  <span className="user-pick-name">
                    {u.name}
                    {isPremium(u) && <span className="badge-premium">👑 PRO</span>}
                  </span>
                  <span className="user-pick-email">{u.email || "—"}</span>
                </span>
                <span className="check">{recipient === u.uid ? "✓" : ""}</span>
              </button>
            ))}
          </div>

          {error && (
            <div className="auth-error" role="alert">
              {error}
            </div>
          )}
          {ok && <div className="ok-msg">{ok}</div>}
        </div>

        <div className="modal-foot">
          <button
            type="button"
            className="btn-primary"
            disabled={busy || !recipient || balance < gift.price}
            onClick={buyGift}
          >
            {busy ? "Покупаем…" : `Купить «${gift.name}» за ${gift.price} Des`}
          </button>
          <button type="button" className="btn-ghost" onClick={onClose}>
            Закрыть
          </button>
        </div>
      </div>
    </div>
  );
}
