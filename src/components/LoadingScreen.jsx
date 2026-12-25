import { useMemo } from "react";

export default function LoadingScreen({ caption = "Загрузка мессенджера…" }) {
  const particles = useMemo(
    () =>
      Array.from({ length: 26 }, (_, i) => ({
        id: i,
        left: Math.random() * 100,
        top: Math.random() * 100,
        size: 2 + Math.random() * 5,
        delay: Math.random() * 3,
        duration: 4 + Math.random() * 5,
        hue: ["#7c5cff", "#22d3ee", "#ff5c9a", "#ffd166"][i % 4],
      })),
    []
  );

  return (
    <div className="splash">
      <div className="splash-bg">
        <span className="blob blob-1" />
        <span className="blob blob-2" />
        <span className="blob blob-3" />
        <span className="splash-grid" />
      </div>

      <div className="splash-particles" aria-hidden="true">
        {particles.map((p) => (
          <span
            key={p.id}
            className="particle"
            style={{
              left: `${p.left}%`,
              top: `${p.top}%`,
              width: p.size,
              height: p.size,
              background: p.hue,
              boxShadow: `0 0 ${p.size * 3}px ${p.hue}`,
              animationDelay: `${p.delay}s`,
              animationDuration: `${p.duration}s`,
            }}
          />
        ))}
      </div>

      <div className="splash-center">
        <div className="splash-logo">
          <span className="splash-ring" />
          <span className="splash-ring splash-ring-2" />
          <span className="splash-ring splash-ring-3" />
          <span className="splash-bubble">
            <svg viewBox="0 0 64 64" width="46" height="46" aria-hidden="true">
              <path
                d="M32 8C18.7 8 8 17.6 8 29.4c0 6.4 3.3 12.1 8.6 15.9L14 54l10.6-5.1c2.4.6 4.8.9 7.4.9 13.3 0 24-9.6 24-21.4S45.3 8 32 8z"
                fill="rgba(255,255,255,0.14)"
                stroke="rgba(255,255,255,0.75)"
                strokeWidth="2.4"
              />
              <path d="M35 16l-11 17h8l-3 15 12-19h-8l2-13z" fill="#ffd166" />
            </svg>
          </span>
        </div>

        <h1 className="splash-title">Desatka</h1>
        <p className="splash-subtitle">Сообщения. Подарки. Твой стиль.</p>

        <div className="splash-dots" aria-hidden="true">
          <span />
          <span />
          <span />
        </div>

        <div className="splash-progress">
          <div className="splash-progress-fill" />
        </div>
      </div>

      <div className="splash-footer">{caption}</div>
    </div>
  );
}
