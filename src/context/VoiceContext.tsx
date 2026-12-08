"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { ApiRequestError, emitToast, voiceService } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import type { VoiceTargetType } from "@/types/api";

export type VoiceJobStatus =
  | "idle"
  | "recording"
  | "uploading"
  | "queued"
  | "processing"
  | "completed"
  | "failed";

export interface VoiceFieldState {
  status: VoiceJobStatus;
  transcriptionId: string | null;
  transcript: string | null;
  error: string | null;
}

const DEFAULT_STATE: VoiceFieldState = {
  status: "idle",
  transcriptionId: null,
  transcript: null,
  error: null,
};

const MAX_DURATION_MS = 120_000;
const MAX_BYTES = 25 * 1024 * 1024;
const SUPPORTED_MIMES = [
  "audio/webm;codecs=opus",
  "audio/mp4",
  "audio/webm",
  "audio/ogg;codecs=opus",
  "audio/ogg",
  "audio/wav",
  "audio/mpeg",
];

function resolveExtension(mime: string): string {
  const base = mime.split(";")[0].trim().toLowerCase();
  if (base.includes("mp4")) return "mp4";
  if (base.includes("m4a")) return "m4a";
  if (base.includes("ogg")) return "ogg";
  if (base.includes("wav") || base.includes("wave")) return "wav";
  if (base.includes("mpeg") || base.includes("mp3")) return "mp3";
  return "webm";
}

export type TranscriptCallback = (
  transcript: string,
  transcriptionId: string | null
) => void | Promise<void>;

interface TargetMeta {
  targetType: VoiceTargetType;
  targetField?: string;
}

interface ResolvedTarget {
  targetType: VoiceTargetType;
  targetId: number;
  targetField?: string;
}

interface ActiveSession {
  key: string;
  recorder: MediaRecorder | null;
  stream: MediaStream | null;
  chunks: Blob[];
  startTime: number;
  maxTimer: ReturnType<typeof setTimeout> | null;
  pollTimer: ReturnType<typeof setTimeout> | null;
  apiContext: string;
  liveCallbacks: Set<TranscriptCallback>;
  postSaveCallbacks: Set<TranscriptCallback>;
  saveTargetPromise: Promise<ResolvedTarget | null> | null;
}

interface ConsumePendingResult {
  hasPendingVoice: boolean;
  transcriptionId: string | null;
  resolveTargetId: (savedId: string | number) => void;
  rejectTarget: () => void;
}

interface VoiceContextValue {
  getFieldState: (fieldKey: string) => VoiceFieldState;
  startRecording: (
    fieldKey: string,
    apiContext: string,
    onTranscript: TranscriptCallback
  ) => Promise<void>;
  stopRecording: (fieldKey: string) => void;
  registerLiveCallback: (
    fieldKey: string,
    cb: TranscriptCallback
  ) => () => void;
  consumePendingForSave: (
    fieldKey: string,
    onCompletedAfterSave: TranscriptCallback,
    targetMeta?: TargetMeta
  ) => ConsumePendingResult;
  resumePendingForTargetType: (
    targetType: VoiceTargetType,
    onPendingFound: (targetId: string) => void,
    onTargetCompleted: (
      targetId: string,
      transcript: string,
      transcriptionId: string
    ) => void | Promise<void>
  ) => () => void;
  clearFieldState: (fieldKey: string) => void;
}

const VoiceContext = createContext<VoiceContextValue | undefined>(undefined);

export function VoiceProvider({ children }: { children: React.ReactNode }) {
  const { locale } = useAuth();
  const [states, setStates] = useState<Record<string, VoiceFieldState>>({});
  const sessionsRef = useRef<Map<string, ActiveSession>>(new Map());
  const statesRef = useRef<Record<string, VoiceFieldState>>({});
  const localeRef = useRef(locale);

  useEffect(() => {
    localeRef.current = locale;
  }, [locale]);

  const updateFieldState = useCallback(
    (fieldKey: string, patch: Partial<VoiceFieldState>) => {
      setStates((prev) => {
        const next = {
          ...prev,
          [fieldKey]: {
            ...(prev[fieldKey] ?? DEFAULT_STATE),
            ...patch,
          },
        };
        statesRef.current = next;
        return next;
      });
    },
    []
  );

  const getOrCreateSession = useCallback(
    (fieldKey: string, apiContext?: string): ActiveSession => {
      let s = sessionsRef.current.get(fieldKey);
      if (!s) {
        s = {
          key: fieldKey,
          recorder: null,
          stream: null,
          chunks: [],
          startTime: 0,
          maxTimer: null,
          pollTimer: null,
          apiContext: apiContext ?? fieldKey,
          liveCallbacks: new Set(),
          postSaveCallbacks: new Set(),
          saveTargetPromise: null,
        };
        sessionsRef.current.set(fieldKey, s);
      } else if (apiContext) {
        s.apiContext = apiContext;
      }
      return s;
    },
    []
  );

  const notifyTranscript = useCallback(
    async (
      session: ActiveSession,
      transcript: string,
      transcriptionId: string | null
    ) => {
      const live = Array.from(session.liveCallbacks);
      const postSave = Array.from(session.postSaveCallbacks);
      session.postSaveCallbacks.clear();

      for (const cb of live) {
        await cb(transcript, transcriptionId);
      }
      for (const cb of postSave) {
        await cb(transcript, transcriptionId);
      }
      if (session.key.includes("::saved::")) {
        sessionsRef.current.delete(session.key);
      }
    },
    []
  );

  const pollTranscription = useCallback(
    (session: ActiveSession, ulid: string) => {
      const check = async () => {
        try {
          const res = await voiceService.getStatus(ulid);
          const result = res.data;

          if (result.status === "completed") {
            const text = (result.transcript ?? "").trim();
            if (!session.key.includes("::saved::")) {
              updateFieldState(session.key, {
                status: "completed",
                transcriptionId: ulid,
                transcript: text,
                error: null,
              });
            }
            if (text) {
              await notifyTranscript(session, text, ulid);
              emitToast("success", "Voice note transcribed.");
            } else {
              if (session.key.includes("::saved::")) {
                sessionsRef.current.delete(session.key);
              }
              emitToast("info", "No speech detected in recording.");
            }
            return;
          }

          if (result.status === "failed") {
            const msg = result.error || "Voice transcription failed.";
            if (!session.key.includes("::saved::")) {
              updateFieldState(session.key, {
                status: "failed",
                error: msg,
              });
            } else {
              sessionsRef.current.delete(session.key);
            }
            session.postSaveCallbacks.clear();
            emitToast("error", msg);
            return;
          }

          if (!session.key.includes("::saved::")) {
            updateFieldState(session.key, { status: result.status });
          }
          session.pollTimer = setTimeout(() => {
            void check();
          }, 2500);
        } catch (err) {
          const msg =
            err instanceof ApiRequestError
              ? err.message
              : "Failed to check transcription status.";
          if (!session.key.includes("::saved::")) {
            updateFieldState(session.key, { status: "failed", error: msg });
          } else {
            sessionsRef.current.delete(session.key);
          }
          session.postSaveCallbacks.clear();
          emitToast("error", msg);
        }
      };

      session.pollTimer = setTimeout(() => {
        void check();
      }, 2000);
    },
    [notifyTranscript, updateFieldState]
  );

  const stopRecording = useCallback((fieldKey: string) => {
    const session = sessionsRef.current.get(fieldKey);
    if (!session) return;
    if (session.maxTimer) {
      clearTimeout(session.maxTimer);
      session.maxTimer = null;
    }
    if (session.recorder && session.recorder.state !== "inactive") {
      session.recorder.stop();
    }
  }, []);

  const startRecording = useCallback(
    async (
      fieldKey: string,
      apiContext: string,
      onTranscript: TranscriptCallback
    ) => {
      if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
        emitToast("error", "Audio recording is not supported in this browser.");
        return;
      }

      const session = getOrCreateSession(fieldKey, apiContext);
      session.liveCallbacks.add(onTranscript);
      session.saveTargetPromise = null;
      if (session.pollTimer) {
        clearTimeout(session.pollTimer);
        session.pollTimer = null;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            channelCount: 1,
            echoCancellation: true,
            noiseSuppression: true,
          },
        });
        session.stream = stream;
        const chosenMime =
          typeof MediaRecorder !== "undefined"
            ? SUPPORTED_MIMES.find((m) => MediaRecorder.isTypeSupported(m))
            : undefined;

        const recorder = chosenMime
          ? new MediaRecorder(stream, { mimeType: chosenMime })
          : new MediaRecorder(stream);

        session.chunks = [];
        session.startTime = Date.now();
        session.recorder = recorder;

        recorder.ondataavailable = (e) => {
          if (e.data.size > 0) session.chunks.push(e.data);
        };

        recorder.onstop = async () => {
          stream.getTracks().forEach((t) => t.stop());
          session.stream = null;
          session.recorder = null;

          const durationMs = Date.now() - session.startTime;
          const actualMime = recorder.mimeType || chosenMime || "audio/webm";
          const cleanMime =
            actualMime.split(";")[0].trim().replace(/^video\//i, "audio/") || "audio/webm";
          const blob = new Blob(session.chunks, { type: cleanMime });

          if (blob.size === 0) {
            if (!session.key.includes("::saved::")) {
              updateFieldState(session.key, { status: "idle", error: null });
            } else {
              sessionsRef.current.delete(session.key);
            }
            session.postSaveCallbacks.clear();
            emitToast("warning", "No audio recorded.");
            return;
          }
          if (blob.size > MAX_BYTES) {
            if (!session.key.includes("::saved::")) {
              updateFieldState(session.key, {
                status: "failed",
                error: "Recording exceeds 25 MB limit.",
              });
            } else {
              sessionsRef.current.delete(session.key);
            }
            session.postSaveCallbacks.clear();
            emitToast("error", "Recording exceeds 25 MB limit.");
            return;
          }

          if (!session.key.includes("::saved::")) {
            updateFieldState(session.key, {
              status: "uploading",
              transcriptionId: null,
              transcript: null,
              error: null,
            });
          }

          // If user clicked Save while still recording, wait for POST/PUT to return
          // the saved target_id so POST /voice/transcriptions links them atomically.
          const resolvedTarget = session.saveTargetPromise
            ? await session.saveTargetPromise
            : null;

          try {
            const ext = resolveExtension(actualMime);
            const res = await voiceService.transcribe({
              audio: blob,
              filename: `voice-note.${ext}`,
              context: session.apiContext,
              language: localeRef.current === "ar" ? "ar" : "en",
              duration_ms: durationMs,
              ...(resolvedTarget
                ? {
                    target_type: resolvedTarget.targetType,
                    target_id: resolvedTarget.targetId,
                    target_field: resolvedTarget.targetField,
                  }
                : {}),
            });

            const created = res.data;
            if (created.status === "completed") {
              const text = (created.transcript ?? "").trim();
              if (!session.key.includes("::saved::")) {
                updateFieldState(session.key, {
                  status: "completed",
                  transcriptionId: created.id,
                  transcript: text,
                  error: null,
                });
              }
              if (text) {
                await notifyTranscript(session, text, created.id);
                emitToast("success", "Voice note transcribed.");
              } else if (session.key.includes("::saved::")) {
                sessionsRef.current.delete(session.key);
              }
              return;
            }

            if (created.status === "failed") {
              const msg = created.error || "Voice transcription failed.";
              if (!session.key.includes("::saved::")) {
                updateFieldState(session.key, {
                  status: "failed",
                  transcriptionId: created.id,
                  error: msg,
                });
              } else {
                sessionsRef.current.delete(session.key);
              }
              session.postSaveCallbacks.clear();
              emitToast("error", msg);
              return;
            }

            if (!session.key.includes("::saved::")) {
              updateFieldState(session.key, {
                status: created.status,
                transcriptionId: created.id,
              });
            }
            pollTranscription(session, created.id);
          } catch (err) {
            const msg =
              err instanceof ApiRequestError
                ? err.message
                : "Failed to upload voice recording.";
            if (!session.key.includes("::saved::")) {
              updateFieldState(session.key, { status: "failed", error: msg });
            } else {
              sessionsRef.current.delete(session.key);
            }
            session.postSaveCallbacks.clear();
            emitToast("error", msg);
          }
        };

        recorder.start();
        updateFieldState(fieldKey, {
          status: "recording",
          transcriptionId: null,
          transcript: null,
          error: null,
        });
        session.maxTimer = setTimeout(() => stopRecording(fieldKey), MAX_DURATION_MS);
      } catch {
        emitToast("error", "Microphone permission denied or unavailable.");
      }
    },
    [
      getOrCreateSession,
      notifyTranscript,
      pollTranscription,
      stopRecording,
      updateFieldState,
    ]
  );

  const registerLiveCallback = useCallback(
    (fieldKey: string, cb: TranscriptCallback) => {
      const session = getOrCreateSession(fieldKey);
      session.liveCallbacks.add(cb);
      return () => {
        session.liveCallbacks.delete(cb);
      };
    },
    [getOrCreateSession]
  );

  const consumePendingForSave = useCallback(
    (
      fieldKey: string,
      onCompletedAfterSave: TranscriptCallback,
      targetMeta?: TargetMeta
    ): ConsumePendingResult => {
      const noop = {
        resolveTargetId: () => {},
        rejectTarget: () => {},
      };
      const st = statesRef.current[fieldKey];
      const session = sessionsRef.current.get(fieldKey);

      if (!st || !session) {
        return { hasPendingVoice: false, transcriptionId: null, ...noop };
      }

      const isPending =
        st.status === "recording" ||
        st.status === "uploading" ||
        st.status === "queued" ||
        st.status === "processing";

      if (!isPending) {
        const tid = st.status === "completed" ? st.transcriptionId : null;
        return { hasPendingVoice: false, transcriptionId: tid, ...noop };
      }

      const wasRecording = st.status === "recording";
      const detachedKey = `${fieldKey}::saved::${Date.now()}-${Math.random()
        .toString(36)
        .slice(2, 6)}`;

      let resolveTargetFn: (val: ResolvedTarget | null) => void = () => {};
      if (wasRecording && targetMeta) {
        session.saveTargetPromise = new Promise<ResolvedTarget | null>((resolve) => {
          resolveTargetFn = resolve;
        });
      }

      sessionsRef.current.delete(fieldKey);
      session.key = detachedKey;
      session.liveCallbacks.clear();
      session.postSaveCallbacks.add(onCompletedAfterSave);
      sessionsRef.current.set(detachedKey, session);

      setStates((prev) => {
        const copy = { ...prev };
        delete copy[fieldKey];
        statesRef.current = copy;
        return copy;
      });

      if (wasRecording) {
        if (session.maxTimer) {
          clearTimeout(session.maxTimer);
          session.maxTimer = null;
        }
        if (session.recorder && session.recorder.state !== "inactive") {
          session.recorder.stop();
        }
      }

      return {
        hasPendingVoice: true,
        transcriptionId: st.transcriptionId,
        resolveTargetId: (savedId: string | number) => {
          const numericId = Number(savedId);
          if (targetMeta && numericId > 0) {
            resolveTargetFn({
              targetType: targetMeta.targetType,
              targetId: numericId,
              targetField: targetMeta.targetField ?? "notes",
            });
          } else {
            resolveTargetFn(null);
          }
        },
        rejectTarget: () => {
          resolveTargetFn(null);
        },
      };
    },
    []
  );

  const resumePendingForTargetType = useCallback(
    (
      targetType: VoiceTargetType,
      onPendingFound: (targetId: string) => void,
      onTargetCompleted: (
        targetId: string,
        transcript: string,
        transcriptionId: string
      ) => void | Promise<void>
    ) => {
      let active = true;
      const timers: Array<ReturnType<typeof setTimeout>> = [];

      const pollSingle = (ulid: string, targetId: string) => {
        const check = async () => {
          if (!active) return;
          try {
            const res = await voiceService.getStatus(ulid);
            const job = res.data;
            if (!active) return;

            if (job.status === "completed") {
              const text = (job.transcript ?? "").trim();
              if (text) {
                await onTargetCompleted(targetId, text, ulid);
                emitToast("success", "Voice note transcribed.");
              }
              return;
            }
            if (job.status === "failed") {
              emitToast("error", job.error || "Voice transcription failed.");
              return;
            }
            const t = setTimeout(() => void check(), 2500);
            timers.push(t);
          } catch {
            // Stop silently on unmount or auth error
          }
        };
        const t = setTimeout(() => void check(), 2000);
        timers.push(t);
      };

      Promise.all([
        voiceService.list({ target_type: targetType, status: "queued", per_page: 25 }),
        voiceService.list({
          target_type: targetType,
          status: "processing",
          per_page: 25,
        }),
      ])
        .then(([qRes, pRes]) => {
          if (!active) return;
          const jobs = [...(qRes.data ?? []), ...(pRes.data ?? [])];
          for (const job of jobs) {
            if (job.target_id) {
              const tid = String(job.target_id);
              onPendingFound(tid);
              pollSingle(job.id, tid);
            }
          }
        })
        .catch(() => {
          // Non-fatal if endpoint unavailable
        });

      return () => {
        active = false;
        timers.forEach((t) => clearTimeout(t));
      };
    },
    []
  );

  const clearFieldState = useCallback((fieldKey: string) => {
    const session = sessionsRef.current.get(fieldKey);
    if (session?.maxTimer) clearTimeout(session.maxTimer);
    if (session?.pollTimer) clearTimeout(session.pollTimer);
    if (session?.stream) {
      session.stream.getTracks().forEach((t) => t.stop());
    }
    sessionsRef.current.delete(fieldKey);
    setStates((prev) => {
      const copy = { ...prev };
      delete copy[fieldKey];
      statesRef.current = copy;
      return copy;
    });
  }, []);

  const getFieldState = useCallback(
    (fieldKey: string) => states[fieldKey] ?? DEFAULT_STATE,
    [states]
  );

  useEffect(() => {
    const sessions = sessionsRef.current;
    return () => {
      sessions.forEach((s) => {
        if (s.maxTimer) clearTimeout(s.maxTimer);
        if (s.pollTimer) clearTimeout(s.pollTimer);
        if (s.stream) s.stream.getTracks().forEach((t) => t.stop());
      });
    };
  }, []);

  return (
    <VoiceContext.Provider
      value={{
        getFieldState,
        startRecording,
        stopRecording,
        registerLiveCallback,
        consumePendingForSave,
        resumePendingForTargetType,
        clearFieldState,
      }}
    >
      {children}
    </VoiceContext.Provider>
  );
}

export function useVoice(): VoiceContextValue {
  const ctx = useContext(VoiceContext);
  if (!ctx) {
    throw new Error("useVoice must be used within a VoiceProvider");
  }
  return ctx;
}
