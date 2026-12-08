"use client";

import React, { useEffect, useRef, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faMapPin, faSpinner } from "@fortawesome/free-solid-svg-icons";
import { ApiRequestError, placesService } from "@/lib/api";

export interface ResolvedPlace {
  google_place_id?: string | null;
  name?: string | null;
  venue?: string | null;
  address?: string | null;
  phone?: string | null;
  lat?: number | null;
  lng?: number | null;
  map_url?: string | null;
  governorate_id?: number | null;
  governorate_name?: string | null;
  city?: string | null;
  type?: string | null;
}

interface MapLocationPickerProps {
  value: string;
  onChange: (value: string) => void;
  onResolved: (place: ResolvedPlace) => void;
  /** Server-side validation error (e.g. duplicate location) to show under the field */
  error?: string | null;
  onClearError?: () => void;
  inputClassName?: string;
  buttonClassName?: string;
  wrapperClassName?: string;
  helperClassName?: string;
  placeholder?: string;
}

const LOOKS_LIKE_MAP_INPUT =
  /^(https?:\/\/)?((www\.)?google\.[a-z.]+\/maps|maps\.google\.|maps\.app\.goo\.gl|goo\.gl\/maps)|^-?\d+(\.\d+)?\s*,\s*-?\d+(\.\d+)?$/i;

export default function MapLocationPicker({
  value,
  onChange,
  onResolved,
  error,
  onClearError,
  inputClassName,
  buttonClassName,
  wrapperClassName,
  helperClassName,
  placeholder = "Paste a Google Maps link, coordinates, or search for a place",
}: MapLocationPickerProps) {
  const [resolving, setResolving] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const lastResolvedRef = useRef<string>("");
  const onResolvedRef = useRef(onResolved);

  useEffect(() => {
    onResolvedRef.current = onResolved;
  }, [onResolved]);

  const resolveNow = async (input: string) => {
    const trimmed = input.trim();
    if (!trimmed || trimmed === lastResolvedRef.current) return;
    lastResolvedRef.current = trimmed;
    setResolving(true);
    setLocalError(null);
    try {
      const res = await placesService.resolve(trimmed);
      const data = (res.data ?? {}) as ResolvedPlace;
      onResolvedRef.current(data);
    } catch (err) {
      lastResolvedRef.current = "";
      setLocalError(
        err instanceof ApiRequestError
          ? err.errors?.input?.[0] ?? err.message
          : "Could not resolve this location."
      );
    } finally {
      setResolving(false);
    }
  };

  // Debounced auto-resolve when a Maps URL / coordinates are pasted
  useEffect(() => {
    const trimmed = value.trim();
    if (!trimmed || !LOOKS_LIKE_MAP_INPUT.test(trimmed)) return;
    const timer = setTimeout(() => {
      void resolveNow(trimmed);
    }, 600);
    return () => clearTimeout(timer);
  }, [value]);

  const shownError = error || localError;

  return (
    <div>
      <div className={wrapperClassName}>
        <input
          type="text"
          className={inputClassName}
          placeholder={placeholder}
          value={value}
          onChange={(e) => {
            onChange(e.target.value);
            setLocalError(null);
            onClearError?.();
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              void resolveNow(value);
            }
          }}
          style={shownError ? { borderColor: "#dc2626" } : undefined}
        />
        <button
          type="button"
          className={buttonClassName}
          title="Resolve location from Google Maps"
          onClick={() => void resolveNow(value)}
          disabled={resolving || !value.trim()}
        >
          <FontAwesomeIcon icon={resolving ? faSpinner : faMapPin} spin={resolving} />
        </button>
      </div>
      {shownError ? (
        <span
          className={helperClassName}
          style={{ color: "#dc2626", display: "block", marginTop: 4, fontSize: 12 }}
        >
          {shownError}
        </span>
      ) : (
        <span className={helperClassName} style={{ display: "block", marginTop: 4 }}>
          Paste a Google Maps link or coordinates — the details are filled in automatically.
        </span>
      )}
    </div>
  );
}
