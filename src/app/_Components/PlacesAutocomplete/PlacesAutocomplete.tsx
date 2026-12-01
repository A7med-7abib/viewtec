"use client";

import React, { useEffect, useState } from "react";
import { placesService } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";

interface PlacesAutocompleteProps {
  value: string;
  onChange: (value: string) => void;
  onSelectPlace?: (place: Record<string, unknown>) => void;
  placeholder?: string;
  className?: string;
}

export default function PlacesAutocomplete({
  value,
  onChange,
  onSelectPlace,
  placeholder = "Search Google Places...",
  className = "form-control",
}: PlacesAutocompleteProps) {
  const { lookups } = useAuth();
  const [results, setResults] = useState<Array<Record<string, unknown>>>([]);
  const [open, setOpen] = useState(false);

  const enabled = lookups?.features?.places === true;

  useEffect(() => {
    if (!enabled || value.trim().length < 3) {
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await placesService.search(value.trim());
        setResults(res.data ?? []);
        setOpen(true);
      } catch {
        setResults([]);
      }
    }, 350);

    return () => clearTimeout(timer);
  }, [enabled, value]);

  const handleSelect = async (item: Record<string, unknown>) => {
    setOpen(false);
    const label = String(item.description ?? item.name ?? "");
    onChange(label);

    const placeId = String(item.place_id ?? item.id ?? "");
    if (placeId && onSelectPlace) {
      try {
        const details = await placesService.details(placeId);
        onSelectPlace(details.data);
      } catch {
        onSelectPlace(item);
      }
    }
  };

  return (
    <div className="position-relative">
      <input
        type="text"
        className={className}
        value={value}
        onChange={(e) => {
          const next = e.target.value;
          onChange(next);
          if (next.trim().length < 3) setResults([]);
        }}
        placeholder={placeholder}
        onBlur={() => setTimeout(() => setOpen(false), 180)}
      />
      {enabled && open && results.length > 0 && (
        <ul
          className="list-group position-absolute w-100 shadow-sm"
          style={{ zIndex: 1050, maxHeight: 220, overflowY: "auto" }}
        >
          {results.map((item, idx) => (
            <li
              key={String(item.place_id ?? item.id ?? idx)}
              className="list-group-item list-group-item-action small"
              style={{ cursor: "pointer" }}
              onMouseDown={() => void handleSelect(item)}
            >
              {String(item.description ?? item.name ?? "")}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
