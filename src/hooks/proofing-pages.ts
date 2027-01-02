import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/http";
import { API_SUFFIX } from "@/apis";
import type { DesignTypeResponse, MaterialTypeResponse } from "@/Schema";

import { type Page, allPages as allProofingRows } from "@/lib/all-pages";
export { allProofingRows };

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
