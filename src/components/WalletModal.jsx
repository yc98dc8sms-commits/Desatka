import { useEffect, useMemo, useState } from "react";
import { ref, onValue, push, update, set } from "firebase/database";
import qrcode from "qrcode-generator";
import { db } from "../firebase";
import { desBalance, formatWhen } from "../lib/constants";

function makeQr(text) {
  try {
    const qr = qrcode(0, "M");
    qr.addData(text);
    qr.make();
    return qr.createSvgTag({ cellSize: 5, margin: 2 });
  } catch {
    return "";
  }
}

const BONUS = 100;
const DAY_MS = 86400000;

/** Кошелёк Des: ежедневный бонус, переводы и история операций. */
export default function WalletModal({ profile, users, initialTo, onClose }) {
  const uid = profile.uid;
  const balance = desBalance(profile);
  const [history, setHistory] = useState({});
  const [q, setQ] = useState("");
  const [to, setTo] = useState(initialTo || "");
  const [showQr, setShowQr] = useState(false);
  const [amount, setAmount] = useState("");
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const unsub = onValue(
      ref(db, `history/${uid}`),
      (s) => setHistory(s.val() || {}),
      () => {}
    );
    return unsub;
  }, [uid]);

  const list = useMemo(
    () =>
      Object.entries(history || {})
        .map(([id, h]) => ({ id, ...(h || {}) }))
        .sort((a, b) => (b.at || 0) - (a.at || 0))
        .slice(0, 60),
    [history]
  );

  const lastBonus = Number(profile.lastBonus) || 0;
  const nextAt = lastBonus ? lastBonus + DAY_MS : 0;
  const canBonus = Date.now() >= nextAt;

  const found = useMemo(() => {
    const s = q.trim().toLowerCase();
    return Object.entries(users || {})
      .filter(([id]) => id !== uid)
      .filter(([id, u]) => {
        if (!u) return false;
        if (!s) return true;
        return (
          id === s ||
          (u.name || "").toLowerCase().includes(s) ||
          (u.emailLower || u.email || "").toLowerCase().includes(s)
        );
      })
      .slice(0, 6);
  }, [users, q, uid]);

  async function claimBonus() {
    setError("");
    setOk("");
    if (!canBonus) {
      setError("Бонус уже получен. Приходи через 24 часа.");
      return;
    }
    setBusy(true);
    try {
      const now = Date.now();
      const key = push(ref(db, `history/${uid}`)).key;
      await update(ref(db), {
        [`users/${uid}/des`]: balance + BONUS,
        [`users/${uid}/lastBonus`]: now,
        [`history/${uid}/${key}`]: {
          type: "bonus",
          dir: "in",
          amount: BONUS,
          title: "Ежедневный бонус",
          at: now,
        },
      });
      setOk(`Бонус +${BONUS} Des получен.`);
    } catch (err) {
      setError("Не удалось получить бонус: " + (err.message || "проверь правила базы"));
    } finally {
      setBusy(false);
    }
  }

  async function sendDes(e) {
    e?.preventDefault();
    setError("");
    setOk("");
    const target = users?.[to];
    const sum = Math.floor(Number(amount) || 0);
    if (!target) {
      setError("Выбери получателя.");
      return;
    }
    if (to === uid) {
      setError("Нельзя перевести самому себе.");
      return;
    }
    if (sum < 1) {
      setError("Введи сумму больше нуля.");
      return;
    }
    if (sum > balance) {
      setError(`Не хватает Des. У тебя ${balance}.`);
      return;
    }
    setBusy(true);
    try {
      const now = Date.now();
      const toBalance = desBalance(target);
      const k1 = push(ref(db, `history/${uid}`)).key;
      const k2 = push(ref(db, `history/${to}`)).key;
      await set(ref(db, `transfers/${uid}/${to}`), {
        from: uid,
        to,
        amount: sum,
        at: now,
      });
      await update(ref(db), {
        [`users/${uid}/des`]: balance - sum,
        [`users/${to}/des`]: toBalance + sum,
        [`history/${uid}/${k1}`]: {
          type: "transfer",
          dir: "out",
          amount: sum,
          title: `Перевод: ${target.name || "пользователь"}`,
          at: now,
        },
        [`history/${to}/${k2}`]: {
          type: "transfer",
          dir: "in",
          amount: sum,
          title: `Перевод от ${profile.name || "пользователя"}`,
          at: now,
        },
      });
      setOk(`Переведено ${sum} Des пользователю ${target.name || "получателю"}.`);
      setAmount("");
      setTo("");
      setQ("");
    } catch (err) {
      setError("Не удалось перевести Des: " + (err.message || "проверь правила базы"));
    } finally {
      setBusy(false);
    }
  }

  const waitH = canBonus ? 0 : Math.ceil((nextAt - Date.now()) / 3600000);
  const payLink = `${window.location.origin}${window.location.pathname}?pay=${uid}`;
  const qrSvg = showQr ? makeQr(payLink) : "";

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal extras-modal"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
      >
        <div className="modal-head">
          <h3>Кошелёк Des</h3>
          <button type="button" className="btn-icon" onClick={onClose} aria-label="Закрыть">
            ✕
          </button>
        </div>
        <div className="modal-body">
          <div className="wallet-balance">
            <span className="des-chip">💎 {balance} Des</span>
            <span className="wallet-tag">@{(profile.name || "user").toString()}</span>
          </div>

          {error && (
            <div className="auth-error" role="alert">
              {error}
            </div>
          )}
          {ok && <div className="ok-msg">{ok}</div>}

          <div className="section-label">Ежедневный бонус</div>
          <p className="settings-hint">
            Каждый день можно забрать {BONUS} Des бесплатно. Бонус доступен раз в 24 часа.
          </p>
          <button
            type="button"
            className="btn-primary btn-small"
            disabled={busy || !canBonus}
            onClick={claimBonus}
          >
            {canBonus ? `Получить +${BONUS} Des` : `Доступен через ${waitH} ч.`}
          </button>

          <div className="section-label">Перевод Des</div>
          <form className="extras-form" onSubmit={sendDes}>
            <input
              className="extras-input"
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Найти получателя: имя или uid"
            />
            {q.trim() && (
              <div className="extras-pick">
                {found.length === 0 && <span className="extras-muted">Никого не нашли.</span>}
                {found.map(([id, u]) => (
                  <button
                    key={id}
                    type="button"
                    className={"extras-pick-btn" + (to === id ? " extras-pick-on" : "")}
                    onClick={() => setTo(id)}
                  >
                    {u.avatar || "🙂"} {u.name || "Пользователь"}
                  </button>
                ))}
              </div>
            )}
            {to && (
              <div className="extras-chosen">
                Получатель: <b>{users?.[to]?.name || to}</b>{" "}
                <button type="button" className="link-btn" onClick={() => setTo("")}>
                  сменить
                </button>
              </div>
            )}
            <input
              className="extras-input"
              type="number"
              min="1"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="Сумма, Des"
            />
            <button type="submit" className="btn-primary btn-small" disabled={busy || !to || !amount}>
              Перевести
            </button>
          </form>

          <div className="section-label">Перевод по QR-коду или ссылке</div>
          <p className="settings-hint">
            Покажи свой QR или отправь ссылку. Получатель откроет кошелёк с твоим именем.
          </p>
          <div className="settings-actions">
            <button type="button" className="btn-ghost btn-small" onClick={() => setShowQr((v) => !v)}>
              {showQr ? "Скрыть QR" : "▦ Показать мой QR"}
            </button>
            <button
              type="button"
              className="btn-ghost btn-small"
              onClick={() => navigator.clipboard?.writeText(payLink).then(() => setOk("Ссылка для перевода скопирована."), () => {})}
            >
              Скопировать ссылку
            </button>
          </div>
          {showQr && (
            <div className="qr-box wallet-qr" dangerouslySetInnerHTML={{ __html: qrSvg }} />
          )}

          <div className="section-label">История операций</div>
          {list.length === 0 && <div className="panel-empty">Операций пока нет.</div>}
          <div className="wallet-history">
            {list.map((h) => (
              <div className="wallet-row" key={h.id}>
                <span className="wallet-ico">
                  {h.type === "bonus" ? "🎁" : h.dir === "in" ? "📥" : "📤"}
                </span>
                <span className="wallet-info">
                  <span className="wallet-title">{h.title || "Операция"}</span>
                  <span className="wallet-sub">{formatWhen(h.at)}</span>
                </span>
                <span className={"wallet-amount" + (h.dir === "in" ? " wallet-in" : " wallet-out")}>
                  {h.dir === "in" ? "+" : "−"}
                  {h.amount || 0} Des
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
