const ITEMS = [
  { id: "calls", label: "Звонки", icon: "📞" },
  { id: "chats", label: "Чаты", icon: "💬" },
  { id: "settings", label: "Настройки", icon: "⚙️" },
];

export default function BottomNav({ tab, onChange }) {
  return (
    <nav className="bottom-nav" aria-label="Главное меню">
      {ITEMS.map((it) => (
        <button
          key={it.id}
          type="button"
          className={"nav-item" + (tab === it.id ? " nav-item-active" : "")}
          onClick={() => onChange(it.id)}
          aria-current={tab === it.id ? "page" : undefined}
        >
          <span className="nav-icon" aria-hidden="true">
            {it.icon}
          </span>
          <span className="nav-label">{it.label}</span>
        </button>
      ))}
    </nav>
  );
}
