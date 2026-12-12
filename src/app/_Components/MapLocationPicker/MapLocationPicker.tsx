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
  const [searchResults, setSearchResults] = useState<Array<Record<string, unknown>>>([]);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const lastResolvedRef = useRef<string>("");
  const inputRef = useRef<HTMLInputElement | null>(null);
  const onResolvedRef = useRef(onResolved);

  useEffect(() => {
    onResolvedRef.current = onResolved;
  }, [onResolved]);

  const resolveNow = async (input: string, force = false) => {
    const trimmed = input.trim();
    if (!trimmed) return;
    if (!force && trimmed === lastResolvedRef.current) return;
    lastResolvedRef.current = trimmed;
    setResolving(true);
    setLocalError(null);
    setDropdownOpen(false);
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

  const searchPlaces = async (query: string) => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setSearchResults([]);
      setDropdownOpen(false);
      return;
    }
    setResolving(true);
    setLocalError(null);
    try {
      const res = await placesService.search(trimmed);
      const list = Array.isArray(res.data) ? res.data : [];
      setSearchResults(list);
      setDropdownOpen(list.length > 0);
      if (list.length === 0) {
        await resolveNow(trimmed, true);
      }
    } catch {
      await resolveNow(trimmed, true);
    } finally {
      setResolving(false);
    }
  };

  const handleSelectSearchResult = async (item: Record<string, unknown>) => {
    setDropdownOpen(false);
    setSearchResults([]);
    const placeId = String(item.place_id ?? item.google_place_id ?? item.id ?? "");
    const fallbackLabel = String(item.description ?? item.name ?? "").trim();
    if (placeId) {
      setResolving(true);
      setLocalError(null);
      try {
        const details = await placesService.details(placeId);
        const data = (details.data ?? {}) as ResolvedPlace;
        if (data.map_url) {
          lastResolvedRef.current = data.map_url;
        }
        onResolvedRef.current(data);
        setResolving(false);
        return;
      } catch {
        setResolving(false);
      }
    }
    if (fallbackLabel) {
      await resolveNow(fallbackLabel, true);
    }
  };

  const handlePinClick = () => {
    const trimmed = value.trim();
    if (!trimmed) {
      inputRef.current?.focus();
      if (typeof window !== "undefined") {
        window.open("https://www.google.com/maps", "_blank", "noopener,noreferrer");
      }
      return;
    }
    if (LOOKS_LIKE_MAP_INPUT.test(trimmed)) {
      void resolveNow(trimmed, true);
    } else {
      void searchPlaces(trimmed);
    }
  };

  // Debounced auto-resolve for Maps URL/coords OR place search for text queries
  useEffect(() => {
    const trimmed = value.trim();
    if (!trimmed) return;
    if (LOOKS_LIKE_MAP_INPUT.test(trimmed)) {
      const timer = setTimeout(() => {
        void resolveNow(trimmed);
      }, 500);
      return () => clearTimeout(timer);
    }
    if (trimmed.length >= 3) {
      const timer = setTimeout(async () => {
        try {
          const res = await placesService.search(trimmed);
          const list = Array.isArray(res.data) ? res.data : [];
          setSearchResults(list);
          setDropdownOpen(list.length > 0);
        } catch {
          setSearchResults([]);
          setDropdownOpen(false);
        }
      }, 400);
      return () => clearTimeout(timer);
    }
  }, [value]);

  const shownError = error || localError;

  return (
    <div style={{ position: "relative" }}>
      <div className={wrapperClassName}>
        <input
          ref={inputRef}
          type="text"
          className={inputClassName}
          placeholder={placeholder}
          value={value}
          onChange={(e) => {
            const next = e.target.value;
            onChange(next);
            setLocalError(null);
            onClearError?.();
            if (next.trim().length < 2) {
              setSearchResults([]);
              setDropdownOpen(false);
            }
          }}
          onBlur={() => {
            setTimeout(() => setDropdownOpen(false), 180);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              if (LOOKS_LIKE_MAP_INPUT.test(value.trim())) {
                void resolveNow(value, true);
              } else {
                void searchPlaces(value);
              }
            }
          }}
          style={shownError ? { borderColor: "#dc2626" } : undefined}
        />
        {!value.trim() && !resolving ? (
          <a
            href="https://www.google.com/maps"
            target="_blank"
            rel="noopener noreferrer"
            className={buttonClassName}
            style={{ textDecoration: "none" }}
            title="Open Google Maps to pick a location"
            aria-label="Open Google Maps to pick a location"
          >
            <FontAwesomeIcon icon={faMapPin} />
          </a>
        ) : (
          <button
            type="button"
            className={buttonClassName}
            title="Resolve or search location from Google Maps"
            onClick={handlePinClick}
            disabled={resolving}
          >
            <FontAwesomeIcon icon={resolving ? faSpinner : faMapPin} spin={resolving} />
          </button>
        )}
      </div>

      {dropdownOpen && searchResults.length > 0 && (
        <ul
          className="list-group shadow-sm"
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            zIndex: 1060,
            maxHeight: 220,
            overflowY: "auto",
            marginTop: 4,
          }}
        >
          {searchResults.map((item, idx) => (
            <li
              key={String(item.place_id ?? item.google_place_id ?? item.id ?? idx)}
              className="list-group-item list-group-item-action small"
              style={{ cursor: "pointer" }}
              onMouseDown={(e) => {
                e.preventDefault();
                void handleSelectSearchResult(item);
              }}
            >
              {String(item.description ?? item.name ?? item.address ?? "")}
            </li>
          ))}
        </ul>
      )}

      {shownError ? (
        <span
          className={helperClassName}
          style={{ color: "#dc2626", display: "block", marginTop: 4, fontSize: 12 }}
        >
          {shownError}
        </span>
      ) : (
        <span className={helperClassName} style={{ display: "block", marginTop: 4 }}>
          Paste a Google Maps link, coordinates, or type a place name to search — or click the pin to open Google Maps.
        </span>
      )}
    </div>
  );
}
