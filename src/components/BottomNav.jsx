const ITEMS = [
  { id: "calls", label: "Звонки" },
  { id: "chats", label: "Чаты" },
  { id: "settings", label: "Настройки" },
];

function IconPhone() {
  return (
    <svg className="nav-svg" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M6.62 10.79a15.05 15.05 0 0 0 6.59 6.59l2.2-2.2a1 1 0 0 1 1.01-.24 11.36 11.36 0 0 0 3.56.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1 11.36 11.36 0 0 0 .57 3.56 1 1 0 0 1-.25 1.01l-2.2 2.22z" />
    </svg>
  );
}

function IconChats() {
  return (
    <svg className="nav-svg" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M21 6h-2v9H6v2c0 .55.45 1 1 1h11l4 4V7c0-.55-.45-1-1-1zm-4 6V3c0-.55-.45-1-1-1H3c-.55 0-1 .45-1 1v14l4-4h10c.55 0 1-.45 1-1z" />
    </svg>
  );
}

function IconGear() {
  return (
    <svg className="nav-svg" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58a.49.49 0 0 0 .12-.61l-1.92-3.32a.49.49 0 0 0-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54a.48.48 0 0 0-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96a.49.49 0 0 0-.59.22L2.74 8.87a.48.48 0 0 0 .12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58a.49.49 0 0 0-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6A3.6 3.6 0 1 1 15.6 12 3.6 3.6 0 0 1 12 15.6z" />
    </svg>
  );
}

export default function BottomNav({ tab, onChange, profile, badges = {} }) {
  return (
    <nav className="bottom-nav" aria-label="Главное меню">
      {ITEMS.map((it) => {
        const count = Number(badges[it.id]) || 0;
        return (
          <button
            key={it.id}
            type="button"
            className={"nav-item" + (tab === it.id ? " nav-item-active" : "")}
            onClick={() => onChange(it.id)}
            aria-current={tab === it.id ? "page" : undefined}
          >
            <span className="nav-icon-wrap">
              {it.id === "calls" ? (
                <IconPhone />
              ) : it.id === "chats" ? (
                <IconChats />
              ) : profile?.avatar ? (
                <span className="nav-avatar" aria-hidden="true">
                  {profile.avatar}
                </span>
              ) : (
                <IconGear />
              )}
              {count > 0 && (
                <span className="nav-badge" aria-label={`Новых: ${count}`}>
                  {count > 99 ? "99+" : count}
                </span>
              )}
            </span>
            <span className="nav-label">{it.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
