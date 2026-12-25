import { GIFTS } from "./constants";

/** Цена улучшения обычного подарка. */
export const UPGRADE_PRICE = 1000;

/** 10 моделей улучшенных подарков. */
export const GIFT_MODELS = [
  { id: 1, name: "Классика", emoji: "✨" },
  { id: 2, name: "Кристалл", emoji: "💠" },
  { id: 3, name: "Неон", emoji: "🟣" },
  { id: 4, name: "Золото", emoji: "🏅" },
  { id: 5, name: "Пламя", emoji: "🔥" },
  { id: 6, name: "Лёд", emoji: "❄️" },
  { id: 7, name: "Космос", emoji: "🌌" },
  { id: 8, name: "Сакура", emoji: "🌸" },
  { id: 9, name: "Роял", emoji: "👑" },
  { id: 10, name: "Галактика", emoji: "🪐" },
];

/** 10 фонов улучшенных подарков. */
export const GIFT_BACKGROUNDS = [
  { id: 1, name: "Рубин", css: "linear-gradient(135deg,#7f1d1d,#ef4444,#fca5a5)" },
  { id: 2, name: "Океан", css: "linear-gradient(135deg,#082f49,#0ea5e9,#67e8f9)" },
  { id: 3, name: "Лес", css: "linear-gradient(135deg,#052e16,#22c55e,#bbf7d0)" },
  { id: 4, name: "Закат", css: "linear-gradient(135deg,#7c2d12,#f97316,#fde047)" },
  { id: 5, name: "Аметист", css: "linear-gradient(135deg,#3b0764,#a855f7,#f0abfc)" },
  { id: 6, name: "Золото", css: "linear-gradient(135deg,#713f12,#eab308,#fef08a)" },
  { id: 7, name: "Роза", css: "linear-gradient(135deg,#831843,#ec4899,#fbcfe8)" },
  { id: 8, name: "Космос", css: "linear-gradient(135deg,#020617,#4338ca,#22d3ee)" },
  { id: 9, name: "Лава", css: "linear-gradient(135deg,#450a0a,#dc2626,#fb923c)" },
  { id: 10, name: "Изумруд", css: "linear-gradient(135deg,#022c22,#059669,#6ee7b7)" },
];

/** 10 эффектов на фоне улучшенных подарков. */
export const GIFT_EFFECTS = [
  { id: 1, name: "Сияние", cls: "fx-glow" },
  { id: 2, name: "Искры", cls: "fx-sparkle" },
  { id: 3, name: "Звёзды", cls: "fx-stars" },
  { id: 4, name: "Пламя", cls: "fx-fire" },
  { id: 5, name: "Снег", cls: "fx-snow" },
  { id: 6, name: "Пузыри", cls: "fx-bubbles" },
  { id: 7, name: "Лучи", cls: "fx-rays" },
  { id: 8, name: "Сердца", cls: "fx-hearts" },
  { id: 9, name: "Аврора", cls: "fx-aurora" },
  { id: 10, name: "Молнии", cls: "fx-lightning" },
];

export function findGift(id) {
  return GIFTS.find((g) => g.id === id) || GIFTS[0];
}

/** Модель, фон и эффект улучшенного подарка зависят от уникального номера. */
export function upgradedLook(serial) {
  const n = Math.max(1, Number(serial) || 1);
  const model = GIFT_MODELS[(n - 1) % 10].id;
  const bg = GIFT_BACKGROUNDS[Math.floor((n - 1) / 10) % 10].id;
  const effect = GIFT_EFFECTS[Math.floor((n - 1) / 100) % 10].id;
  return { model, bg, effect };
}

export function modelById(id) {
  return GIFT_MODELS.find((m) => m.id === Number(id)) || GIFT_MODELS[0];
}
export function bgById(id) {
  return GIFT_BACKGROUNDS.find((b) => b.id === Number(id)) || GIFT_BACKGROUNDS[0];
}
export function effectById(id) {
  return GIFT_EFFECTS.find((e) => e.id === Number(id)) || GIFT_EFFECTS[0];
}

/** Список подарков пользователя из снимка базы gifts/{uid}. */
export function giftList(raw) {
  if (!raw) return [];
  return Object.entries(raw)
    .map(([key, g]) => ({ key, ...(g || {}) }))
    .filter((g) => g && g.giftId)
    .sort((a, b) => (b.at || 0) - (a.at || 0));
}
