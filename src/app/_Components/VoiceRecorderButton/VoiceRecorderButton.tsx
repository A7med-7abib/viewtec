"use client";

import React, { useEffect, useRef } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faMicrophone, faStop, faSpinner } from "@fortawesome/free-solid-svg-icons";
import { useVoice } from "@/context/VoiceContext";

interface VoiceRecorderButtonProps {
  context: string;
  fieldKey?: string;
  onTranscript: (transcript: string, transcriptionId: string | null) => void;
  className?: string;
  variant?: "icon" | "button";
  title?: string;
}

export default function VoiceRecorderButton({
  context,
  fieldKey,
  onTranscript,
  className,
  variant = "icon",
  title,
}: VoiceRecorderButtonProps) {
  const key = fieldKey ?? context;
  const { getFieldState, startRecording, stopRecording, registerLiveCallback } =
    useVoice();

  const onTranscriptRef = useRef(onTranscript);
  useEffect(() => {
    onTranscriptRef.current = onTranscript;
  }, [onTranscript]);

  useEffect(() => {
    return registerLiveCallback(key, (text, tid) => {
      onTranscriptRef.current(text, tid);
    });
  }, [key, registerLiveCallback]);

  const fieldState = getFieldState(key);
  const recording = fieldState.status === "recording";
  const processing =
    fieldState.status === "uploading" ||
    fieldState.status === "queued" ||
    fieldState.status === "processing";

  const buttonTitle = processing
    ? "Transcribing voice..."
    : recording
      ? "Stop recording & transcribe"
      : title || "Voice input";

  const handleClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (recording) {
      stopRecording(key);
    } else {
      void startRecording(key, context, (text, tid) => {
        onTranscriptRef.current(text, tid);
      });
    }
  };

  if (variant === "button") {
    return (
      <button
        type="button"
        className={className || "btn btn-sm btn-outline-success"}
        disabled={processing}
        onClick={handleClick}
        title={buttonTitle}
      >
        <FontAwesomeIcon
          icon={processing ? faSpinner : recording ? faStop : faMicrophone}
          spin={processing}
        />
        <span className="ms-1">
          {processing ? "Transcribing..." : recording ? "Stop" : "Voice"}
        </span>
      </button>
    );
  }

  return (
    <button
      type="button"
      className={className}
      disabled={processing}
      onClick={handleClick}
      title={buttonTitle}
      aria-label={buttonTitle}
      style={{
        background: "transparent",
        border: "none",
        padding: 0,
        lineHeight: 1,
        ...(recording
          ? { color: "#dc2626" }
          : processing
            ? { color: "#059669" }
            : {}),
      }}
    >
      <FontAwesomeIcon
        icon={processing ? faSpinner : recording ? faStop : faMicrophone}
        spin={processing}
      />
    </button>
  );
}
