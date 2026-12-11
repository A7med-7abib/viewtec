import { apiClient, buildSpatieQuery, SpatieQueryOptions } from "../client";
import type { AsyncJobCreated, DataResponse, PaginatedResponse } from "@/types/api";

export function createCrudService<T = Record<string, unknown>, TCreate = Partial<T>, TUpdate = Partial<T>>(
  basePath: string
) {
  return {
    async list(query?: SpatieQueryOptions): Promise<PaginatedResponse<T>> {
      const res = await apiClient.get<PaginatedResponse<T>>(basePath, {
        params: buildSpatieQuery(query),
      });
      return res.data;
    },

    async get(id: string | number): Promise<DataResponse<T>> {
      const res = await apiClient.get<DataResponse<T>>(`${basePath}/${id}`);
      return res.data;
    },

    async create(payload: TCreate): Promise<DataResponse<T>> {
      const res = await apiClient.post<DataResponse<T>>(basePath, payload);
      return res.data;
    },

    async update(id: string | number, payload: TUpdate): Promise<DataResponse<T>> {
      const res = await apiClient.put<DataResponse<T>>(`${basePath}/${id}`, payload);
      return res.data;
    },

    async remove(id: string | number): Promise<void> {
      await apiClient.delete(`${basePath}/${id}`);
    },
  };
}

export const doctorsService = {
  ...createCrudService("/api/v1/doctors"),
  async export(params?: Record<string, string | number | boolean>): Promise<DataResponse<AsyncJobCreated>> {
    const res = await apiClient.get<DataResponse<AsyncJobCreated>>(
      "/api/v1/doctors/export",
      { params }
    );
    return res.data;
  },
};

export const centersService = {
  ...createCrudService("/api/v1/centers"),

  async summary(centerId: string | number): Promise<DataResponse<Record<string, unknown>>> {
    const res = await apiClient.get<DataResponse<Record<string, unknown>>>(
      `/api/v1/centers/${centerId}/summary`
    );
    return res.data;
  },

  async export(params?: Record<string, string | number | boolean>): Promise<DataResponse<AsyncJobCreated>> {
    const res = await apiClient.get<DataResponse<AsyncJobCreated>>(
      "/api/v1/centers/export",
      { params }
    );
    return res.data;
  },

  staff: (centerId: string | number) =>
    createCrudService(`/api/v1/centers/${centerId}/staff`),
  async syncStaff(
    centerId: string | number,
    staff: Array<Record<string, unknown>>
  ): Promise<DataResponse<Record<string, unknown>>> {
    const res = await apiClient.put<DataResponse<Record<string, unknown>>>(
      `/api/v1/centers/${centerId}/staff`,
      { staff }
    );
    return res.data;
  },
  async createDemo(
    centerId: string | number,
    payload: Record<string, unknown>
  ): Promise<DataResponse<Record<string, unknown>>> {
    const res = await apiClient.post<DataResponse<Record<string, unknown>>>(
      `/api/v1/centers/${centerId}/demos`,
      payload
    );
    return res.data;
  },
  products: (centerId: string | number) =>
    createCrudService(`/api/v1/centers/${centerId}/products`),
  competitors: (centerId: string | number) =>
    createCrudService(`/api/v1/centers/${centerId}/competitors`),
};

export const placesService = {
  async resolve(input: string): Promise<DataResponse<Record<string, unknown>>> {
    const res = await apiClient.post<DataResponse<Record<string, unknown>>>(
      "/api/v1/places/resolve",
      { input }
    );
    return res.data;
  },

  async search(q: string): Promise<DataResponse<Array<Record<string, unknown>>>> {
    const res = await apiClient.get<DataResponse<Array<Record<string, unknown>>>>(
      "/api/v1/places/search",
      { params: { q } }
    );
    return res.data;
  },

  async details(placeId: string): Promise<DataResponse<Record<string, unknown>>> {
    const res = await apiClient.get<DataResponse<Record<string, unknown>>>(
      `/api/v1/places/${encodeURIComponent(placeId)}`
    );
    return res.data;
  },
};

export const productsService = {
  ...createCrudService("/api/v1/products"),

  async uploadImage(
    productId: string | number,
    file: File
  ): Promise<DataResponse<Record<string, unknown>>> {
    const formData = new FormData();
    formData.append("image", file);
    const res = await apiClient.post<DataResponse<Record<string, unknown>>>(
      `/api/v1/products/${productId}/image`,
      formData,
      {
        headers: { "Content-Type": "multipart/form-data" },
      }
    );
    return res.data;
  },
};
