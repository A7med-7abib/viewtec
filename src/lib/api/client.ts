import axios, {
  AxiosError,
  AxiosInstance,
  InternalAxiosRequestConfig,
} from "axios";
import {
  ApiErrorEnvelope,
  ApiRequestError,
  emitAuthEvent,
  emitToast,
} from "./errors";

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/+$/, "") ||
  "https://ugly-sanctifiably-brooklynn.ngrok-free.dev";

let currentLocale: "en" | "ar" = "en";

export function setApiLocale(locale: "en" | "ar"): void {
  currentLocale = locale;
}

export function getApiLocale(): "en" | "ar" {
  return currentLocale;
}

export function generateIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export interface SpatieQueryOptions {
  filters?: Record<string, string | number | boolean | undefined | null>;
  sort?: string;
  page?: number;
  per_page?: number;
  extra?: Record<string, string | number | boolean | undefined | null>;
}

export function buildSpatieQuery(
  options?: SpatieQueryOptions
): Record<string, string | number | boolean> {
  const params: Record<string, string | number | boolean> = {};
  if (!options) return params;

  if (options.filters) {
    for (const [key, value] of Object.entries(options.filters)) {
      if (value !== undefined && value !== null && value !== "") {
        params[`filter[${key}]`] = value;
      }
    }
  }
  if (options.sort) params.sort = options.sort;
  if (options.page !== undefined) params.page = options.page;
  if (options.per_page !== undefined) params.per_page = options.per_page;
  if (options.extra) {
    for (const [key, value] of Object.entries(options.extra)) {
      if (value !== undefined && value !== null && value !== "") {
        params[key] = value;
      }
    }
  }
  return params;
}

interface RetryableRequestConfig extends InternalAxiosRequestConfig {
  _csrfRetried?: boolean;
  _suppressGlobalToast?: boolean;
}

// In the browser, route through same-origin Next.js rewrites (/sanctum/*, /api/v1/*)
// so Sanctum's XSRF-TOKEN and session cookies are first-party on localhost (readable
// by Axios for X-XSRF-TOKEN and not blocked by Brave/Safari third-party cookie shields).
export const API_CLIENT_BASE_URL =
  typeof window !== "undefined" ? "" : API_BASE_URL;

export const apiClient: AxiosInstance = axios.create({
  baseURL: API_CLIENT_BASE_URL,
  withCredentials: true,
  withXSRFToken: true,
  xsrfCookieName: "XSRF-TOKEN",
  xsrfHeaderName: "X-XSRF-TOKEN",
  headers: {
    Accept: "application/json",
    "ngrok-skip-browser-warning": "1",
  },
});

apiClient.interceptors.request.use((config) => {
  config.headers = config.headers ?? {};
  config.headers["Accept-Language"] = currentLocale;
  config.headers["Accept"] = "application/json";
  config.headers["ngrok-skip-browser-warning"] = "1";
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError<ApiErrorEnvelope>) => {
    const originalRequest = error.config as RetryableRequestConfig | undefined;

    if (!error.response) {
      return Promise.reject(
        new ApiRequestError({
          message:
            error.message ||
            "Unable to reach the backend server. Please check your connection.",
          status: 0,
          code: "network_error",
          isNetworkError: true,
        })
      );
    }

    const { status, data } = error.response;
    const code = data?.code ?? "";
    const message = data?.message ?? error.message ?? "Request failed";
    const errors = data?.errors;

    // 419 CSRF mismatch: refresh CSRF cookie and retry once
    if (status === 419 && originalRequest && !originalRequest._csrfRetried) {
      originalRequest._csrfRetried = true;
      await apiClient.get("/sanctum/csrf-cookie");
      return apiClient.request(originalRequest);
    }

    // 401 unauthenticated: clear auth state & redirect to /login
    if (status === 401) {
      emitAuthEvent({ type: "unauthenticated", code: code || "unauthenticated", message });
      return Promise.reject(
        new ApiRequestError({
          message,
          status,
          code: code || "unauthenticated",
          errors,
        })
      );
    }

    // 403 variants
    if (status === 403) {
      if (code === "password_change_required") {
        emitAuthEvent({ type: "password_change_required", code, message });
      } else if (code === "account_inactive" || code === "email_not_verified") {
        emitAuthEvent({ type: "account_blocked", code, message });
        emitToast("error", message, code);
      } else if (code === "role_mismatch") {
        // Handled inline on the login screen role card
      } else {
        emitToast("error", message || "Permission denied.", code || "forbidden");
      }

      return Promise.reject(
        new ApiRequestError({
          message,
          status,
          code: code || "forbidden",
          errors,
        })
      );
    }

    // 422 validation_failed: toast message; caller maps `errors` to fields
    if (status === 422) {
      if (!originalRequest?._suppressGlobalToast) {
        emitToast("warning", message, code || "validation_failed");
      }
      return Promise.reject(
        new ApiRequestError({
          message,
          status,
          code: code || "validation_failed",
          errors,
        })
      );
    }

    // 429 too_many_requests: cooldown warning
    if (status === 429) {
      emitToast(
        "warning",
        message || "Too many requests. Please wait a moment before trying again.",
        code || "too_many_requests"
      );
      return Promise.reject(
        new ApiRequestError({
          message,
          status,
          code: code || "too_many_requests",
          errors,
        })
      );
    }

    return Promise.reject(
      new ApiRequestError({
        message,
        status,
        code: code || `http_${status}`,
        errors,
      })
    );
  }
);
