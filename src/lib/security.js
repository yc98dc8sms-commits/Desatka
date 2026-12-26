/* Безопасность: TOTP (2FA), облачный пароль, сессии, сжатие фото. */

const enc = new TextEncoder();

function bytesToHex(bytes) {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function hexToBytes(hex) {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

function base32Encode(bytes) {
  let bits = 0;
  let value = 0;
  let out = "";
  for (const b of bytes) {
    value = (value << 8) | b;
    bits += 8;
    while (bits >= 5) {
      out += B32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}

function base32Decode(str) {
  const clean = String(str || "").toUpperCase().replace(/[^A-Z2-7]/g, "");
  const bytes = [];
  let bits = 0;
  let value = 0;
  for (const ch of clean) {
    value = (value << 5) | B32.indexOf(ch);
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return new Uint8Array(bytes);
}

async function hmacSha1(keyBytes, msgBytes) {
  const key = await crypto.subtle.importKey(
    "raw",
    keyBytes,
    { name: "HMAC", hash: "SHA-1" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, msgBytes);
  return new Uint8Array(sig);
}

/** Код TOTP на текущий шаг (30 секунд) со сдвигом в шагах. */
export async function totpCode(secret, stepOffset = 0) {
  const counter = Math.floor(Date.now() / 1000 / 30) + stepOffset;
  const buf = new ArrayBuffer(8);
  const dv = new DataView(buf);
  dv.setUint32(0, Math.floor(counter / 0x100000000));
  dv.setUint32(4, counter >>> 0);
  const h = await hmacSha1(base32Decode(secret), new Uint8Array(buf));
  const off = h[h.length - 1] & 0x0f;
  const bin =
    ((h[off] & 0x7f) << 24) |
    ((h[off + 1] & 0xff) << 16) |
    ((h[off + 2] & 0xff) << 8) |
    (h[off + 3] & 0xff);
  return String(bin % 1000000).padStart(6, "0");
}

/** Проверяет 6-значный код с допуском ±30 секунд. */
export async function verifyTotp(secret, code) {
  const c = String(code || "").replace(/\D/g, "");
  if (c.length !== 6 || !secret) return false;
  try {
    for (const d of [-1, 0, 1]) {
      if ((await totpCode(secret, d)) === c) return true;
    }
  } catch {
    return false;
  }
  return false;
}

export function generateTotpSecret() {
  const bytes = crypto.getRandomValues(new Uint8Array(20));
  return base32Encode(bytes);
}

export function totpUri(email, secret) {
  const label = encodeURIComponent(`Desatka:${email || "user"}`);
  return `otpauth://totp/${label}?secret=${secret}&issuer=Desatka&algorithm=SHA1&digits=6&period=30`;
}

/** Хеширует облачный пароль (PBKDF2-SHA256, 310 000 итераций). */
export async function hashCloudPassword(password, saltHex, iterations = 310000) {
  const salt = saltHex ? hexToBytes(saltHex) : crypto.getRandomValues(new Uint8Array(16));
  const baseKey = await crypto.subtle.importKey(
    "raw",
    enc.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt, iterations, hash: "SHA-256" },
    baseKey,
    256
  );
  return { hash: bytesToHex(new Uint8Array(bits)), salt: bytesToHex(salt), iterations };
}

export async function verifyCloudPassword(password, stored) {
  if (!stored?.hash || !stored?.salt || !password) return false;
  try {
    // Сначала новый усиленный хеш, потом старый (120 000 итераций).
    for (const it of [310000, 120000]) {
      const res = await hashCloudPassword(password, stored.salt, it);
      if (res.hash === stored.hash) return true;
    }
    return false;
  } catch {
    return false;
  }
}

export function getSessionId() {
  let sid = sessionStorage.getItem("desatka_sid");
  if (!sid) {
    sid =
      typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : "s_" + Date.now() + "_" + Math.random().toString(36).slice(2);
    sessionStorage.setItem("desatka_sid", sid);
  }
  return sid;
}

export function describeDevice() {
  const ua = typeof navigator !== "undefined" ? navigator.userAgent || "" : "";
  let browser = "Браузер";
  if (/Edg\//.test(ua)) browser = "Edge";
  else if (/OPR\//.test(ua)) browser = "Opera";
  else if (/YaBrowser/.test(ua)) browser = "Яндекс Браузер";
  else if (/Chrome\//.test(ua)) browser = "Chrome";
  else if (/Firefox\//.test(ua)) browser = "Firefox";
  else if (/Safari\//.test(ua)) browser = "Safari";

  let os = "устройство";
  if (/Windows/.test(ua)) os = "Windows";
  else if (/Android/.test(ua)) os = "Android";
  else if (/iPhone|iPad|iOS/.test(ua)) os = "iOS";
  else if (/Mac OS X/.test(ua)) os = "macOS";
  else if (/Linux/.test(ua)) os = "Linux";

  return `${browser} · ${os}`;
}

/** Сжимает фото в JPEG data URL, чтобы оно поместилось в базу. */
export async function compressImage(file, maxSize = 1400, quality = 0.7) {
  const dataUrl = await new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(new Error("Не удалось прочитать файл."));
    r.readAsDataURL(file);
  });
  const img = await new Promise((resolve, reject) => {
    const i = new Image();
    i.onload = () => resolve(i);
    i.onerror = () => reject(new Error("Не удалось открыть изображение."));
    i.src = dataUrl;
  });
  const scale = Math.min(1, maxSize / Math.max(img.width || 1, img.height || 1));
  const w = Math.max(1, Math.round(img.width * scale));
  const h = Math.max(1, Math.round(img.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  ctx.drawImage(img, 0, 0, w, h);
  return canvas.toDataURL("image/jpeg", quality);
}
