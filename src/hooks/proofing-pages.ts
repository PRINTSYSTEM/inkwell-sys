import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/http";
import { API_SUFFIX } from "@/apis";
import type { DesignTypeResponse, MaterialTypeResponse } from "@/Schema";

type Page<T> = { items: T[]; page?: number; total: number; totalPages: number };

// Validate raw pages before applying availability, side and material rules.
// A missing/duplicated page must never become a successful partial result.
export async function allProofingRows<T>(
  url: string, params: object, signal: AbortSignal, key: (item: T) => number | string,
) {
  const rows = new Map<string | number, T>();
  let total: number | undefined;
  let pages: number | undefined;
  for (let pageNumber = 1; ; pageNumber++) {
    const { data } = await apiRequest.get<Page<T>>(url, {
      params: { ...params, pageNumber, pageSize: 100 }, signal,
    });
    total ??= data.total;
    pages ??= data.totalPages;
    if (!Number.isInteger(total) || total < 0 || !Number.isInteger(pages) || pages < 0 ||
        (total > 0 && pages === 0) || total !== data.total ||
        pages !== data.totalPages || (data.page != null && data.page !== pageNumber) ||
        !Array.isArray(data.items) || (!data.items.length && total > 0)) {
      throw new Error("Danh sách đã thay đổi trong khi tải.");
    }
    for (const item of data.items) {
      const id = key(item);
      if (id == null || rows.has(id)) throw new Error("Dữ liệu bị trùng hoặc thiếu mã.");
      rows.set(id, item);
    }
    if (pageNumber >= pages) break;
  }
  if (rows.size !== total) throw new Error("Chưa tải đủ dữ liệu.");
  return Array.from(rows.values());
}

export function useProofingTypes() {
  return useQuery({
    queryKey: ["design-types", "proofing-active"],
    queryFn: async ({ signal }) => ({
      items: await allProofingRows<DesignTypeResponse>(API_SUFFIX.DESIGN_TYPES, { status: "active" }, signal, t => t.id),
    }),
  });
}

export function useProofingMaterials() {
  return useQuery({
    queryKey: ["material-types", "proofing-active"],
    queryFn: async ({ signal }) => ({
      items: await allProofingRows<MaterialTypeResponse>(API_SUFFIX.MATERIAL_TYPES, { status: "active" }, signal, t => t.id),
    }),
  });
}

type Order = import("@/Schema/proofing-order.schema").ProofingOrderResponse;
type Filters = { code?: string; materialTypeId?: number };

export function useProofingWork(status: "not_completed" | "production_returned", filters: Filters, enabled: boolean) {
  const params = { ...filters, status };
  return useQuery({
    queryKey: ["proofing-orders", "list", "all", params],
    enabled,
    retry: false,
    queryFn: async ({ signal }) => {
      const items = await allProofingRows<Order>(API_SUFFIX.PROOFING_ORDERS, params, signal, row => row.id);
      return { items, total: items.length };
    },
  });
}

export function useCompletedProofingPage(filters: Filters & { pageNumber: number; fromDate?: string; toDate?: string }) {
  const params = { ...filters, status: "completed", pageSize: 10 };
  return useQuery({
    queryKey: ["proofing-orders", "list", params],
    queryFn: async ({ signal }) => (await apiRequest.get<Page<Order>>(API_SUFFIX.PROOFING_ORDERS, { params, signal })).data,
  });
}
