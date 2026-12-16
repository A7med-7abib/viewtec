"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { config } from "@fortawesome/fontawesome-svg-core";
import "@fortawesome/fontawesome-svg-core/styles.css";
config.autoAddCss = false;

import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faCheck,
  faChevronDown,
  faMagnifyingGlass,
  faXmark,
} from "@fortawesome/free-solid-svg-icons";
import styles from "./CenterOptionList.module.css";

export interface CenterOptionItem {
  value: string;
  label: string;
  key?: string;
}

interface CenterOptionListProps {
  options: CenterOptionItem[];
  value: string;
  onChange: (nextValue: string) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  required?: boolean;
  ariaLabel?: string;
}

export default function CenterOptionList({
  options,
  value,
  onChange,
  placeholder = "Select a center or hospital...",
  searchPlaceholder = "Search center or governorate...",
  required = false,
  ariaLabel = "Select center",
}: CenterOptionListProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState("");
  const wrapperRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === value) ?? null,
    [options, value]
  );

  const filteredOptions = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(q) || opt.value.toLowerCase().includes(q)
    );
  }, [options, search]);

  useEffect(() => {
    if (!isOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  useEffect(() => {
    if (isOpen) {
      const id = requestAnimationFrame(() => searchInputRef.current?.focus());
      return () => cancelAnimationFrame(id);
    }
  }, [isOpen]);

  const displayValue = selectedOption?.label || value || placeholder;
  const hasValue = Boolean(value);

  return (
    <div className={styles.wrapper} ref={wrapperRef}>
      {required && (
        <input
          type="text"
          tabIndex={-1}
          aria-hidden="true"
          required
          value={value}
          onChange={() => {}}
          className={styles.hiddenValidationInput}
        />
      )}

      <button
        type="button"
        className={`${styles.trigger} ${isOpen ? styles.triggerOpen : ""}`}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label={ariaLabel}
        onClick={() => {
          setIsOpen((prev) => {
            if (!prev) setSearch("");
            return !prev;
          });
        }}
      >
        <span className={`${styles.triggerText} ${!hasValue ? styles.placeholder : ""}`}>
          {displayValue}
        </span>
        <FontAwesomeIcon
          icon={faChevronDown}
          className={`${styles.chevron} ${isOpen ? styles.chevronOpen : ""}`}
        />
      </button>

      {isOpen && (
        <div className={styles.dropdownPanel}>
          <div className={styles.searchHeader}>
            <FontAwesomeIcon icon={faMagnifyingGlass} className={styles.searchIcon} />
            <input
              ref={searchInputRef}
              type="text"
              className={styles.searchInput}
              placeholder={searchPlaceholder}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            {search && (
              <button
                type="button"
                className={styles.clearBtn}
                aria-label="Clear center search"
                onClick={() => setSearch("")}
              >
                <FontAwesomeIcon icon={faXmark} />
              </button>
            )}
          </div>

          <div className={styles.optionList} role="listbox" aria-label={ariaLabel}>
            {filteredOptions.length === 0 ? (
              <div className={styles.emptyState}>No centers match your search</div>
            ) : (
              filteredOptions.map((opt) => {
                const isSelected = opt.value === value;
                const [primaryName, ...regionParts] = opt.label.split(" — ");
                const regionText = regionParts.join(" — ");

                return (
                  <button
                    key={opt.key || opt.value}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    className={`${styles.optionItem} ${
                      isSelected ? styles.optionItemSelected : ""
                    }`}
                    onClick={() => {
                      onChange(opt.value);
                      setIsOpen(false);
                      setSearch("");
                    }}
                  >
                    <span className={styles.optionTextGroup}>
                      <span className={styles.optionName}>{primaryName}</span>
                      {regionText && (
                        <span className={styles.optionRegion}>{regionText}</span>
                      )}
                    </span>
                    {isSelected && (
                      <FontAwesomeIcon icon={faCheck} className={styles.checkIcon} />
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
