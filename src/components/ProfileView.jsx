import { useEffect, useMemo, useRef, useState } from "react";
import { ref, onValue, update, runTransaction } from "firebase/database";
import qrcode from "qrcode-generator";
import { db } from "../firebase";
import { compressImage } from "../lib/security";
import AvatarContent from "./AvatarContent";
import {
  AVATARS,
  AVATAR_FRAMES,
  desBalance,
  frameClass,
  isImageAvatar,
  isPremium,
} from "../lib/constants";
import {
  UPGRADE_PRICE,
  bgById,
  effectById,
  findGift,
  giftList,
  modelById,
  upgradedLook,
} from "../lib/gifts";

function makeQr(text) {
  try {
    const qr = qrcode(0, "M");
    qr.addData(text);
    qr.make();
    return qr.createSvgTag({ cellSize: 6, margin: 2 });
  } catch {
    return "";
  }
}

export function GiftCard({ g, children }) {
  const base = findGift(g.giftId);
  const up = g.upgraded === true;
  const look = up ? upgradedLook(g.serial) : null;
  const bg = up ? bgById(g.bg || look.bg) : { name: "", css: base.bg };
  const model = up ? modelById(g.model || look.model) : null;
  const fx = up ? effectById(g.effect || look.effect) : null;
  return (
    <div className={"gift-item" + (up ? " gift-item-up" : "")}>
      <div
        className={"gift-stage" + (up && fx ? " " + fx.cls : "")}
        style={{ background: bg.css }}
      >
        <span className="gift-stage-emoji">{g.emoji || base.emoji}</span>
        {up && fx && <span className="gift-fx-layer" aria-hidden="true" />}
        {up && model && (
          <span className="gift-model-tag">
            {model.emoji} {model.name}
          </span>
        )}
      </div>
      <div className="gift-item-name">{g.name || base.name}</div>
      {up ? (
        <div className="gift-serial">
          №{String(g.serial || 0).padStart(6, "0")}
          {bg.name ? ` · ${bg.name}` : ""}
          {fx ? ` · ${fx.name}` : ""}
        </div>
      ) : (
        <div className="gift-serial gift-serial-old">обычный</div>
      )}
      {g.fromName && <div className="gift-from">от {g.fromName}</div>}
      {children}
    </div>
  );
}

export default function ProfileView({
  targetUid,
  me,
  users,
  onClose,
  onOpenUid,
  onGift,
}) {
  const target = users?.[targetUid] || (targetUid === me.uid ? me : null);
  const isSelf = targetUid === me.uid;
  const [gifts, setGifts] = useState({});
  const [shop, setShop] = useState(null);
  const [showQr, setShowQr] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [scanErr, setScanErr] = useState("");
  const [manual, setManual] = useState("");
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");
  const [busyKey, setBusyKey] = useState(null);
  const [edit, setEdit] = useState(false);
  const [form, setForm] = useState({ name: "", bio: "", birthday: "", link: "", avatar: "🙂", frame: "none", banner: "" });
  const [bannerBusy, setBannerBusy] = useState(false);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const timerRef = useRef(null);

  useEffect(() => {
    if (isSelf && target) {
      setForm({
        name: target.name || "",
        bio: target.bio || "",
        birthday: target.birthday || "",
        link: target.link || "",
        avatar: target.avatar || "🙂",
        frame: target.frame || "none",
        banner: target.banner || "",
      });
    }
  }, [isSelf, target]);

  useEffect(() => {
    setGifts({});
    setShop(null);
    const u1 = onValue(
      ref(db, `gifts/${targetUid}`),
      (s) => setGifts(s.val() || {}),
      () => {}
    );
    const u2 = onValue(
      ref(db, `shops/${targetUid}`),
      (s) => setShop(s.exists() ? s.val() : null),
      () => {}
    );
    return () => {
      u1();
      u2();
    };
  }, [targetUid]);

  useEffect(
    () => () => {
      stopScan();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    },
    []
  );

  const list = useMemo(() => giftList(gifts), [gifts]);
  const featuredKeys = Object.keys(target?.featured || {});
  const featuredGifts = featuredKeys
    .map((k) => list.find((g) => g.key === k))
    .filter(Boolean);
  // Если подарок улучшен, а записи о нём уже нет — покажем эмодзи из featuredEmoji.
  const featuredFallback = Object.values(target?.featured || {})
    .filter((v) => v && typeof v === "object" && v.emoji)
    .map((v, i) => ({ key: "fb" + i, ...v }));

  const link = `${window.location.origin}${window.location.pathname}?u=${targetUid}`;
  const qrSvg = showQr ? makeQr(link) : "";

  function stopScan() {
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = null;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setScanning(false);
  }

  function handleScanned(raw) {
    const text = String(raw || "").trim();
    const m = text.match(/[?&#]u=([^&#\s]+)/);
    const uid = m ? decodeURIComponent(m[1]) : text;
    if (!uid) return;
    stopScan();
    setScanErr("");
    if (uid === targetUid) {
      setOk("Это профиль, который уже открыт.");
      return;
    }
    onOpenUid(uid);
  }

  async function startScan() {
    setScanErr("");
    const BD = window.BarcodeDetector;
    if (!BD || !navigator.mediaDevices?.getUserMedia) {
      setScanErr("Камера для сканирования не поддерживается. Введи код или ссылку вручную.");
      setScanning(true);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
      });
      streamRef.current = stream;
      setScanning(true);
      setTimeout(async () => {
        if (!videoRef.current) return;
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }, 60);
      const detector = new BD({ formats: ["qr_code"] });
      timerRef.current = setInterval(async () => {
        if (!videoRef.current) return;
        try {
          const codes = await detector.detect(videoRef.current);
          if (codes && codes.length && codes[0].rawValue) handleScanned(codes[0].rawValue);
        } catch {
          // пробуем снова на следующем тике
        }
      }, 450);
    } catch {
      setScanErr("Нет доступа к камере. Введи код или ссылку вручную.");
      setScanning(true);
    }
  }

  async function upgradeGift(g) {
    setError("");
    setOk("");
    const balance = desBalance(me);
    if (balance < UPGRADE_PRICE) {
      setError(`Для улучшения нужно ${UPGRADE_PRICE} Des. У тебя ${balance} Des.`);
      return;
    }
    setBusyKey(g.key);
    try {
      const res = await runTransaction(ref(db, "counters/serial"), (cur) =>
        typeof cur === "number" ? cur + 1 : 100001
      );
      const serial =
        typeof res.snapshot.val() === "number" ? res.snapshot.val() : 100001;
      const look = upgradedLook(serial);
      await update(ref(db, `gifts/${me.uid}/${g.key}`), {
        upgraded: true,
        serial,
        ...look,
      });
      await update(ref(db, `users/${me.uid}`), {
        des: Math.max(0, balance - UPGRADE_PRICE),
      });
      setOk(`Подарок улучшен! Уникальный номер №${String(serial).padStart(6, "0")}.`);
    } catch (err) {
      setError("Не удалось улучшить подарок: " + (err.message || "ошибка"));
    } finally {
      setBusyKey(null);
    }
  }

  async function toggleFeature(g) {
    setError("");
    setOk("");
    if (!isPremium(me)) {
      setError("Ставить подарки рядом с именем могут только пользователи с премиумом.");
      return;
    }
    const active = !!target?.featured?.[g.key];
    if (!active && featuredKeys.length >= 3) {
      setError("Рядом с именем можно поставить не больше 3 подарков.");
      return;
    }
    try {
      await update(ref(db, `users/${me.uid}`), {
        [`featured/${g.key}`]: active ? null : { emoji: g.emoji || "🎁", giftId: g.giftId },
      });
    } catch (err) {
      setError("Не удалось изменить подарки у имени: " + (err.message || "ошибка"));
    }
  }

  async function toggleBlock() {
    setError("");
    setOk("");
    const on = !!(me?.blocked && me.blocked[targetUid]);
    try {
      await update(ref(db, `users/${me.uid}`), {
        [`blocked/${targetUid}`]: on ? null : true,
      });
      setOk(on ? "Пользователь разблокирован." : "Пользователь заблокирован. Его сообщения скрыты.");
    } catch (err) {
      setError("Не удалось изменить блокировку: " + (err.message || "ошибка"));
    }
  }

  async function onAvatarFile(e) {
    const file = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!file) return;
    setError("");
    setOk("");
    if (!file.type.startsWith("image/")) {
      setError("Выбери фото для аватарки.");
      return;
    }
    setAvatarBusy(true);
    try {
      const dataUrl = await compressImage(file, 512, 0.75);
      setForm((f) => ({ ...f, avatar: dataUrl }));
    } catch (err) {
      setError("Не удалось загрузить аватар: " + (err.message || "ошибка"));
    } finally {
      setAvatarBusy(false);
    }
  }

  async function onBannerFile(e) {
    const file = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!file) return;
    setError("");
    setOk("");
    if (!file.type.startsWith("image/")) {
      setError("Выбери файл изображения (JPG или PNG).");
      return;
    }
    setBannerBusy(true);
    try {
      const dataUrl = await compressImage(file, 1200, 0.72);
      setForm((f) => ({ ...f, banner: dataUrl }));
    } catch (err) {
      setError("Не удалось загрузить баннер: " + (err.message || "ошибка"));
    } finally {
      setBannerBusy(false);
    }
  }

  async function saveProfile(e) {
    e.preventDefault();
    setError("");
    setOk("");
    if (form.name.trim().length < 2) {
      setError("Имя должно быть минимум 2 символа.");
      return;
    }
    try {
      await update(ref(db, `users/${me.uid}`), {
        name: form.name.trim().slice(0, 40),
        bio: form.bio.trim().slice(0, 200),
        birthday: form.birthday.trim().slice(0, 40),
        link: form.link.trim().slice(0, 200),
        avatar: form.avatar,
        frame: form.frame,
        banner: form.banner || null,
      });
      setEdit(false);
      setOk("Профиль сохранён.");
    } catch (err) {
      setError("Не удалось сохранить профиль: " + (err.message || "ошибка"));
    }
  }

  if (!target) {
    return (
      <div className="profile-screen">
        <header className="screen-head profile-top">
          <button className="btn-icon" onClick={onClose} aria-label="Назад">
            ←
          </button>
          <h2>Профиль</h2>
        </header>
        <div className="panel-empty">Пользователь не найден. Проверь код или ссылку.</div>
      </div>
    );
  }

  const premium = isPremium(target);

  return (
    <div className="profile-screen">
      <header className="screen-head profile-top">
        <button className="btn-icon" onClick={onClose} aria-label="Закрыть профиль">
          ←
        </button>
        <h2>Профиль</h2>
        <div className="profile-top-actions">
          <button type="button" className="btn-icon" onClick={() => setShowQr(true)} title="QR-код профиля">
            ▦
          </button>
          {isSelf && (
            <button type="button" className="btn-ghost btn-small" onClick={() => setEdit((v) => !v)}>
              {edit ? "Отмена" : "Изменить"}
            </button>
          )}
        </div>
      </header>

      <div className="profile-hero">
        {target.banner && (
          <div
            className="profile-banner"
            style={{ backgroundImage: `url("${String(target.banner).replace(/"/g, "%22")}")` }}
          />
        )}
        <span className={"avatar avatar-xl " + frameClass(target.frame)}>
          <AvatarContent value={target.avatar} />
        </span>
        <div className="profile-name-row">
          <span className={"profile-name" + (premium ? " name-premium" : "")}>
            {target.name}
            {premium && <span className="badge-premium">👑 PRO</span>}
          </span>
          <span className="featured-gifts">
            {featuredGifts.map((g) => (
              <span
                key={g.key}
                className={"featured-gift" + (g.upgraded ? " featured-up" : "")}
                title={g.name}
                style={g.upgraded ? { background: bgById(g.bg).css } : undefined}
              >
                {g.emoji || "🎁"}
              </span>
            ))}
            {featuredFallback.map((f) => (
              <span key={f.key} className="featured-gift" title="Подарок у имени">
                {f.emoji}
              </span>
            ))}
          </span>
        </div>
        {target.phone && <div className="profile-meta">📱 {target.phone}</div>}
        {target.bio && <div className="profile-bio">{target.bio}</div>}
        {target.birthday && <div className="profile-meta">🎂 {target.birthday}</div>}
        {target.link && (
          <a className="profile-link" href={target.link} target="_blank" rel="noreferrer">
            🔗 {target.link}
          </a>
        )}
      </div>

      {!isSelf && (
        <div className="profile-actions">
          <button type="button" className="profile-action" onClick={() => onGift(targetUid)}>
            🎁 <span>Подарок</span>
          </button>
          <button type="button" className="profile-action" onClick={() => setShowQr(true)}>
            ▦ <span>QR-код</span>
          </button>
          <button type="button" className="profile-action" onClick={toggleBlock}>
            🚫 <span>{me?.blocked?.[targetUid] ? "Разблокировать" : "Заблокировать"}</span>
          </button>
        </div>
      )}

      {error && (
        <div className="auth-error" role="alert">
          {error}
        </div>
      )}
      {ok && <div className="ok-msg">{ok}</div>}

      {isSelf && edit && (
        <form className="card profile-edit" onSubmit={saveProfile}>
          <div className="card-title">Редактировать профиль</div>
          <label className="field">
            <span>Имя</span>
            <input
              type="text"
              value={form.name}
              maxLength={40}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </label>
          <label className="field">
            <span>О себе</span>
            <input
              type="text"
              value={form.bio}
              maxLength={200}
              onChange={(e) => setForm({ ...form, bio: e.target.value })}
            />
          </label>
          <label className="field">
            <span>День рождения</span>
            <input
              type="text"
              value={form.birthday}
              maxLength={40}
              placeholder="Например: 29 января 2014"
              onChange={(e) => setForm({ ...form, birthday: e.target.value })}
            />
          </label>
          <label className="field">
            <span>Ссылка</span>
            <input
              type="url"
              value={form.link}
              maxLength={200}
              placeholder="https://t.me/…"
              onChange={(e) => setForm({ ...form, link: e.target.value })}
            />
          </label>
          <div className="field">
            <span>Баннер профиля</span>
            {form.banner ? (
              <div
                className="profile-banner profile-banner-preview"
                style={{ backgroundImage: `url("${String(form.banner).replace(/"/g, "%22")}")` }}
              />
            ) : (
              <div className="banner-empty">Баннера пока нет</div>
            )}
            <div className="settings-actions">
              <label className="btn-primary btn-small btn-file">
                {bannerBusy ? "Загружаем…" : "📷 Загрузить фото"}
                <input type="file" accept="image/*" onChange={onBannerFile} disabled={bannerBusy} hidden />
              </label>
              {form.banner && (
                <button
                  type="button"
                  className="btn-ghost btn-small"
                  onClick={() => setForm((f) => ({ ...f, banner: "" }))}
                >
                  Убрать баннер
                </button>
              )}
            </div>
          </div>
          <div className="field">
            <span>Аватар</span>
            <div className="avatar-pick">
              {AVATARS.map((a) => (
                <button
                  key={a}
                  type="button"
                  className={"avatar-pick-btn" + (form.avatar === a ? " avatar-pick-active" : "")}
                  onClick={() => setForm({ ...form, avatar: a })}
                >
                  {a}
                </button>
              ))}
            </div>
            <div className="settings-actions">
              <label className="btn-primary btn-small btn-file">
                {avatarBusy ? "Загружаем…" : "📷 Фото с телефона"}
                <input type="file" accept="image/*" onChange={onAvatarFile} disabled={avatarBusy} hidden />
              </label>
              {isImageAvatar(form.avatar) && (
                <button
                  type="button"
                  className="btn-ghost btn-small"
                  onClick={() => setForm({ ...form, avatar: AVATARS[0] })}
                >
                  Убрать фото
                </button>
              )}
            </div>
          </div>
          <div className="field">
            <span>Рамка аватара</span>
            <div className="frame-pick">
              {AVATAR_FRAMES.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  className={"frame-btn" + (form.frame === f.id ? " frame-btn-active" : "")}
                  onClick={() => setForm({ ...form, frame: f.id })}
                >
                  <span className={"avatar avatar-sm " + frameClass(f.id)}>{form.avatar}</span>
                  {f.name}
                </button>
              ))}
            </div>
          </div>
          <button className="btn-primary" type="submit">
            Сохранить профиль
          </button>
        </form>
      )}

      {shop && (
        <div className="card">
          <div className="card-title">{shop.name || "Магазин"} {shop.verified ? "✓" : ""}</div>
          {shop.desc && <div className="settings-muted">{shop.desc}</div>}
          <div className="shop-list">
            {Object.entries(shop.products || {}).map(([id, p]) => (
              <div className="shop-item" key={id}>
                <span className="shop-emoji">{p.emoji || "📦"}</span>
                <span className="shop-info">
                  <span className="shop-name">{p.name}</span>
                  {p.desc && <span className="shop-desc">{p.desc}</span>}
                </span>
                <span className="des-chip">💎 {p.price || 0}</span>
              </div>
            ))}
            {Object.keys(shop.products || {}).length === 0 && (
              <div className="panel-empty">Товаров пока нет.</div>
            )}
          </div>
        </div>
      )}

      <div className="section-label">Подарки {list.length ? `(${list.length})` : ""}</div>
      {list.length === 0 && (
        <div className="panel-empty">
          {isSelf ? "Тебе пока не дарили подарки." : "Подарков пока нет."}
        </div>
      )}
      <div className="gift-item-grid">
        {list.map((g) => (
          <GiftCard key={g.key} g={g}>
            {isSelf && !g.upgraded && (
              <button
                type="button"
                className="btn-primary btn-tiny"
                disabled={busyKey === g.key}
                onClick={() => upgradeGift(g)}
                title={`Улучшить за ${UPGRADE_PRICE} Des: уникальный номер, модель, фон и эффект`}
              >
                {busyKey === g.key ? "…" : `✨ Улучшить · ${UPGRADE_PRICE} Des`}
              </button>
            )}
            {isSelf && premium && (
              <button
                type="button"
                className={"btn-ghost btn-tiny" + (target?.featured?.[g.key] ? " btn-on" : "")}
                onClick={() => toggleFeature(g)}
              >
                {target?.featured?.[g.key] ? "★ У имени" : "☆ К имени"}
              </button>
            )}
            {isSelf && !premium && (
              <div className="gift-from">👑 Премиум — поставить подарок к имени</div>
            )}
          </GiftCard>
        ))}
      </div>

      <div className="profile-scan-row">
        <button type="button" className="btn-ghost btn-small" onClick={() => setShowQr(true)}>
          ▦ Мой QR-код
        </button>
        <button type="button" className="btn-primary btn-small" onClick={startScan}>
          📷 Сканировать QR
        </button>
      </div>

      {scanning && (
        <div className="card scan-card">
          <div className="card-title">Сканирование QR</div>
          {scanErr ? (
            <div className="settings-muted">{scanErr}</div>
          ) : (
            <video ref={videoRef} className="scan-video" playsInline muted />
          )}
          <div className="inline-row">
            <input
              type="text"
              value={manual}
              onChange={(e) => setManual(e.target.value)}
              placeholder="Код или ссылка профиля"
            />
            <button type="button" className="btn-primary btn-small" onClick={() => handleScanned(manual)}>
              Открыть
            </button>
          </div>
          <button type="button" className="btn-ghost btn-small" onClick={stopScan}>
            Закрыть сканер
          </button>
        </div>
      )}

      {showQr && (
        <div className="modal-backdrop" onClick={() => setShowQr(false)}>
          <div className="modal qr-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
            <div className="modal-head">
              <h3>QR-код профиля</h3>
              <button className="btn-icon" onClick={() => setShowQr(false)} aria-label="Закрыть">
                ✕
              </button>
            </div>
            <div className="modal-body qr-body">
              <div className="qr-box" dangerouslySetInnerHTML={{ __html: qrSvg }} />
              <div className="settings-muted qr-link">{link}</div>
              <button
                type="button"
                className="btn-primary btn-small"
                onClick={() => navigator.clipboard?.writeText(link).then(() => setOk("Ссылка скопирована."), () => {})}
              >
                Скопировать ссылку
              </button>
              <button
                type="button"
                className="btn-ghost btn-small"
                onClick={() => {
                  setShowQr(false);
                  startScan();
                }}
              >
                📷 Сканировать QR
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
