import { useEffect, useMemo, useState } from "react";
import { ref, onValue, push, update, remove, get } from "firebase/database";
import { db } from "../firebase";
import { desBalance } from "../lib/constants";
import {
  UPGRADE_PRICE,
  bgById,
  effectById,
  findGift,
  giftList,
  modelById,
  upgradedLook,
  GIFT_MODELS,
  GIFT_BACKGROUNDS,
  GIFT_EFFECTS,
} from "../lib/gifts";

/** Большая карточка NFT: фон, модель, эффект и сам подарок. */
export function NftStage({ g, small }) {
  const base = findGift(g.giftId);
  const look = upgradedLook(g.serial || 1);
  const bg = bgById(g.bg || look.bg);
  const model = modelById(g.model || look.model);
  const fx = effectById(g.effect || look.effect);
  const emoji = g.emoji || base.emoji;
  return (
    <div
      className={"nft-stage" + (small ? " nft-stage-small" : "") + " " + fx.cls}
      style={{ background: bg.css }}
    >
      <span className={"nft-shape nft-shape-" + model.id} aria-hidden="true" />
      <span className={"nft-model-mark nft-model-" + model.id} aria-hidden="true">
        {model.emoji}
      </span>
      <span className="nft-emoji">{emoji}</span>
      <span className="nft-fx" aria-hidden="true" />
      {!small && (
        <span className="nft-model-tag">
          {model.emoji} {model.name}
        </span>
      )}
    </div>
  );
}

export default function NftMarket({ me, users }) {
  const uid = me.uid;
  const [raw, setRaw] = useState({});
  const [market, setMarket] = useState({});
  const [selected, setSelected] = useState(null);
  const [price, setPrice] = useState("");
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState("");
  const [sort, setSort] = useState("new");
  const [maxPrice, setMaxPrice] = useState("");

  useEffect(() => {
    const u1 = onValue(ref(db, `gifts/${uid}`), (s) => setRaw(s.val() || {}), () => {});
    const u2 = onValue(ref(db, "market"), (s) => setMarket(s.val() || {}), () => {});
    return () => {
      u1();
      u2();
    };
  }, [uid]);

  const nfts = useMemo(() => giftList(raw).filter((g) => g.upgraded), [raw]);
  const listings = useMemo(
    () =>
      Object.entries(market || {})
        .map(([id, l]) => ({ id, ...(l || {}) }))
        .filter((l) => l && l.gift && l.seller && !l.buyer)
        .sort((a, b) => (b.at || 0) - (a.at || 0)),
    [market]
  );
  const myListings = listings.filter((l) => l.seller === uid);
  const otherListings = useMemo(() => {
    const s = q.trim().toLowerCase();
    const max = Math.floor(Number(maxPrice) || 0);
    const arr = listings
      .filter((l) => l.seller !== uid)
      .filter((l) => {
        if (max > 0 && (Number(l.price) || 0) > max) return false;
        if (!s) return true;
        const g = l.gift || {};
        return (
          (g.name || "").toLowerCase().includes(s) ||
          String(g.serial || "").includes(s) ||
          (l.sellerName || "").toLowerCase().includes(s)
        );
      });
    if (sort === "cheap") arr.sort((a, b) => (a.price || 0) - (b.price || 0));
    else if (sort === "expensive") arr.sort((a, b) => (b.price || 0) - (a.price || 0));
    else arr.sort((a, b) => (b.at || 0) - (a.at || 0));
    return arr;
  }, [listings, uid, q, sort, maxPrice]);
  const balance = desBalance(me);

  const selectedListing = selected
    ? listings.find((l) => l.seller === uid && l.giftKey === selected.key)
    : null;

  async function listForSale() {
    setError("");
    setOk("");
    if (!selected) return;
    const p = Math.floor(Number(price) || 0);
    if (p < 1) {
      setError("Введи цену в Des больше нуля.");
      return;
    }
    if (selectedListing) {
      setError("Этот NFT уже выставлен на продажу.");
      return;
    }
    setBusy(true);
    try {
      await push(ref(db, "market"), {
        seller: uid,
        sellerName: me.name || "Пользователь",
        price: p,
        at: Date.now(),
        giftKey: selected.key,
        gift: {
          giftId: selected.giftId,
          emoji: selected.emoji || "",
          name: selected.name || "",
          serial: selected.serial || 0,
          model: selected.model || 1,
          bg: selected.bg || 1,
          effect: selected.effect || 1,
          upgraded: true,
          fromName: me.name || "",
        },
      });
      setOk(`NFT выставлен на продажу за ${p} Des.`);
      setPrice("");
    } catch (err) {
      setError("Не удалось выставить NFT: " + (err.message || "ошибка"));
    } finally {
      setBusy(false);
    }
  }

  async function cancelListing(l) {
    setError("");
    setOk("");
    setBusy(true);
    try {
      await remove(ref(db, `market/${l.id}`));
      setOk("Объявление снято с продажи.");
    } catch (err) {
      setError("Не удалось снять объявление: " + (err.message || "ошибка"));
    } finally {
      setBusy(false);
    }
  }

  async function buyListing(l) {
    setError("");
    setOk("");
    if (l.seller === uid) return;
    const priceNum = Math.floor(Number(l.price) || 0);
    if (balance < priceNum) {
      setError(`Не хватает Des: нужно ${priceNum}, у тебя ${balance}.`);
      return;
    }
    setBusy(true);
    try {
      const snap = await get(ref(db, `market/${l.id}`));
      const cur = snap.val();
      if (!cur || cur.buyer) {
        setError("Этот NFT уже продан.");
        return;
      }
      const now = Date.now();
      // 1. Отмечаем лот проданным покупателю.
      await update(ref(db, `market/${l.id}`), {
        buyer: uid,
        buyerName: me.name || "Покупатель",
        soldAt: now,
      });
      // 2. Списываем Des у покупателя.
      await update(ref(db, `users/${uid}`), { des: Math.max(0, balance - priceNum) });
      // 3. Начисляем кредит продавцу.
      await update(ref(db, `marketCredits/${l.seller}/${uid}`), {
        amount: priceNum,
        listingId: l.id,
        at: now,
      });
      // 4. Передаём NFT покупателю.
      await push(ref(db, `gifts/${uid}`), {
        ...l.gift,
        from: uid,
        fromName: l.sellerName || "Продавец",
        at: now,
        upgraded: true,
      });
      setOk(`NFT куплен за ${priceNum} Des. Он уже в твоём NFT-меню.`);
    } catch (err) {
      setError("Не удалось купить NFT: " + (err.message || "ошибка"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="settings-pane nft-pane">
      <div className="nft-head">
        <div className="nft-title">Мои NFT</div>
        <span className="des-chip">💎 {balance} Des</span>
      </div>
      <p className="settings-hint">
        Улучши обычный подарок за {UPGRADE_PRICE} Des в разделе «Подарки». Улучшенный подарок
        становится NFT: у него уникальный номер, своя модель, фон и эффект. Нажми на NFT, чтобы
        посмотреть модель крупно и выставить её на маркет.
      </p>

      {error && (
        <div className="auth-error" role="alert">
          {error}
        </div>
      )}
      {ok && <div className="ok-msg">{ok}</div>}

      {nfts.length === 0 && (
        <div className="panel-empty">
          У тебя пока нет NFT. Открой «Подарки» и улучши подарок.
        </div>
      )}
      <div className="nft-grid">
        {nfts.map((g) => {
          const look = upgradedLook(g.serial || 1);
          const model = modelById(g.model || look.model);
          const sold = myListings.find((l) => l.giftKey === g.key);
          return (
            <button
              key={g.key}
              type="button"
              className="nft-card"
              onClick={() => {
                setSelected(g);
                setError("");
                setOk("");
                setPrice("");
              }}
            >
              <NftStage g={g} small />
              <span className="nft-card-name">{g.name || findGift(g.giftId).name}</span>
              <span className="nft-card-sub">
                №{String(g.serial || 0).padStart(6, "0")} · {model.name}
              </span>
              {sold && <span className="nft-listed">На продаже · {sold.price} Des</span>}
            </button>
          );
        })}
      </div>

      <div className="nft-title nft-title-gap">Маркет NFT</div>
      <div className="market-filters">
        <input
          className="extras-input"
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Поиск: подарок, номер, продавец"
        />
        <div className="market-filter-row">
          <select
            className="extras-input"
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            aria-label="Сортировка"
          >
            <option value="new">Сначала новые</option>
            <option value="cheap">Сначала дешёвые</option>
            <option value="expensive">Сначала дорогие</option>
          </select>
          <input
            className="extras-input"
            type="number"
            min="1"
            value={maxPrice}
            onChange={(e) => setMaxPrice(e.target.value)}
            placeholder="Цена до, Des"
          />
        </div>
      </div>
      {otherListings.length === 0 && (
        <div className="panel-empty">
          {listings.filter((l) => l.seller !== uid).length === 0
            ? "На маркете пока нет NFT на продажу."
            : "По этому запросу ничего не найдено."}
        </div>
      )}
      <div className="nft-market-list">
        {otherListings.map((l) => (
          <div className="nft-market-item" key={l.id}>
            <button
              type="button"
              className="nft-market-open"
              onClick={() => {
                setSelected({ ...l.gift, key: l.giftKey, _listing: l });
                setPrice("");
                setError("");
                setOk("");
              }}
            >
              <NftStage g={l.gift} small />
              <span className="nft-market-info">
                <span className="nft-card-name">{l.gift.name || "NFT"}</span>
                <span className="nft-card-sub">
                  №{String(l.gift.serial || 0).padStart(6, "0")} · {l.sellerName || "Продавец"}
                </span>
                <span className="nft-price">💎 {l.price} Des</span>
              </span>
            </button>
            <button
              type="button"
              className="btn-primary btn-small"
              disabled={busy || balance < (l.price || 0)}
              onClick={() => buyListing(l)}
            >
              Купить
            </button>
          </div>
        ))}
      </div>

      <div className="nft-title nft-title-gap">Каталог моделей</div>
      <p className="settings-hint">Все 10 моделей выглядят по-разному.</p>
      <div className="nft-catalog">
        {GIFT_MODELS.map((m) => (
          <div className={"nft-cat-item nft-cat-" + m.id} key={m.id}>
            <span className={"nft-cat-shape nft-shape-" + m.id} aria-hidden="true" />
            <span className="nft-cat-model">{m.emoji}</span>
            <span className="nft-cat-name">{m.name}</span>
          </div>
        ))}
      </div>
      <div className="nft-title nft-title-gap">Фоны</div>
      <div className="nft-catalog">
        {GIFT_BACKGROUNDS.map((b) => (
          <div className="nft-cat-bg" key={b.id}>
            <span style={{ background: b.css }} />
            <span className="nft-cat-name">{b.name}</span>
          </div>
        ))}
      </div>
      <div className="nft-title nft-title-gap">Эффекты</div>
      <div className="nft-cat-tags">
        {GIFT_EFFECTS.map((e) => (
          <span className="nft-cat-tag" key={e.id}>
            {e.name}
          </span>
        ))}
      </div>

      {selected && (
        <div className="modal-backdrop" onClick={() => setSelected(null)}>
          <div
            className="modal nft-modal"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
          >
            <div className="modal-head">
              <h3>
                {selected.name || findGift(selected.giftId).name} №
                {String(selected.serial || 0).padStart(6, "0")}
              </h3>
              <button className="btn-icon" onClick={() => setSelected(null)} aria-label="Закрыть">
                ✕
              </button>
            </div>
            <div className="modal-body">
              <NftStage g={selected} />
              {(() => {
                const look = upgradedLook(selected.serial || 1);
                const model = modelById(selected.model || look.model);
                const bg = bgById(selected.bg || look.bg);
                const fx = effectById(selected.effect || look.effect);
                const owner = selected._listing
                  ? selected._listing.sellerName
                  : me.name || "Ты";
                return (
                  <div className="nft-props">
                    <div className="nft-prop">
                      <span>Владелец</span>
                      <b>{owner}</b>
                    </div>
                    <div className="nft-prop">
                      <span>Модель</span>
                      <b>
                        {model.emoji} {model.name}
                      </b>
                    </div>
                    <div className="nft-prop">
                      <span>Фон</span>
                      <b>{bg.name}</b>
                    </div>
                    <div className="nft-prop">
                      <span>Эффект</span>
                      <b>{fx.name}</b>
                    </div>
                    <div className="nft-prop">
                      <span>Номер</span>
                      <b>#{String(selected.serial || 0).padStart(6, "0")}</b>
                    </div>
                  </div>
                );
              })()}
              {error && (
                <div className="auth-error" role="alert">
                  {error}
                </div>
              )}
              {ok && <div className="ok-msg">{ok}</div>}

              {selected._listing ? (
                <div className="nft-actions">
                  <button
                    type="button"
                    className="btn-primary"
                    disabled={busy || balance < (selected._listing.price || 0)}
                    onClick={() => buyListing(selected._listing)}
                  >
                    Купить за {selected._listing.price} Des
                  </button>
                  <button type="button" className="btn-ghost" onClick={() => setSelected(null)}>
                    Закрыть
                  </button>
                </div>
              ) : selectedListing ? (
                <div className="nft-actions">
                  <div className="nft-listed-big">
                    На продаже за {selectedListing.price} Des
                  </div>
                  <button
                    type="button"
                    className="btn-ghost"
                    disabled={busy}
                    onClick={() => cancelListing(selectedListing)}
                  >
                    Снять с продажи
                  </button>
                </div>
              ) : (
                <div className="nft-actions">
                  <label className="field">
                    <span>Цена на маркете, Des</span>
                    <input
                      type="number"
                      min="1"
                      value={price}
                      onChange={(e) => setPrice(e.target.value)}
                      placeholder="Например: 500"
                    />
                  </label>
                  <button
                    type="button"
                    className="btn-primary"
                    disabled={busy || !price}
                    onClick={listForSale}
                  >
                    Выставить на продажу
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
