import { apiClient, API_BASE_URL } from "../client";
import type {
  DataResponse,
  ExportJobResult,
  PaginatedResponse,
  VoiceTargetType,
  VoiceTranscriptionResult,
} from "@/types/api";

export const voiceService = {
  async list(params?: {
    status?: "queued" | "processing" | "completed" | "failed";
    target_type?: VoiceTargetType;
    target_id?: number;
    per_page?: number;
  }): Promise<PaginatedResponse<VoiceTranscriptionResult>> {
    const res = await apiClient.get<PaginatedResponse<VoiceTranscriptionResult>>(
      "/api/v1/voice/transcriptions",
      { params }
    );
    return res.data;
  },

  async transcribe(params: {
    audio: Blob;
    filename?: string;
    context: string;
    language: "ar" | "en";
    duration_ms?: number;
    target_type?: VoiceTargetType;
    target_id?: number;
    target_field?: string;
  }): Promise<DataResponse<VoiceTranscriptionResult>> {
    const formData = new FormData();
    formData.append("audio", params.audio, params.filename ?? "recording.webm");
    formData.append("context", params.context);
    formData.append("language", params.language);
    if (params.duration_ms !== undefined) {
      formData.append("duration_ms", String(Math.max(1, Math.round(params.duration_ms))));
    }
    if (params.target_type) {
      formData.append("target_type", params.target_type);
    }
    if (params.target_id !== undefined && params.target_id > 0) {
      formData.append("target_id", String(params.target_id));
    }
    if (params.target_field) {
      formData.append("target_field", params.target_field);
    }

    const res = await apiClient.post<DataResponse<VoiceTranscriptionResult>>(
      "/api/v1/voice/transcriptions",
      formData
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
