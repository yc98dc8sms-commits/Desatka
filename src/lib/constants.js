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

export function isPremium(user) {
  return user?.premium === true;
}

export function memberCount(chat) {
  return Object.keys(chat?.members || {}).length;
}

export function previewText(msg, chat) {
  if (!msg) return "Нет сообщений";
  if (msg.type === "sticker") return `${msg.senderName || "Кто-то"}: стикер 🖼️`;
  const text = (msg.text || "").replace(/\s+/g, " ").trim();
  const short = text.length > 42 ? text.slice(0, 42) + "…" : text;
  if (chat?.type === "channel" || chat?.type === "bot") return short || "…";
  return `${msg.senderName || "Кто-то"}: ${short}`;
}
