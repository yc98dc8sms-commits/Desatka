import { useEffect, useState } from "react";
import { ref, onValue, push, update } from "firebase/database";
import { db } from "../firebase";
import { MELODIES, findMelody, formatWhen } from "../lib/constants";

/** Вкладка «Звонки»: журнал, мелодия, проверка связи. Сюда приходят коды с звонков. */
export default function CallsTab({ uid, settings }) {
  const [calls, setCalls] = useState({});
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");

  useEffect(() => {
    const unsub = onValue(
      ref(db, `calls/${uid}`),
      (s) => setCalls(s.val() || {}),
      () => {}
    );
    return unsub;
  }, [uid]);

  const melody = findMelody(settings?.melody);
  const list = Object.entries(calls)
    .map(([id, c]) => ({ id, ...(c || {}) }))
    .sort((a, b) => (b.at || 0) - (a.at || 0));

  async function setMelody(id) {
    setError("");
    try {
      await update(ref(db, `settings/${uid}`), { melody: id });
    } catch (err) {
      setError("Не удалось сохранить мелодию: " + (err.message || "ошибка"));
    }
  }

  async function testConnection() {
    setError("");
    setOk("");
    try {
      await push(ref(db, `calls/${uid}`), {
        kind: "test",
        title: "Проверка связи",
        text: "Связь в порядке. Входящие звонки работают.",
        at: Date.now(),
      });
      setOk("Проверка связи прошла: соединение работает.");
    } catch (err) {
      setError("Проверка не удалась: " + (err.message || "ошибка"));
    }
  }

  return (
    <section className="screen calls-screen">
      <header className="screen-head">
        <h2>Звонки</h2>
        <p className="screen-sub">Журнал, мелодия и проверка связи</p>
      </header>

      <div className="card">
        <div className="card-title">Мелодия звонка</div>
        <div className="melody-grid">
          {MELODIES.map((m) => (
            <button
              key={m.id}
              type="button"
              className={"melody-btn" + (melody.id === m.id ? " melody-btn-active" : "")}
              onClick={() => setMelody(m.id)}
            >
              <span>{m.emoji}</span> {m.name}
            </button>
          ))}
        </div>
        <button type="button" className="btn-primary btn-small" onClick={testConnection}>
          🔄 Проверить связь
        </button>
        {error && (
          <div className="auth-error" role="alert">
            {error}
          </div>
        )}
        {ok && <div className="ok-msg">{ok}</div>}
      </div>

      <div className="section-label">Журнал звонков</div>
      {list.length === 0 && (
        <div className="panel-empty">
          Звонков пока нет. Коды подтверждения приходят сюда, ко входящему звонку.
        </div>
      )}
      <div className="call-list">
        {list.map((c) => (
          <div className={"call-row" + (c.code ? " call-row-code" : "")} key={c.id}>
            <span className="call-ico">{c.kind === "verify" ? "📞" : c.kind === "test" ? "✅" : "📲"}</span>
            <span className="call-info">
              <span className="call-title">{c.title || "Звонок"}</span>
              <span className="call-sub">
                {c.phone ? `${c.phone} · ` : ""}
                {formatWhen(c.at)}
                {c.text && !c.code ? ` · ${c.text}` : ""}
              </span>
            </span>
            {c.code && (
              <span className="call-code" title="Код подтверждения из звонка">
                {c.code}
              </span>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
