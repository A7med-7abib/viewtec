import { apiClient } from "../client";
import type {
  AppNotification,
  AuthUser,
  DataResponse,
  LookupsPayload,
  PaginatedResponse,
  UserRole,
  UserSettings,
} from "@/types/api";

export interface LoginPayload {
  email: string;
  password: string;
  role?: UserRole;
}

export interface ChangePasswordPayload {
  current_password?: string;
  password: string;
  password_confirmation: string;
}

export interface ResetPasswordPayload {
  token: string;
  email: string;
  password: string;
  password_confirmation: string;
}

export const authService = {
  async getCsrfCookie(): Promise<void> {
    await apiClient.get("/sanctum/csrf-cookie");
  },

  async login(payload: LoginPayload): Promise<DataResponse<AuthUser>> {
    await this.getCsrfCookie();
    const res = await apiClient.post<DataResponse<AuthUser>>(
      "/api/v1/auth/login",
      payload
    );
    return res.data;
  },

  async me(): Promise<DataResponse<AuthUser>> {
    const res = await apiClient.get<DataResponse<AuthUser>>("/api/v1/auth/me");
    return res.data;
  },

  async logout(): Promise<void> {
    await apiClient.post("/api/v1/auth/logout");
  },

  async updatePassword(payload: ChangePasswordPayload): Promise<void> {
    await apiClient.put("/api/v1/auth/password", payload);
  },

  async forgotPassword(email: string): Promise<{ message?: string }> {
    await this.getCsrfCookie();
    const res = await apiClient.post<{ message?: string }>(
      "/api/v1/auth/forgot-password",
      { email }
    );
    return res.data;
  },

  async resetPassword(payload: ResetPasswordPayload): Promise<{ message?: string }> {
    await this.getCsrfCookie();
    const res = await apiClient.post<{ message?: string }>(
      "/api/v1/auth/reset-password",
      payload
    );
    return res.data;
  },

  async verifyEmail(id: string, hash: string, query?: string): Promise<void> {
    const suffix = query ? `?${query}` : "";
    await apiClient.get(`/api/v1/auth/email/verify/${id}/${hash}${suffix}`);
  },

  async ping(): Promise<{ status?: string; [key: string]: unknown }> {
    const res = await apiClient.get("/api/v1/ping");
    return res.data;
  },
};

export const lookupsService = {
  async getLookups(etag?: string | null): Promise<{
    data: LookupsPayload | null;
    etag: string | null;
    notModified: boolean;
  }> {
    const res = await apiClient.get<DataResponse<LookupsPayload>>(
      "/api/v1/lookups",
      {
        headers: etag ? { "If-None-Match": etag } : undefined,
        validateStatus: (status) => (status >= 200 && status < 300) || status === 304,
      }
    );

    if (res.status === 304) {
      return { data: null, etag: etag ?? null, notModified: true };
    }

    const nextEtag = (res.headers?.etag as string | undefined) ?? null;
    const payload = (res.data?.data ?? res.data) as LookupsPayload;
    return { data: payload, etag: nextEtag, notModified: false };
  },
};

export const settingsService = {
  async getSettings(): Promise<DataResponse<UserSettings>> {
    const res = await apiClient.get<DataResponse<UserSettings>>("/api/v1/settings");
    return res.data;
  },

  async updateSettings(
    payload: Partial<UserSettings>
  ): Promise<DataResponse<UserSettings>> {
    const res = await apiClient.put<DataResponse<UserSettings>>(
      "/api/v1/settings",
      payload
    );
    return res.data;
  },

  async getNotifications(
    unreadOnly = false
  ): Promise<PaginatedResponse<AppNotification>> {
    const res = await apiClient.get<PaginatedResponse<AppNotification>>(
      "/api/v1/notifications",
      {
        params: unreadOnly ? { unread_only: 1 } : undefined,
      }
    );
    return res.data;
  },

  async markNotificationRead(id: string): Promise<void> {
    await apiClient.post(`/api/v1/notifications/${id}/read`);
  },

  async markAllNotificationsRead(): Promise<void> {
    await apiClient.post("/api/v1/notifications/read-all");
  },
};
