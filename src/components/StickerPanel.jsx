import { EMOJIS } from "../lib/constants";

const QUICK_EMOJI = ["😍", "🔥", "👍", "😂", "🥰", "😎", "🎉", "💯"];

/** Панель стикеров, эмодзи и создания стикера. */
export default function StickerPanel({
  panelTab,
  setPanelTab,
  search,
  setSearch,
  myStickers,
  visibleStickers,
  sendSticker,
  sendPayload,
  onStickerPhoto,
  photoBusy,
  draft,
  setDraft,
  saveSticker,
  deleteSticker,
  setPanelOpen,
}) {
  return (
    <div className="sticker-panel sticker-panel-new">
      <div className="sp-head">
        <button
          type="button"
          className="sp-head-btn"
          title="Создать стикер"
          onClick={() => setPanelTab("maker")}
        >
          ＋
        </button>
        <button
          type="button"
          className={"sp-head-btn" + (panelTab === "stickers" ? " sp-head-active" : "")}
          title="Мои стикеры"
          onClick={() => setPanelTab("stickers")}
        >
          ▭
        </button>
        <button
          type="button"
          className={"sp-head-btn" + (panelTab === "emoji" ? " sp-head-active" : "")}
          title="Эмодзи"
          onClick={() => setPanelTab("emoji")}
        >
          ◷
        </button>
        <div className="sp-quick">
          {myStickers.slice(0, 5).map((s) => (
            <button
              key={s.id}
              type="button"
              className="sp-quick-item"
              onClick={() => sendSticker(s)}
            >
              {s.photo ? <img src={s.photo} alt="" /> : s.emoji}
            </button>
          ))}
        </div>
      </div>

      <div className="sp-search-row">
        <div className="sp-search">
          <span>⌕</span>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Поиск"
          />
          <span className="sp-search-ico">♡</span>
          <span className="sp-search-ico">👍</span>
          <span className="sp-search-ico">😀</span>
        </div>
        <button
          type="button"
          className="sp-close"
          onClick={() => setPanelOpen(false)}
          aria-label="Закрыть"
        >
          ✕
        </button>
      </div>

      {panelTab === "stickers" && (
        <div className="sp-body">
          <div className="sp-title">Популярные стикеры</div>
          <div className="sp-emoji-row">
            {QUICK_EMOJI.map((e) => (
              <button
                key={e}
                type="button"
                className="sp-emoji-btn"
                onClick={() =>
                  sendPayload({
                    type: "sticker",
                    text: "",
                    sticker: { emoji: e, label: "", photo: "" },
                  })
                }
              >
                {e}
              </button>
            ))}
          </div>
          <div className="sp-title">Мои стикеры</div>
          {visibleStickers.length === 0 && (
            <div className="panel-empty">
              {myStickers.length === 0
                ? "Стикеров пока нет. Нажми «＋», загрузи фото с телефона и сохрани стикер."
                : "Ничего не найдено."}
            </div>
          )}
          <div className="sp-grid">
            {visibleStickers.map((s) => (
              <div key={s.id} className="sticker-cell">
                <button
                  type="button"
                  className="sticker-btn sp-cell"
                  onClick={() => sendSticker(s)}
                  title="Отправить стикер"
                >
                  {s.photo ? (
                    <img className="sticker-photo" src={s.photo} alt="" />
                  ) : (
                    <span className="sticker-emoji">{s.emoji}</span>
                  )}
                  {s.label && <span className="sticker-label">{s.label}</span>}
                </button>
                <button
                  type="button"
                  className="sticker-del"
                  onClick={() => deleteSticker(s.id)}
                  title="Удалить стикер"
                  aria-label="Удалить стикер"
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {panelTab === "emoji" && (
        <div className="sp-body">
          <div className="sp-title">Эмодзи</div>
          <div className="emoji-grid">
            {EMOJIS.map((e) => (
              <button
                key={e}
                type="button"
                className="emoji-btn"
                onClick={() =>
                  sendPayload({
                    type: "sticker",
                    text: "",
                    sticker: { emoji: e, label: "", photo: "" },
                  })
                }
              >
                {e}
              </button>
            ))}
          </div>
        </div>
      )}

      {panelTab === "maker" && (
        <div className="sp-body">
          <div className="sp-title">Новый стикер</div>
          <div className="maker">
            <div className="maker-preview-wrap">
              <div className="maker-preview">
                {draft.photo ? (
                  <img className="sticker-photo" src={draft.photo} alt="" />
                ) : (
                  <span className="sticker-emoji">{draft.emoji || "😀"}</span>
                )}
                {draft.label && <span className="sticker-label">{draft.label}</span>}
              </div>
            </div>
            <div className="maker-form">
              <label className="btn-primary btn-small btn-file">
                {photoBusy ? "Загружаем…" : "📷 Фото с телефона"}
                <input type="file" accept="image/*" onChange={onStickerPhoto} disabled={photoBusy} hidden />
              </label>
              {draft.photo && (
                <button
                  type="button"
                  className="btn-ghost btn-small"
                  onClick={() => setDraft({ ...draft, photo: "" })}
                >
                  Убрать фото
                </button>
              )}
              <label className="field">
                <span>Эмодзи или символы</span>
                <input
                  type="text"
                  value={draft.emoji}
                  maxLength={8}
                  placeholder="😀"
                  onChange={(e) => setDraft({ ...draft, emoji: e.target.value })}
                />
              </label>
              <label className="field">
                <span>Подпись (необязательно)</span>
                <input
                  type="text"
                  value={draft.label}
                  maxLength={24}
                  placeholder="Например: Топ!"
                  onChange={(e) => setDraft({ ...draft, label: e.target.value })}
                />
              </label>
              <div className="maker-actions">
                <button type="button" className="btn-primary" onClick={saveSticker}>
                  Сохранить стикер
                </button>
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => setPanelTab("stickers")}
                >
                  Отмена
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="sp-tabs">
        <div className="sp-tabs-pill">
          <button
            type="button"
            className={"sp-tab" + (panelTab === "stickers" ? " sp-tab-active" : "")}
            onClick={() => setPanelTab("stickers")}
          >
            Стикеры
          </button>
          <button
            type="button"
            className={"sp-tab" + (panelTab === "emoji" ? " sp-tab-active" : "")}
            onClick={() => setPanelTab("emoji")}
          >
            Эмодзи
          </button>
          <button
            type="button"
            className={"sp-tab" + (panelTab === "maker" ? " sp-tab-active" : "")}
            onClick={() => setPanelTab("maker")}
          >
            GIF
          </button>
        </div>
        <button
          type="button"
          className="sp-gear"
          title="Создать стикер"
          onClick={() => setPanelTab("maker")}
        >
          ⚙
        </button>
      </div>
    </div>
  );
}
