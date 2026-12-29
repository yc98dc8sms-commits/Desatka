import { useCallback, useEffect, useRef, useState } from "react";

/** Читает файл или blob как data URL. */
export function readAsDataURL(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(reader.error || new Error("read"));
    reader.readAsDataURL(blob);
  });
}

/**
 * Запись голосового сообщения через MediaRecorder.
 * start() начинает запись, stop() возвращает { dataUrl, mime, duration } или null.
 */
export default function useRecorder() {
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState("");
  const mediaRef = useRef(null);
  const chunksRef = useRef([]);
  const streamRef = useRef(null);
  const timerRef = useRef(null);
  const stopRef = useRef(null);
  const cancelRef = useRef(false);
  const secondsRef = useRef(0);

  const cleanup = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    mediaRef.current = null;
    setRecording(false);
  }, []);

  const start = useCallback(async () => {
    setError("");
    if (recording) return false;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setError("Запись голоса не поддерживается в этом браузере.");
      return false;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const mr = new MediaRecorder(stream);
      chunksRef.current = [];
      cancelRef.current = false;
      mr.ondataavailable = (e) => {
        if (e.data && e.data.size) chunksRef.current.push(e.data);
      };
      mr.onstop = async () => {
        const cancelled = cancelRef.current;
        const chunks = chunksRef.current;
        const mime = mr.mimeType || "audio/webm";
        const duration = secondsRef.current;
        const resolve = stopRef.current;
        stopRef.current = null;
        cleanup();
        if (cancelled || !resolve) return;
        try {
          const blob = new Blob(chunks, { type: mime });
          if (blob.size < 800) {
            resolve(null);
            return;
          }
          const dataUrl = await readAsDataURL(blob);
          resolve({ dataUrl, mime, duration });
        } catch {
          resolve(null);
        }
      };
      mediaRef.current = mr;
      secondsRef.current = 0;
      setSeconds(0);
      setRecording(true);
      mr.start();
      timerRef.current = setInterval(() => {
        secondsRef.current += 1;
        setSeconds(secondsRef.current);
      }, 1000);
      return true;
    } catch (err) {
      cleanup();
      if (err?.name === "NotAllowedError" || err?.name === "SecurityError") {
        setError("Разреши доступ к микрофону.");
      } else if (err?.name === "NotFoundError") {
        setError("Микрофон не найден.");
      } else {
        setError("Не удалось начать запись: " + (err?.message || "ошибка"));
      }
      return false;
    }
  }, [cleanup, recording]);

  const stop = useCallback(
    () =>
      new Promise((resolve) => {
        const mr = mediaRef.current;
        if (!mr || mr.state === "inactive") {
          resolve(null);
          return;
        }
        stopRef.current = resolve;
        cancelRef.current = false;
        try {
          mr.stop();
        } catch {
          cleanup();
          resolve(null);
        }
      }),
    [cleanup]
  );

  const cancel = useCallback(() => {
    const mr = mediaRef.current;
    cancelRef.current = true;
    stopRef.current = null;
    if (mr && mr.state !== "inactive") {
      try {
        mr.stop();
      } catch {
        cleanup();
      }
    } else {
      cleanup();
    }
  }, [cleanup]);

  useEffect(
    () => () => {
      cancelRef.current = true;
      if (timerRef.current) clearInterval(timerRef.current);
      if (streamRef.current) streamRef.current.getTracks().forEach((t) => t.stop());
      if (mediaRef.current && mediaRef.current.state !== "inactive") {
        try {
          mediaRef.current.stop();
        } catch {
          // ignore
        }
      }
    },
    []
  );

  return {
    recording,
    seconds,
    error,
    start,
    stop,
    cancel,
    clearError: () => setError(""),
  };
}
