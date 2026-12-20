import { apiClient, generateIdempotencyKey } from "../client";
import { createCrudService } from "./masterData";
import type { DataResponse } from "@/types/api";

const baseSales = createCrudService("/api/v1/sales");

export const salesService = {
  ...baseSales,

  async preview(
    payload: Record<string, unknown>
  ): Promise<DataResponse<Record<string, unknown>>> {
    const res = await apiClient.post<DataResponse<Record<string, unknown>>>(
      "/api/v1/sales/preview",
      payload
    );
    return res.data;
  },

  async create(
    payload: Record<string, unknown>,
    idempotencyKey?: string
  ): Promise<DataResponse<Record<string, unknown>>> {
    const key = idempotencyKey ?? generateIdempotencyKey();
    const res = await apiClient.post<DataResponse<Record<string, unknown>>>(
      "/api/v1/sales",
      payload,
      {
        headers: {
          "Idempotency-Key": key,
        },
      }
    );
    return res.data;
  },

  async schedule(
    saleId: string | number
  ): Promise<DataResponse<Array<Record<string, unknown>>>> {
    const res = await apiClient.get<DataResponse<Array<Record<string, unknown>>>>(
      `/api/v1/sales/${saleId}/schedule`
    );
    return res.data;
  },

  async markInstallmentPaid(
    saleId: string | number,
    installmentId: string | number,
    payload?: { amount?: number; channel?: string; paid_at?: string; notes?: string }
  ): Promise<DataResponse<{ sale?: Record<string, unknown> } & Record<string, unknown>>> {
    const res = await apiClient.post<
      DataResponse<{ sale?: Record<string, unknown> } & Record<string, unknown>>
    >(`/api/v1/sales/${saleId}/installments/${installmentId}/mark-paid`, payload ?? {}, {
      headers: { "Idempotency-Key": generateIdempotencyKey() },
    });
    return res.data;
  },

  async recordPayment(
    saleId: string | number,
    payload: Record<string, unknown>
  ): Promise<DataResponse<Record<string, unknown>>> {
    const res = await apiClient.post<DataResponse<Record<string, unknown>>>(
      `/api/v1/sales/${saleId}/payments`,
      payload
    );
    return res.data;
  },
};
