export const AVATARS = ["🦊", "🐼", "🐯", "🦉", "🐙", "🦄", "🐨", "🐸", "🦁", "🐺", "🦋", "🐳"];

export const GRADIENTS = [
  "linear-gradient(135deg,#7c5cff,#22d3ee)",
  "linear-gradient(135deg,#ff5c9a,#ffb35c)",
  "linear-gradient(135deg,#22c55e,#a3e635)",
  "linear-gradient(135deg,#f43f5e,#7c3aed)",
  "linear-gradient(135deg,#0ea5e9,#6366f1)",
  "linear-gradient(135deg,#f59e0b,#ef4444)",
];

export const EMOJIS = [
  "😀", "😁", "😂", "🤣", "😊", "😍", "🥰", "😘", "😎", "🤩", "🥳", "😏",
  "🤔", "🤨", "😴", "🥱", "😢", "😭", "😡", "🤯", "😱", "🤗", "🤫", "🙃",
  "😇", "🤠", "🥸", "😈", "👻", "💀", "🤖", "👽", "🎃", "🔥", "💯", "❤️",
  "💜", "💙", "💚", "💛", "🧡", "🖤", "🤍", "💔", "💖", "✨", "⭐", "🌟",
  "💫", "⚡", "🎉", "🎁", "🏆", "👑", "💎", "🚀", "🌈", "🍕", "🍔", "🍩",
  "🍪", "☕", "🎮", "🎧", "📱", "💻", "📷", "🎬", "⚽", "🏀", "🎯", "🦄",
];

/** Подарки, которые можно купить за Des. */
export const GIFTS = [
  { id: "rose", emoji: "🌹", name: "Роза", price: 50, bg: "linear-gradient(135deg,#f43f5e,#fb7185)" },
  { id: "heart", emoji: "💖", name: "Сердце", price: 100, bg: "linear-gradient(135deg,#ec4899,#f472b6)" },
  { id: "teddy", emoji: "🧸", name: "Мишка", price: 250, bg: "linear-gradient(135deg,#b45309,#f59e0b)" },
  { id: "cake", emoji: "🎂", name: "Торт", price: 400, bg: "linear-gradient(135deg,#f59e0b,#fde68a)" },
  { id: "bouquet", emoji: "💐", name: "Букет", price: 600, bg: "linear-gradient(135deg,#22c55e,#86efac)" },
  { id: "ring", emoji: "💍", name: "Кольцо", price: 1200, bg: "linear-gradient(135deg,#67e8f9,#e0f2fe)" },
  { id: "crown", emoji: "👑", name: "Корона", price: 2500, bg: "linear-gradient(135deg,#f59e0b,#fde047)" },
  { id: "sportscar", emoji: "🏎️", name: "Болид", price: 4000, bg: "linear-gradient(135deg,#ef4444,#fb923c)" },
  { id: "diamond", emoji: "💎", name: "Алмаз", price: 7000, bg: "linear-gradient(135deg,#38bdf8,#a5b4fc)" },
  { id: "rocket", emoji: "🚀", name: "Ракета", price: 10000, bg: "linear-gradient(135deg,#6366f1,#22d3ee)" },
  { id: "castle", emoji: "🏰", name: "Замок", price: 15000, bg: "linear-gradient(135deg,#8b5cf6,#f0abfc)" },
  { id: "galaxy", emoji: "🌌", name: "Галактика", price: 25000, bg: "linear-gradient(135deg,#1e1b4b,#7c3aed)" },
];

export const START_DES = 500;

/** Рамки аватара. Класс frame-* описан в screens.css. */
export const AVATAR_FRAMES = [
  { id: "none", name: "Без рамки" },
  { id: "gold", name: "Золото" },
  { id: "neon", name: "Неон" },
  { id: "fire", name: "Пламя" },
  { id: "ice", name: "Лёд" },
  { id: "rainbow", name: "Радуга" },
  { id: "emerald", name: "Изумруд" },
  { id: "royal", name: "Роял" },
  { id: "galaxy", name: "Галактика" },
];

export function frameClass(frame) {
  const f = AVATAR_FRAMES.find((x) => x.id === frame);
  return f && f.id !== "none" ? `frame frame-${f.id}` : "";
}

/** Мелодии звонка. */
export const MELODIES = [
  { id: "pulse", name: "Импульс", emoji: "⚡" },
  { id: "calm", name: "Спокойствие", emoji: "🌊" },
  { id: "classic", name: "Классика", emoji: "🎻" },
  { id: "retro", name: "Ретро", emoji: "📻" },
  { id: "silent", name: "Без звука", emoji: "🔇" },
];

export function findMelody(id) {
  return MELODIES.find((m) => m.id === id) || MELODIES[0];
}

/** Темы оформления. mode: dark (белое на чёрном) или light (чёрное на белом). */
export const THEMES = [
  { id: "dark", name: "Белый на чёрном", mode: "dark", accent: "#3b82f6", accent2: "#22d3ee", bg: "#000000", bg2: "#0c0c10" },
  { id: "light", name: "Чёрный на белом", mode: "light", accent: "#111111", accent2: "#444444", bg: "#ffffff", bg2: "#f1f1f4" },
  { id: "violet", name: "Фиолет", accent: "#7c5cff", accent2: "#22d3ee", bg: "#07070f", bg2: "#0d0d1c" },
  { id: "ocean", name: "Океан", accent: "#0ea5e9", accent2: "#38bdf8", bg: "#04121f", bg2: "#071e33" },
  { id: "sunset", name: "Закат", accent: "#ff5c9a", accent2: "#ffb35c", bg: "#120710", bg2: "#241020" },
  { id: "emerald", name: "Изумруд", accent: "#10b981", accent2: "#a3e635", bg: "#04120d", bg2: "#092018" },
  { id: "gold", name: "Золото", accent: "#f59e0b", accent2: "#fde68a", bg: "#120d04", bg2: "#221a0a" },
  { id: "midnight", name: "Полночь", accent: "#475569", accent2: "#94a3b8", bg: "#05070d", bg2: "#0b1220" },
];

export function findTheme(id) {
  return THEMES.find((t) => t.id === id) || THEMES[0];
}

export function themeMode(id) {
  return findTheme(id).mode === "light" ? "light" : "dark";
}

/**
 * Название, аватар и данные собеседника для чата любого типа.
 */
export function chatDisplay(chat, uid, users) {
  if (!chat) return { title: "", avatar: "💬", peer: null, peerUid: null };
  if (chat.type === "direct") {
    const peerUid = Object.keys(chat.members || {}).find((k) => k !== uid) || null;
    const peer = peerUid ? users[peerUid] || null : null;
    return {
      title: peer?.name || "Личный чат",
      avatar: peer?.avatar || "💬",
      peer,
      peerUid,
    };
  }
  const icon = chat.type === "channel" ? "📢" : chat.type === "bot" ? "🤖" : "👥";
  return {
    title: chat.name || "Чат",
    avatar: chat.avatar || icon,
    peer: null,
    peerUid: null,
  };
}

export function chatTypeLabel(chat) {
  if (chat.type === "direct") return "личный чат";
  if (chat.type === "group") return "группа";
  if (chat.type === "channel") return "канал";
  if (chat.type === "bot") return "бот";
  return "";
}

export function chatTypeIcon(chat) {
  if (chat.type === "group") return "👥";
  if (chat.type === "channel") return "📢";
  if (chat.type === "bot") return "🤖";
  return "";
}

export function formatTime(ts) {
  if (!ts) return "";
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return "";
  const now = new Date();
  if (d.toDateString() === now.toDateString()) {
    return d.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });
  }
  return d.toLocaleDateString("ru-RU", { day: "2-digit", month: "2-digit" });
}

export function formatWhen(ts) {
  if (!ts) return "—";
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("ru-RU", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function isPremium(user) {
  return user?.premium === true;
}

export function isBanned(user) {
  return user?.banned === true;
}

export function desBalance(user) {
  const n = Number(user?.des);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

export function memberCount(chat) {
  return Object.keys(chat?.members || {}).length;
}

export function previewText(msg, chat) {
  if (!msg) return "Нет сообщений";
  if (msg.type === "gift") {
    const g = msg.gift || {};
    return `${msg.senderName || "Кто-то"}: подарок ${g.emoji || "🎁"} ${g.name || ""}`.trim();
  }
  if (msg.type === "sticker") return `${msg.senderName || "Кто-то"}: стикер 🖼️`;
  const text = (msg.text || "").replace(/\s+/g, " ").trim();
  const short = text.length > 42 ? text.slice(0, 42) + "…" : text;
  if (chat?.type === "channel" || chat?.type === "bot") return short || "…";
  return `${msg.senderName || "Кто-то"}: ${short}`;
}
