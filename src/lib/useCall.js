import { useCallback, useEffect, useRef, useState } from "react";
import { ref, onValue, push, set, update, remove, get } from "firebase/database";
import { db } from "../firebase";

// TURN можно подключить через переменные окружения Vite при сборке:
// VITE_TURN_URL (адреса через запятую), VITE_TURN_USER, VITE_TURN_CREDENTIAL.
const TURN_URL = import.meta.env.VITE_TURN_URL || "";
const TURN_USER = import.meta.env.VITE_TURN_USER || "";
const TURN_CRED = import.meta.env.VITE_TURN_CREDENTIAL || "";

const ICE_SERVERS = [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:stun.cloudflare.com:3478" },
  ...(TURN_URL
    ? [
        {
          urls: TURN_URL.split(",").map((s) => s.trim()).filter(Boolean),
          username: TURN_USER,
          credential: TURN_CRED,
        },
      ]
    : []),
];

const RING_TIMEOUT = 45000;

/**
 * Аудио- и видеозвонки внутри чата.
 * Сигнализация идет через Realtime Database: rtc/<chatId>.
 * Голос и видео идут напрямую между устройствами (WebRTC).
 */
export default function useCall({ chatId, uid, name, canCall, peerName }) {
  const [call, setCall] = useState(null);
  const [incoming, setIncoming] = useState(null);
  const [error, setError] = useState("");

  const callRef = useRef(null);
  const incomingRef = useRef(null);
  const pcRef = useRef(null);
  const streamRef = useRef(null);
  const screenStreamRef = useRef(null);
  const remoteStreamRef = useRef(null);
  const callIdRef = useRef(null);
  const readyRef = useRef(false);
  const localQueueRef = useRef([]);
  const pendingRemoteRef = useRef([]);
  const seenCandRef = useRef(new Set());
  const timeoutRef = useRef(null);
  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);

  const setCallSafe = useCallback((c) => {
    callRef.current = c;
    setCall(c);
  }, []);

  const setIncomingSafe = useCallback((i) => {
    incomingRef.current = i;
    setIncoming(i);
  }, []);

  const cleanup = useCallback(() => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (pcRef.current) {
      try {
        pcRef.current.close();
      } catch {
        // ignore
      }
      pcRef.current = null;
    }
    remoteStreamRef.current = null;
    callIdRef.current = null;
    readyRef.current = false;
    localQueueRef.current = [];
    pendingRemoteRef.current = [];
    seenCandRef.current = new Set();
    if (localVideoRef.current) localVideoRef.current.srcObject = null;
    if (remoteVideoRef.current) remoteVideoRef.current.srcObject = null;
  }, []);

  const resetLocal = useCallback(() => {
    cleanup();
    setIncomingSafe(null);
    setCallSafe(null);
  }, [cleanup, setCallSafe, setIncomingSafe]);

  const removeNode = useCallback(() => {
    if (!chatId) return Promise.resolve();
    return remove(ref(db, `rtc/${chatId}`)).catch(() => {});
  }, [chatId]);

  const hangUp = useCallback(() => {
    resetLocal();
    removeNode();
  }, [resetLocal, removeNode]);

  const sendCandidate = useCallback(
    (cand) => {
      if (!chatId || !callIdRef.current || !cand) return;
      push(ref(db, `rtc/${chatId}/candidates`), {
        from: uid,
        callId: callIdRef.current,
        cand,
      }).catch(() => {});
    },
    [chatId, uid]
  );

  const applyRemoteCandidate = useCallback(
    (key, v) => {
      if (!v || !v.cand || v.from === uid) return;
      if (seenCandRef.current.has(key)) return;
      if (!callIdRef.current || (v.callId && v.callId !== callIdRef.current)) return;
      seenCandRef.current.add(key);
      const pc = pcRef.current;
      if (!pc) return;
      if (pc.remoteDescription && pc.remoteDescription.type) {
        pc.addIceCandidate(v.cand).catch(() => {});
      } else {
        pendingRemoteRef.current.push({ key, cand: v.cand });
      }
    },
    [uid]
  );

  const createPeer = useCallback(() => {
    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    pc.onicecandidate = (e) => {
      if (!e.candidate) return;
      const cand = e.candidate.toJSON ? e.candidate.toJSON() : e.candidate;
      if (readyRef.current) sendCandidate(cand);
      else localQueueRef.current.push(cand);
    };
    pc.ontrack = (e) => {
      const stream = e.streams && e.streams[0];
      if (!stream) return;
      remoteStreamRef.current = stream;
      if (remoteVideoRef.current) remoteVideoRef.current.srcObject = stream;
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState !== "failed") return;
      if (!callRef.current) return;
      resetLocal();
      removeNode();
      setError("Не удалось соединиться. Попробуй ещё раз.");
    };
    pcRef.current = pc;
    return pc;
  }, [removeNode, resetLocal, sendCandidate]);

  const mediaError = (err, prefix) => {
    setIncomingSafe(null);
    if (err && (err.name === "NotAllowedError" || err.name === "SecurityError")) {
      setError("Разреши доступ к камере и микрофону.");
    } else if (err && err.name === "NotFoundError") {
      setError("Камера или микрофон не найдены.");
    } else if (err && err.name === "NotReadableError") {
      setError("Камера или микрофон заняты другим приложением.");
    } else {
      setError(prefix + (err?.message || "ошибка"));
    }
  };

  const startCall = useCallback(
    async (kind) => {
      if (!canCall || callRef.current || incomingRef.current) return;
      setError("");
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: kind === "video",
        });
        streamRef.current = stream;
        if (localVideoRef.current) localVideoRef.current.srcObject = stream;

        const id = `${uid}_${Date.now()}`;
        callIdRef.current = id;
        readyRef.current = false;
        localQueueRef.current = [];
        pendingRemoteRef.current = [];
        seenCandRef.current = new Set();

        await removeNode();
        const pc = createPeer();
        stream.getTracks().forEach((t) => pc.addTrack(t, stream));
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);

        await set(ref(db, `rtc/${chatId}`), {
          call: {
            id,
            from: uid,
            fromName: name || "Пользователь",
            kind,
            sdp: offer.sdp,
            state: "ringing",
            at: Date.now(),
          },
        });

        readyRef.current = true;
        localQueueRef.current.forEach((cand) => sendCandidate(cand));
        localQueueRef.current = [];

        setCallSafe({
          id,
          kind,
          peerName: peerName || "Собеседник",
          status: "calling",
          startedAt: 0,
          muted: false,
          camOff: false,
        });

        timeoutRef.current = setTimeout(() => {
          if (callRef.current && callRef.current.status === "calling") {
            hangUp();
            setError("Нет ответа.");
          }
        }, RING_TIMEOUT);
      } catch (err) {
        cleanup();
        setCallSafe(null);
        mediaError(err, "Не удалось начать звонок: ");
      }
    },
    [canCall, chatId, cleanup, createPeer, hangUp, name, peerName, removeNode, sendCandidate, setCallSafe, uid]
  );

  const acceptCall = useCallback(async () => {
    const inc = incomingRef.current;
    if (!inc || callRef.current) return;
    setError("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: inc.kind === "video",
      });
      streamRef.current = stream;
      if (localVideoRef.current) localVideoRef.current.srcObject = stream;

      callIdRef.current = inc.id;
      readyRef.current = false;
      localQueueRef.current = [];
      pendingRemoteRef.current = [];
      seenCandRef.current = new Set();

      const snap = await get(ref(db, `rtc/${chatId}/call`));
      const c = snap.val();
      if (!c || c.id !== inc.id || !c.sdp) {
        cleanup();
        setIncomingSafe(null);
        return;
      }

      const pc = createPeer();
      stream.getTracks().forEach((t) => pc.addTrack(t, stream));
      await pc.setRemoteDescription({ type: "offer", sdp: c.sdp });
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);

      setIncomingSafe(null);
      setCallSafe({
        id: inc.id,
        kind: inc.kind,
        peerName: c.fromName || inc.fromName || "Собеседник",
        status: "active",
        startedAt: Date.now(),
        muted: false,
        camOff: false,
      });

      await update(ref(db, `rtc/${chatId}/call`), {
        answer: answer.sdp,
        answerFrom: uid,
        state: "active",
        acceptedAt: Date.now(),
      });

      readyRef.current = true;
      localQueueRef.current.forEach((cand) => sendCandidate(cand));
      localQueueRef.current = [];

      pendingRemoteRef.current.forEach(({ cand }) => pc.addIceCandidate(cand).catch(() => {}));
      pendingRemoteRef.current = [];

      // Кандидаты, которые пришли до принятия звонка.
      const cs = await get(ref(db, `rtc/${chatId}/candidates`));
      const cands = cs.val() || {};
      Object.entries(cands).forEach(([k, v]) => applyRemoteCandidate(k, v));
    } catch (err) {
      cleanup();
      setCallSafe(null);
      removeNode();
      mediaError(err, "Не удалось принять звонок: ");
    }
  }, [
    applyRemoteCandidate,
    chatId,
    cleanup,
    createPeer,
    removeNode,
    sendCandidate,
    setCallSafe,
    setIncomingSafe,
    uid,
  ]);

  const toggleMute = useCallback(() => {
    const stream = streamRef.current;
    if (!stream || !callRef.current) return;
    const next = !callRef.current.muted;
    stream.getAudioTracks().forEach((t) => {
      t.enabled = !next;
    });
    setCallSafe({ ...callRef.current, muted: next });
  }, [setCallSafe]);

  const toggleCamera = useCallback(() => {
    const stream = streamRef.current;
    if (!stream || !callRef.current) return;
    const next = !callRef.current.camOff;
    stream.getVideoTracks().forEach((t) => {
      t.enabled = !next;
    });
    setCallSafe({ ...callRef.current, camOff: next });
  }, [setCallSafe]);

  const stopScreenShare = useCallback(() => {
    const pc = pcRef.current;
    const ss = screenStreamRef.current;
    screenStreamRef.current = null;
    if (pc) {
      const camTrack = streamRef.current ? streamRef.current.getVideoTracks()[0] || null : null;
      pc.getSenders().forEach((s) => {
        const isVideo = (s.track && s.track.kind === "video") || s.track === null;
        if (!isVideo) return;
        if (camTrack) {
          s.replaceTrack(camTrack).catch(() => {});
        } else {
          try {
            pc.removeTrack(s);
          } catch {
            // ignore
          }
        }
      });
    }
    if (ss) ss.getTracks().forEach((t) => t.stop());
    if (callRef.current) setCallSafe({ ...callRef.current, sharing: false });
  }, [setCallSafe]);

  const startScreenShare = useCallback(async () => {
    const pc = pcRef.current;
    if (!pc || !callRef.current) return;
    if (!navigator.mediaDevices?.getDisplayMedia) {
      setError("Демонстрация экрана не поддерживается на этом устройстве.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true });
      const track = stream.getVideoTracks()[0];
      if (!track) return;
      screenStreamRef.current = stream;
      const sender = pc.getSenders().find((s) => s.track && s.track.kind === "video");
      if (sender) await sender.replaceTrack(track);
      else pc.addTrack(track, stream);
      track.onended = () => stopScreenShare();
      setCallSafe({ ...callRef.current, sharing: true });
    } catch (err) {
      if (err && err.name !== "NotAllowedError") {
        setError("Не удалось показать экран: " + (err.message || "ошибка"));
      }
    }
  }, [setCallSafe, stopScreenShare]);

  const toggleScreen = useCallback(() => {
    if (callRef.current && callRef.current.sharing) stopScreenShare();
    else startScreenShare();
  }, [startScreenShare, stopScreenShare]);

  // Подписка на сигнализицию звонка этого чата.
  useEffect(() => {
    if (!chatId || !canCall) return undefined;

    const unsubCall = onValue(
      ref(db, `rtc/${chatId}/call`),
      (snap) => {
        const c = snap.val();
        const active = callRef.current;
        const inc = incomingRef.current;

        if (!c) {
          if (active || inc) resetLocal();
          return;
        }
        if (c.from !== uid) {
          if (inc && inc.id === c.id) {
            if (c.state !== "ringing") setIncomingSafe(null);
            return;
          }
          if (c.state !== "ringing") return;
          if (active) return;
          if (Date.now() - (c.at || 0) > 60000) return;
          setIncomingSafe({
            id: c.id,
            kind: c.kind === "video" ? "video" : "audio",
            fromName: c.fromName || "Пользователь",
            from: c.from,
          });
          return;
        }
        // Я звонящий: жду ответ.
        if (!active || c.id !== active.id) return;
        if (active.status !== "calling") return;
        if (!c.answer || !c.answerFrom || c.answerFrom === uid) return;
        const pc = pcRef.current;
        if (!pc || pc.currentRemoteDescription) return;
        pc.setRemoteDescription({ type: "answer", sdp: c.answer })
          .then(() => {
            if (!callRef.current) return;
            setCallSafe({
              ...callRef.current,
              status: "active",
              startedAt: callRef.current.startedAt || Date.now(),
            });
            pendingRemoteRef.current.forEach(({ cand }) => pc.addIceCandidate(cand).catch(() => {}));
            pendingRemoteRef.current = [];
          })
          .catch(() => {
            resetLocal();
            removeNode();
            setError("Не удалось соединиться. Попробуй ещё раз.");
          });
      },
      () => {}
    );

    const unsubCand = onValue(
      ref(db, `rtc/${chatId}/candidates`),
      (snap) => {
        const all = snap.val() || {};
        Object.entries(all).forEach(([k, v]) => applyRemoteCandidate(k, v));
      },
      () => {}
    );

    return () => {
      unsubCall();
      unsubCand();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chatId, canCall, uid]);

  // Если чат закрыли или сменили во время звонка — завершить звонок.
  useEffect(() => {
    return () => {
      if (callRef.current || incomingRef.current) {
        cleanup();
        callRef.current = null;
        incomingRef.current = null;
        remove(ref(db, `rtc/${chatId}`)).catch(() => {});
      }
    };
  }, [chatId, cleanup]);

  // Привязать потоки к видео-элементам после их появления.
  useEffect(() => {
    if (localVideoRef.current && streamRef.current) {
      localVideoRef.current.srcObject = streamRef.current;
    }
    if (remoteVideoRef.current && remoteStreamRef.current) {
      remoteVideoRef.current.srcObject = remoteStreamRef.current;
    }
  }, [call?.id, call?.status, incoming?.id]);

  return {
    call,
    incoming,
    error,
    startCall,
    acceptCall,
    hangUp,
    toggleMute,
    toggleCamera,
    toggleScreen,
    localVideoRef,
    remoteVideoRef,
  };
}
