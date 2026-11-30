import { apiClient } from "../client";
import { createCrudService } from "./masterData";
import type { AsyncJobCreated, DataResponse } from "@/types/api";

export const demosService = createCrudService("/api/v1/demos");

export const visitsService = createCrudService("/api/v1/visits");

export const tripsService = {
  ...createCrudService("/api/v1/trips"),

  async monthlySummary(params?: {
    month?: string;
    engineer_id?: string | number;
  }): Promise<DataResponse<Record<string, unknown>>> {
    const res = await apiClient.get<DataResponse<Record<string, unknown>>>(
      "/api/v1/trips/monthly-summary",
      { params }
    );
    return res.data;
  },

  async export(params: {
    format: "xlsx" | "pdf";
    month?: string;
  }): Promise<DataResponse<AsyncJobCreated>> {
    const res = await apiClient.get<DataResponse<AsyncJobCreated>>(
      "/api/v1/trips/export",
      { params }
    );
    return res.data;
  },
};

export const tasksService = {
  ...createCrudService("/api/v1/tasks"),

  async complete(
    taskId: string | number,
    payload?: Record<string, unknown>
  ): Promise<DataResponse<Record<string, unknown>>> {
    const res = await apiClient.post<DataResponse<Record<string, unknown>>>(
      `/api/v1/tasks/${taskId}/complete`,
      payload
    );
    return res.data;
  },

  async cancel(
    taskId: string | number,
    payload?: Record<string, unknown>
  ): Promise<DataResponse<Record<string, unknown>>> {
    const res = await apiClient.post<DataResponse<Record<string, unknown>>>(
      `/api/v1/tasks/${taskId}/cancel`,
      payload
    );
    return res.data;
  },
};

export const conferencesService = {
  ...createCrudService("/api/v1/conferences"),

  async calendar(params?: Record<string, string | number>): Promise<DataResponse<unknown>> {
    const res = await apiClient.get<DataResponse<unknown>>(
      "/api/v1/conferences/calendar",
      { params }
    );
    return res.data;
  },

  async archive(conferenceId: string | number): Promise<DataResponse<Record<string, unknown>>> {
    const res = await apiClient.post<DataResponse<Record<string, unknown>>>(
      `/api/v1/conferences/${conferenceId}/archive`
    );
    return res.data;
  },
};
