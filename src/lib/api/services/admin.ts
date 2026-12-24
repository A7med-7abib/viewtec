import { apiClient } from "../client";
import { createCrudService } from "./masterData";
import type { AsyncJobCreated, DataResponse, PaginatedResponse } from "@/types/api";

export type TrashResourceType =
  | "centers"
  | "doctors"
  | "products"
  | "demos"
  | "sales"
  | "conferences"
  | "users"
  | "visits"
  | "trips"
  | "tasks"
  | "opportunities";

export const adminUsersService = {
  ...createCrudService("/api/v1/admin/users"),

  async profile(
    userId: string | number,
    params?: { week?: string; from?: string; to?: string; month?: string }
  ): Promise<DataResponse<Record<string, unknown>>> {
    const res = await apiClient.get<DataResponse<Record<string, unknown>>>(
      `/api/v1/admin/users/${userId}/profile`,
      { params }
    );
    return res.data;
  },

  async resendVerification(userId: string | number): Promise<{ message?: string }> {
    const res = await apiClient.post<{ message?: string }>(
      `/api/v1/admin/users/${userId}/resend-verification`
    );
    return res.data;
  },

  async activate(userId: string | number): Promise<DataResponse<Record<string, unknown>>> {
    const res = await apiClient.post<DataResponse<Record<string, unknown>>>(
      `/api/v1/admin/users/${userId}/activate`
    );
    return res.data;
  },

  async deactivate(userId: string | number): Promise<DataResponse<Record<string, unknown>>> {
    const res = await apiClient.post<DataResponse<Record<string, unknown>>>(
      `/api/v1/admin/users/${userId}/deactivate`
    );
    return res.data;
  },

  async updatePermissions(
    userId: string | number,
    payload: {
      modules?: Record<string, "view_only" | "view_and_edit">;
      pages?: Record<string, boolean>;
      can_mark_installments_paid?: boolean;
    }
  ): Promise<DataResponse<Record<string, unknown>>> {
    const res = await apiClient.patch<DataResponse<Record<string, unknown>>>(
      `/api/v1/admin/users/${userId}/permissions`,
      payload
    );
    return res.data;
  },

  async export(
    params?: Record<string, string | number | boolean>
  ): Promise<DataResponse<AsyncJobCreated>> {
    const res = await apiClient.get<DataResponse<AsyncJobCreated>>(
      "/api/v1/admin/users/export",
      { params }
    );
    return res.data;
  },
};

export const adminFrequenciesService = {
  ...createCrudService("/api/v1/admin/frequencies"),
};

export const adminTrashService = {
  async list(type: TrashResourceType): Promise<PaginatedResponse<Record<string, unknown>>> {
    const res = await apiClient.get<PaginatedResponse<Record<string, unknown>>>(
      "/api/v1/admin/trash",
      { params: { type } }
    );
    return res.data;
  },

  async restore(
    type: TrashResourceType,
    id: string | number
  ): Promise<DataResponse<Record<string, unknown>>> {
    const res = await apiClient.post<DataResponse<Record<string, unknown>>>(
      `/api/v1/admin/trash/${type}/${id}/restore`
    );
    return res.data;
  },
};
