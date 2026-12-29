import { useEffect, useState } from "react";
import AvatarContent from "./AvatarContent";

function formatDuration(sec) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

/** Экран звонка: входящий вызов и активный аудио- или видеозвонок. */
export default function CallOverlay({
  call,
  incoming,
  onAccept,
  onDecline,
  onHangUp,
  onToggleMute,
  onToggleCamera,
  onToggleScreen,
  localVideoRef,
  remoteVideoRef,
  peerAvatar,
}) {
  const [sec, setSec] = useState(0);
  const callId = call?.id;
  const status = call?.status;
  const startedAt = call?.startedAt;

  useEffect(() => {
    if (!callId || status !== "active") {
      setSec(0);
      return undefined;
    }
    setSec(0);
    const t = setInterval(() => {
      setSec(Math.max(0, Math.floor((Date.now() - (startedAt || Date.now())) / 1000)));
    }, 1000);
    return () => clearInterval(t);
  }, [callId, status, startedAt]);

  if (!call && !incoming) return null;

  if (incoming && !call) {
    return (
      <div className="call-overlay" role="dialog" aria-label="Входящий звонок">
        <div className="call-card">
          <span className="avatar avatar-xl">
            <AvatarContent value={peerAvatar} fallback="📞" />
          </span>
          <div className="call-name">{incoming.fromName || "Пользователь"}</div>
          <div className="call-state">
            {incoming.kind === "video" ? "Входящий видеозвонок" : "Входящий звонок"}
          </div>
          <div className="call-buttons">
            <button
              type="button"
              className="call-btn call-btn-end"
              onClick={onDecline}
              title="Отклонить"
              aria-label="Отклонить"
            >
              ✕
            </button>
            <button
              type="button"
              className="call-btn call-btn-accept"
              onClick={onAccept}
              title="Принять"
              aria-label="Принять"
            >
              {incoming.kind === "video" ? "🎥" : "📞"}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const video = call.kind === "video";
  let stateText = "";
  if (call.status === "calling") stateText = "Вызов…";
  else if (sec > 0) stateText = formatDuration(sec);
  else stateText = "Соединение…";

  return (
    <div className="call-overlay" role="dialog" aria-label="Звонок">
      <div className="call-stage">
        <video
          ref={remoteVideoRef}
          className={"call-remote-video" + (video ? "" : " call-remote-audio")}
          autoPlay
          playsInline
        />
        {!video && (
          <div className="call-audio-info">
            <span className="avatar avatar-xl">
              <AvatarContent value={peerAvatar} fallback="📞" />
            </span>
            <div className="call-name">{call.peerName}</div>
          </div>
        )}
        <div className="call-state call-state-top">{stateText}</div>
        {video && (
          <video
            ref={localVideoRef}
            className={"call-local-video" + (call.camOff ? " call-local-off" : "")}
            autoPlay
            playsInline
            muted
          />
        )}
        <div className="call-buttons call-buttons-bottom">
          <button
            type="button"
            className={"call-btn" + (call.muted ? " call-btn-active" : "")}
            onClick={onToggleMute}
            title={call.muted ? "Включить микрофон" : "Выключить микрофон"}
            aria-label={call.muted ? "Включить микрофон" : "Выключить микрофон"}
          >
            {call.muted ? "🔇" : "🎤"}
          </button>
          {video && (
            <button
              type="button"
              className={"call-btn" + (call.camOff ? " call-btn-active" : "")}
              onClick={onToggleCamera}
              title={call.camOff ? "Включить камеру" : "Выключить камеру"}
              aria-label={call.camOff ? "Включить камеру" : "Выключить камеру"}
            >
              {call.camOff ? "🚫" : "🎥"}
            </button>
          )}
          {onToggleScreen && (
            <button
              type="button"
              className={"call-btn" + (call.sharing ? " call-btn-active" : "")}
              onClick={onToggleScreen}
              title={call.sharing ? "Остановить показ экрана" : "Показать экран"}
              aria-label={call.sharing ? "Остановить показ экрана" : "Показать экран"}
            >
              🖥
            </button>
          )}
          <button
            type="button"
            className="call-btn call-btn-end"
            onClick={onHangUp}
            title="Завершить звонок"
            aria-label="Завершить звонок"
          >
            ✕
          </button>
        </div>
      </div>
    </div>
  );
}
