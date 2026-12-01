"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faMicrophone, faStop, faSpinner } from "@fortawesome/free-solid-svg-icons";
import { ApiRequestError, emitToast, voiceService } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";

interface VoiceRecorderButtonProps {
  context: string;
  onTranscript: (transcript: string) => void;
  className?: string;
}

const MAX_DURATION_MS = 120_000;
const MAX_BYTES = 25 * 1024 * 1024;
const SUPPORTED_MIMES = [
  "audio/webm",
  "audio/mp4",
  "audio/m4a",
  "audio/wav",
  "audio/mpeg",
  "audio/ogg",
];

export default function VoiceRecorderButton({
  context,
  onTranscript,
  className = "btn btn-sm btn-outline-success",
}: VoiceRecorderButtonProps) {
  const { lookups, locale } = useAuth();
  const [recording, setRecording] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const startTimeRef = useRef<number>(0);
  const maxTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (maxTimerRef.current) clearTimeout(maxTimerRef.current);
      if (pollTimerRef.current) clearTimeout(pollTimerRef.current);
    };
  }, []);

  const pollTranscription = useCallback(
    (initialUlid: string) => {
      const check = async (ulid: string) => {
        try {
          const res = await voiceService.getStatus(ulid);
          const result = res.data;
          if (result.status === "completed") {
            setProcessing(false);
            if (result.transcript) {
              onTranscript(result.transcript);
            }
            return;
          }
          if (result.status === "failed") {
            setProcessing(false);
            const msg = result.error || "Voice transcription failed.";
            setError(msg);
            emitToast("error", msg);
            return;
          }
          pollTimerRef.current = setTimeout(() => {
            void check(ulid);
          }, 2500);
        } catch (err) {
          setProcessing(false);
          const msg =
            err instanceof ApiRequestError
              ? err.message
              : "Failed to check transcription status.";
          setError(msg);
        }
      };
      void check(initialUlid);
    },
    [onTranscript]
  );

  const stopRecording = useCallback(() => {
    if (maxTimerRef.current) {
      clearTimeout(maxTimerRef.current);
      maxTimerRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    }
    setRecording(false);
  }, []);

  const startRecording = async () => {
    setError(null);
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setError("Audio recording is not supported in this browser.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType =
        SUPPORTED_MIMES.find((m) => MediaRecorder.isTypeSupported(m)) ?? "audio/webm";
      const recorder = new MediaRecorder(stream, { mimeType });
      chunksRef.current = [];
      startTimeRef.current = Date.now();

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const durationMs = Date.now() - startTimeRef.current;
        const blob = new Blob(chunksRef.current, { type: mimeType });

        if (blob.size > MAX_BYTES) {
          setError("Recording exceeds 25 MB limit.");
          return;
        }

        setProcessing(true);
        try {
          const ext = mimeType.split("/")[1] || "webm";
          const res = await voiceService.transcribe({
            audio: blob,
            filename: `voice-note.${ext}`,
            context,
            language: locale === "ar" ? "ar" : "en",
            duration_ms: durationMs,
          });
          pollTimerRef.current = setTimeout(() => {
            void pollTranscription(res.data.id);
          }, 2500);
        } catch (err) {
          setProcessing(false);
          setError(
            err instanceof ApiRequestError
              ? err.message
              : "Failed to upload audio."
          );
        }
      };

      recorderRef.current = recorder;
      recorder.start();
      setRecording(true);
      maxTimerRef.current = setTimeout(stopRecording, MAX_DURATION_MS);
    } catch {
      setError("Microphone permission denied or unavailable.");
    }
  };

  if (lookups?.features?.voice !== true) {
    return null;
  }

  return (
    <div className="d-inline-flex align-items-center gap-2">
      <button
        type="button"
        className={className}
        disabled={processing}
        onClick={recording ? stopRecording : () => void startRecording()}
        title={recording ? "Stop recording" : "Record voice note"}
      >
        <FontAwesomeIcon
          icon={processing ? faSpinner : recording ? faStop : faMicrophone}
          spin={processing}
        />
        <span className="ms-1">
          {processing ? "Transcribing..." : recording ? "Stop" : "Voice"}
        </span>
      </button>
      {error && <span className="text-danger small">{error}</span>}
    </div>
  );
}
