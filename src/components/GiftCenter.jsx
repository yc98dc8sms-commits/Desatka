import { useEffect, useState } from "react";
import { ref, onValue, update, runTransaction } from "firebase/database";
import { db } from "../firebase";
import { desBalance, isPremium } from "../lib/constants";
import { UPGRADE_PRICE, giftList, upgradedLook } from "../lib/gifts";
import { GiftCard } from "./ProfileView";

/** Подарки в настройках: полученные подарки, улучшение, подарки у имени, покупка. */
export default function GiftCenter({ me, onShop }) {
  const uid = me.uid;
  const [raw, setRaw] = useState({});
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");
  const [busyKey, setBusyKey] = useState(null);

  useEffect(() => {
    const unsub = onValue(
      ref(db, `gifts/${uid}`),
      (s) => setRaw(s.val() || {}),
      () => {}
    );
    return unsub;
  }, [uid]);

  const list = giftList(raw);
  const balance = desBalance(me);
  const premium = isPremium(me);
  const featuredKeys = Object.keys(me.featured || {});

  async function upgradeGift(g) {
    setError("");
    setOk("");
    if (balance < UPGRADE_PRICE) {
      setError(`Для улучшения нужно ${UPGRADE_PRICE} Des. У тебя ${balance} Des.`);
      return;
    }
    setBusyKey(g.key);
    try {
      const res = await runTransaction(ref(db, "counters/serial"), (cur) =>
        typeof cur === "number" ? cur + 1 : 100001
      );
      const serial =
        typeof res.snapshot.val() === "number" ? res.snapshot.val() : 100001;
      const look = upgradedLook(serial);
      await update(ref(db, `gifts/${uid}/${g.key}`), { upgraded: true, serial, ...look });
      await update(ref(db, `users/${uid}`), { des: Math.max(0, balance - UPGRADE_PRICE) });
      setOk(`Подарок улучшен! Номер №${String(serial).padStart(6, "0")}.`);
    } catch (err) {
      setError("Не удалось улучшить подарок: " + (err.message || "ошибка"));
    } finally {
      setBusyKey(null);
    }
  }

  async function toggleFeature(g) {
    setError("");
    setOk("");
    if (!premium) {
      setError("Подарки рядом с именем доступны только с премиумом.");
      return;
    }
    const active = !!me.featured?.[g.key];
    if (!active && featuredKeys.length >= 3) {
      setError("Рядом с именем можно поставить не больше 3 подарков.");
      return;
    }
    try {
      await update(ref(db, `users/${uid}`), {
        [`featured/${g.key}`]: active ? null : { emoji: g.emoji || "🎁", giftId: g.giftId },
      });
    } catch (err) {
      setError("Не удалось изменить подарки у имени: " + (err.message || "ошибка"));
    }
  }

  return (
    <div className="settings-pane">
      <div className="gift-balance">
        <span>Твой баланс</span>
        <span className="des-chip">💎 {balance} Des</span>
      </div>
      <div className="settings-actions">
        <button type="button" className="btn-primary" onClick={onShop}>
          🎁 Купить подарок
        </button>
      </div>
      <p className="settings-hint">
        Любой обычный подарок можно улучшить за {UPGRADE_PRICE} Des. Улучшенный подарок получает
        уникальный номер, модель (одна из 10), фон (один из 10) и эффект (один из 10). С премиумом
        подарок можно поставить рядом с именем.
      </p>

      {error && (
        <div className="auth-error" role="alert">
          {error}
        </div>
      )}
      {ok && <div className="ok-msg">{ok}</div>}

      {list.length === 0 && (
        <div className="panel-empty">Тебе пока не дарили подарки. Открой «🎁 Купить подарок».</div>
      )}
      <div className="gift-item-grid">
        {list.map((g) => (
          <GiftCard key={g.key} g={g}>
            {!g.upgraded && (
              <button
                type="button"
                className="btn-primary btn-tiny"
                disabled={busyKey === g.key}
                onClick={() => upgradeGift(g)}
              >
                {busyKey === g.key ? "…" : `✨ Улучшить · ${UPGRADE_PRICE} Des`}
              </button>
            )}
            {premium ? (
              <button
                type="button"
                className={"btn-ghost btn-tiny" + (me.featured?.[g.key] ? " btn-on" : "")}
                onClick={() => toggleFeature(g)}
              >
                {me.featured?.[g.key] ? "★ У имени" : "☆ К имени"}
              </button>
            ) : (
              <div className="gift-from">👑 Премиум — подарок к имени</div>
            )}
          </GiftCard>
        ))}
      </div>
    </div>
  );
}
