import { apiClient } from "../client";
import { createCrudService } from "./masterData";
import type { AsyncJobCreated, DataResponse } from "@/types/api";

function notifyCalendarChanged() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("viewtec:calendar-refresh"));
  }
}

function withCalendarRefresh<T extends ReturnType<typeof createCrudService>>(service: T): T {
  return {
    ...service,
    async create(payload: Record<string, unknown>) {
      const res = await service.create(payload);
      notifyCalendarChanged();
      return res;
    },
    async update(id: string | number, payload: Record<string, unknown>) {
      const res = await service.update(id, payload);
      notifyCalendarChanged();
      return res;
    },
    async remove(id: string | number) {
      await service.remove(id);
      notifyCalendarChanged();
    },
  };
}

export const demosService = withCalendarRefresh(createCrudService("/api/v1/demos"));

export const visitsService = createCrudService("/api/v1/visits");

export const calendarService = {
  async get(params?: {
    week?: string;
    from?: string;
    to?: string;
    engineer_id?: string | number;
    scope?: "me" | "team";
  }): Promise<{
    items?: Array<Record<string, unknown>>;
    tasks?: Array<Record<string, unknown>>;
    demos?: Array<Record<string, unknown>>;
    conferences?: Array<Record<string, unknown>>;
    data?: Record<string, unknown>;
  }> {
    const res = await apiClient.get("/api/v1/calendar", { params });
    const raw = (res.data ?? {}) as Record<string, unknown>;
    if (raw.data && typeof raw.data === "object" && !Array.isArray(raw.data)) {
      return raw.data as {
        items?: Array<Record<string, unknown>>;
        tasks?: Array<Record<string, unknown>>;
        demos?: Array<Record<string, unknown>>;
        conferences?: Array<Record<string, unknown>>;
      };
    }
    return raw as {
      items?: Array<Record<string, unknown>>;
      tasks?: Array<Record<string, unknown>>;
      demos?: Array<Record<string, unknown>>;
      conferences?: Array<Record<string, unknown>>;
    };
  },
};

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
  ...withCalendarRefresh(createCrudService("/api/v1/conferences")),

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
