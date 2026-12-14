import { apiClient, buildSpatieQuery, generateIdempotencyKey, SpatieQueryOptions } from "../client";
import { createCrudService } from "./masterData";
import type {
  DataResponse,
  OpportunitiesPaginatedResponse,
  PaginatedResponse,
} from "@/types/api";

export const funnelService = {
  async leads(params?: {
    type?: "doctor" | "center";
    governorate_id?: string | number;
    search?: string;
    page?: number;
    per_page?: number;
  }): Promise<PaginatedResponse<Record<string, unknown>>> {
    const res = await apiClient.get<PaginatedResponse<Record<string, unknown>>>(
      "/api/v1/funnel/leads",
      { params }
    );
    return res.data;
  },

  async products(params?: {
    specialization_id?: string | number;
    engineer_id?: string | number;
    search?: string;
  }): Promise<DataResponse<Array<Record<string, unknown>>>> {
    const res = await apiClient.get<DataResponse<Array<Record<string, unknown>>>>(
      "/api/v1/funnel/products",
      { params }
    );
    return res.data;
  },

  async productLost(
    productId: string | number
  ): Promise<DataResponse<Array<Record<string, unknown>>>> {
    const res = await apiClient.get<DataResponse<Array<Record<string, unknown>>>>(
      `/api/v1/funnel/products/${productId}/lost`
    );
    return res.data;
  },

  async leadHistory(
    type: "doctor" | "center",
    id: string | number
  ): Promise<DataResponse<Array<Record<string, unknown>>>> {
    const res = await apiClient.get<DataResponse<Array<Record<string, unknown>>>>(
      `/api/v1/funnel/leads/${type}/${id}/history`
    );
    return res.data;
  },

  async createNote(
    payload: Record<string, unknown>
  ): Promise<DataResponse<Record<string, unknown>>> {
    const res = await apiClient.post<DataResponse<Record<string, unknown>>>(
      "/api/v1/funnel/notes",
      payload
    );
    return res.data;
  },

  async updateNote(
    eventId: string | number,
    payload: Record<string, unknown>
  ): Promise<DataResponse<Record<string, unknown>>> {
    const res = await apiClient.put<DataResponse<Record<string, unknown>>>(
      `/api/v1/funnel/notes/${eventId}`,
      payload
    );
    return res.data;
  },

  async togglePinNote(
    eventId: string | number
  ): Promise<DataResponse<Record<string, unknown>>> {
    const res = await apiClient.post<DataResponse<Record<string, unknown>>>(
      `/api/v1/funnel/notes/${eventId}/pin`
    );
    return res.data;
  },
};

export const opportunitiesService = {
  ...createCrudService("/api/v1/opportunities"),

  async list(
    query?: SpatieQueryOptions
  ): Promise<OpportunitiesPaginatedResponse<Record<string, unknown>>> {
    const res = await apiClient.get<
      OpportunitiesPaginatedResponse<Record<string, unknown>>
    >("/api/v1/opportunities", {
      params: buildSpatieQuery(query),
    });
    return res.data;
  },

  async transitionStage(
    opportunityId: string | number,
    payload: Record<string, unknown>
  ): Promise<DataResponse<Record<string, unknown>>> {
    const res = await apiClient.post<DataResponse<Record<string, unknown>>>(
      `/api/v1/opportunities/${opportunityId}/stage`,
      payload
    );
    return res.data;
  },

  async scheduleDemo(
    opportunityId: string | number,
    payload: Record<string, unknown>
  ): Promise<DataResponse<Record<string, unknown>>> {
    const res = await apiClient.post<DataResponse<Record<string, unknown>>>(
      `/api/v1/opportunities/${opportunityId}/demo`,
      payload
    );
    if (typeof window !== "undefined") {
      window.dispatchEvent(new Event("viewtec:calendar-refresh"));
    }
    return res.data;
  },

  async recordDemoOutcome(
    opportunityId: string | number,
    payload: Record<string, unknown>
  ): Promise<DataResponse<Record<string, unknown>>> {
    const res = await apiClient.post<DataResponse<Record<string, unknown>>>(
      `/api/v1/opportunities/${opportunityId}/demo-outcome`,
      payload
    );
    return res.data;
  },

  async addQuotation(
    opportunityId: string | number,
    payload: Record<string, unknown>
  ): Promise<DataResponse<Record<string, unknown>>> {
    const res = await apiClient.post<DataResponse<Record<string, unknown>>>(
      `/api/v1/opportunities/${opportunityId}/quotations`,
      payload
    );
    return res.data;
  },

  async assign(
    opportunityId: string | number,
    payload: Record<string, unknown>
  ): Promise<DataResponse<Record<string, unknown>>> {
    const res = await apiClient.post<DataResponse<Record<string, unknown>>>(
      `/api/v1/opportunities/${opportunityId}/assign`,
      payload
    );
    return res.data;
  },

  async markLost(
    opportunityId: string | number,
    payload: Record<string, unknown>
  ): Promise<DataResponse<Record<string, unknown>>> {
    const res = await apiClient.post<DataResponse<Record<string, unknown>>>(
      `/api/v1/opportunities/${opportunityId}/lost`,
      payload
    );
    return res.data;
  },

  async reopen(
    opportunityId: string | number,
    payload?: Record<string, unknown>
  ): Promise<DataResponse<Record<string, unknown>>> {
    const res = await apiClient.post<DataResponse<Record<string, unknown>>>(
      `/api/v1/opportunities/${opportunityId}/reopen`,
      payload
    );
    return res.data;
  },

  async purchase(
    opportunityId: string | number,
    payload: Record<string, unknown>,
    idempotencyKey?: string
  ): Promise<DataResponse<Record<string, unknown>>> {
    const key = idempotencyKey ?? generateIdempotencyKey();
    const res = await apiClient.post<DataResponse<Record<string, unknown>>>(
      `/api/v1/opportunities/${opportunityId}/purchase`,
      payload,
      {
        headers: {
          "Idempotency-Key": key,
        },
      }
    );
    return res.data;
  },
};
