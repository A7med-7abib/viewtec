import { apiClient, API_BASE_URL } from "../client";
import type {
  AsyncJobCreated,
  DataResponse,
  ExportJobResult,
  VoiceTranscriptionResult,
} from "@/types/api";

export const voiceService = {
  async transcribe(params: {
    audio: Blob;
    filename?: string;
    context: string;
    language: "ar" | "en";
    duration_ms?: number;
  }): Promise<DataResponse<AsyncJobCreated>> {
    const formData = new FormData();
    formData.append("audio", params.audio, params.filename ?? "recording.webm");
    formData.append("context", params.context);
    formData.append("language", params.language);
    if (params.duration_ms !== undefined) {
      formData.append("duration_ms", String(Math.round(params.duration_ms)));
    }

    const res = await apiClient.post<DataResponse<AsyncJobCreated>>(
      "/api/v1/voice/transcriptions",
      formData,
      {
        headers: { "Content-Type": "multipart/form-data" },
      }
    );
    return res.data;
  },

  async getStatus(ulid: string): Promise<DataResponse<VoiceTranscriptionResult>> {
    const res = await apiClient.get<DataResponse<VoiceTranscriptionResult>>(
      `/api/v1/voice/transcriptions/${ulid}`
    );
    return res.data;
  },
};

export const exportsService = {
  async getStatus(id: string): Promise<DataResponse<ExportJobResult>> {
    const res = await apiClient.get<DataResponse<ExportJobResult>>(
      `/api/v1/exports/${id}`
    );
    return res.data;
  },

  resolveDownloadUrl(downloadUrl: string): string {
    if (downloadUrl.startsWith(API_BASE_URL)) {
      return downloadUrl.slice(API_BASE_URL.length) || "/";
    }
    if (/^https?:\/\//i.test(downloadUrl)) return downloadUrl;
    return `${downloadUrl.startsWith("/") ? "" : "/"}${downloadUrl}`;
  },
};

export const dashboardService = {
  async engineerDashboard(params?: {
    scope?: "me" | "team";
    month?: string;
  }): Promise<DataResponse<Record<string, unknown>>> {
    const res = await apiClient.get<DataResponse<Record<string, unknown>>>(
      "/api/v1/dashboard",
      { params }
    );
    return res.data;
  },

  async adminDashboard(params?: {
    range?: "this_month" | "last_month" | "quarter" | "ytd";
  }): Promise<DataResponse<Record<string, unknown>>> {
    const res = await apiClient.get<DataResponse<Record<string, unknown>>>(
      "/api/v1/admin/dashboard",
      { params }
    );
    return res.data;
  },

  async salesPerformance(params?: {
    granularity?: "weekly" | "monthly" | "yearly";
  }): Promise<DataResponse<Record<string, unknown>>> {
    const res = await apiClient.get<DataResponse<Record<string, unknown>>>(
      "/api/v1/admin/dashboard/sales-performance",
      { params }
    );
    return res.data;
  },

  async engineerComparison(params?: {
    metric?: "visits" | "demos" | "sales" | "revenue" | "tasks";
    range?: "this_month" | "last_month" | "quarter" | "ytd";
  }): Promise<DataResponse<Record<string, unknown>>> {
    const res = await apiClient.get<DataResponse<Record<string, unknown>>>(
      "/api/v1/admin/dashboard/engineer-comparison",
      { params }
    );
    return res.data;
  },
};
