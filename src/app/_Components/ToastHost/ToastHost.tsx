"use client";

import React, { useEffect, useState } from "react";
import { AppToastEvent, subscribeToToasts } from "@/lib/api";

const SEVERITY_CLASS: Record<AppToastEvent["severity"], string> = {
  info: "alert-info",
  success: "alert-success",
  warning: "alert-warning",
  error: "alert-danger",
};

export default function ToastHost() {
  const [toasts, setToasts] = useState<AppToastEvent[]>([]);

  useEffect(() => {
    return subscribeToToasts((event) => {
      setToasts((prev) => {
        const isDuplicate = prev.some(
          (t) =>
            t.message === event.message ||
            (event.code && t.code === event.code && event.code === "too_many_requests")
        );
        if (isDuplicate) return prev;
        return [...prev.slice(-4), event];
      });
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== event.id));
      }, 5000);
    });
  }, []);

  if (toasts.length === 0) return null;

  return (
    <div
      style={{
        position: "fixed",
        bottom: "1rem",
        insetInlineEnd: "1rem",
        zIndex: 9999,
        display: "flex",
        flexDirection: "column",
        gap: "0.5rem",
        maxWidth: "380px",
      }}
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={`alert ${SEVERITY_CLASS[toast.severity]} shadow-sm mb-0 py-2 px-3 d-flex align-items-center justify-content-between gap-2`}
          role="alert"
        >
          <span className="small">{toast.message}</span>
          <button
            type="button"
            className="btn-close btn-sm"
            aria-label="Close"
            onClick={() =>
              setToasts((prev) => prev.filter((t) => t.id !== toast.id))
            }
          />
        </div>
      ))}
    </div>
  );
}
