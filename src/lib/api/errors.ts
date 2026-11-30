export type ApiErrorCode =
  | "unauthenticated"
  | "password_change_required"
  | "role_mismatch"
  | "account_inactive"
  | "email_not_verified"
  | "forbidden"
  | "validation_failed"
  | "too_many_requests"
  | string;

export interface ApiErrorEnvelope {
  message: string;
  code: ApiErrorCode;
  errors?: Record<string, string[]>;
}

export class ApiRequestError extends Error {
  status: number;
  code: ApiErrorCode;
  errors?: Record<string, string[]>;
  isNetworkError: boolean;

  constructor(params: {
    message: string;
    status: number;
    code: ApiErrorCode;
    errors?: Record<string, string[]>;
    isNetworkError?: boolean;
  }) {
    super(params.message);
    this.name = "ApiRequestError";
    this.status = params.status;
    this.code = params.code;
    this.errors = params.errors;
    this.isNetworkError = Boolean(params.isNetworkError);
  }
}

export type AppToastSeverity = "info" | "success" | "warning" | "error";

export interface AppToastEvent {
  id: string;
  severity: AppToastSeverity;
  message: string;
  code?: string;
}

type ToastListener = (event: AppToastEvent) => void;
type AuthEventListener = (event: {
  type: "unauthenticated" | "password_change_required" | "account_blocked";
  code?: string;
  message?: string;
}) => void;

const toastListeners = new Set<ToastListener>();
const authListeners = new Set<AuthEventListener>();

export function subscribeToToasts(listener: ToastListener): () => void {
  toastListeners.add(listener);
  return () => {
    toastListeners.delete(listener);
  };
}

export function emitToast(
  severity: AppToastSeverity,
  message: string,
  code?: string
): void {
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  toastListeners.forEach((listener) => listener({ id, severity, message, code }));
}

export function subscribeToAuthEvents(listener: AuthEventListener): () => void {
  authListeners.add(listener);
  return () => {
    authListeners.delete(listener);
  };
}

export function emitAuthEvent(event: {
  type: "unauthenticated" | "password_change_required" | "account_blocked";
  code?: string;
  message?: string;
}): void {
  authListeners.forEach((listener) => listener(event));
}
