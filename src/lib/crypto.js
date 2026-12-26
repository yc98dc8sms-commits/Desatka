/* Шифрование сообщений: AES-256-GCM. Ключ выводится из id чата. */

const enc = new TextEncoder();
const dec = new TextDecoder();

function b64(buf) {
  const b = new Uint8Array(buf);
  let s = "";
  for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
  return btoa(s);
}

function unb64(str) {
  const bin = atob(str);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

const keyCache = new Map();

async function chatKey(chatId) {
  if (keyCache.has(chatId)) return keyCache.get(chatId);
  const hash = await crypto.subtle.digest("SHA-256", enc.encode("desatka-msg-v1|" + chatId));
  const key = await crypto.subtle.importKey("raw", hash, "AES-GCM", false, ["encrypt", "decrypt"]);
  keyCache.set(chatId, key);
  return key;
}

/** Шифрует текст сообщения. Возвращает строку вида "v1:<base64>". */
export async function encryptText(chatId, plain) {
  if (!plain) return "";
  try {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await chatKey(chatId);
    const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, enc.encode(plain));
    const all = new Uint8Array(12 + ct.byteLength);
    all.set(iv);
    all.set(new Uint8Array(ct), 12);
    return "v1:" + b64(all);
  } catch {
    return plain;
  }
}

/** Расшифровывает текст. Старый открытый текст возвращается как есть. */
export async function decryptText(chatId, token) {
  if (!token) return "";
  if (!String(token).startsWith("v1:")) return token;
  try {
    const all = unb64(String(token).slice(3));
    const key = await chatKey(chatId);
    const pt = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: all.slice(0, 12) },
      key,
      all.slice(12)
    );
    return dec.decode(pt);
  } catch {
    return "";
  }
}
