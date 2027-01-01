import { useInfiniteQuery, useQueries, useQuery } from "@tanstack/react-query";
import { apiRequest, API_SUFFIX } from "@/apis";
import { allProofingRows as loadPages } from "@/hooks/proofing-pages";
import { getPage } from "../production/QueuePages";
import type { CustomerAddress } from "@/Schema/customer.schema";
import type { ReadyDesignResponse } from "@/Schema";

export type PoolRow = ReadyDesignResponse & {
  id: number;
  customerId: number;
  designTypeId: number;
  designTypeName?: string | null;
  materialTypeId: number;
};
type Choice = { id: number; name?: string | null };

const pageSize = 100;
export type PoolFilter = {
  customerId?: number;
  search?: string;
  dimensions?: string;
  designTypeId?: number;
  materialTypeId?: number;
  inBinhBai?: boolean;
};

export async function matchingIds(filters: PoolFilter, signal?: AbortSignal) {
  const { data } = await apiRequest.get<number[]>(API_SUFFIX.READY_DESIGNS + "/available-ids", {
    params: filters, signal,
  });
  if (!Array.isArray(data) || !data.every(Number.isInteger) || new Set(data).size !== data.length)
    throw new Error("Danh sách mã thiết kế không hợp lệ");
  return data;
}

function pageOptions(filters: PoolFilter, pageNumber: number, ids?: number[]) {
  const params = { ...filters, ids, pageNumber, pageSize };
  return {
    queryKey: ["ready-designs", "window", params],
    retry: false as const,
    gcTime: 0,
    staleTime: 15000,
    queryFn: async ({ signal }: { signal: AbortSignal }) => {
      const page = await getPage<PoolRow>(API_SUFFIX.READY_DESIGNS, params, signal);
      const count = Math.max(0, Math.min(pageSize, page.total - (pageNumber - 1) * pageSize));
      const byId = new Map(page.items.map(row => [row.id, row]));
      if (page.items.length !== count || byId.size !== count ||
          page.items.some(row => !row.id || !row.customerId || (filters.customerId && row.customerId !== filters.customerId)) ||
          (ids && (count !== ids.length || ids.some(id => !byId.has(id))))) {
        throw new Error("Dữ liệu kho thay đổi, vui lòng tải lại.");
      }
      return { ...page, items: ids ? ids.map(id => byId.get(id)!) : page.items };
    },
  };
}

export function useReadyPool(filters: PoolFilter, reviewing: boolean) {
  const pool = useQuery({ ...pageOptions(filters, 1), enabled: !reviewing });
  const types = useQuery({
    queryKey: ["design-types", "ready-pool"],
    queryFn: ({ signal }) => loadPages<Choice>(API_SUFFIX.DESIGN_TYPES, {}, signal, t => t.id),
  });
  const typeId = filters.designTypeId;
  const materials = useQuery({
    queryKey: ["material-types", "ready-pool", typeId],
    // Include archived entries so older designs remain searchable before scrolling.
    queryFn: ({ signal }) => loadPages<Choice>(
      typeId ? API_SUFFIX.MATERIAL_TYPES_BY_DESIGN_TYPE(typeId) : API_SUFFIX.MATERIAL_TYPES,
      {}, signal, m => m.id,
    ),
  });
  return { pool, types, materials };
}

// Only retain the first page and pages intersecting the virtual viewport.
// A scrollbar jump fetches the destination directly, without fetching intermediate pages.
export function usePoolWindow(
  filters: PoolFilter, range: { index: number }[], first?: { items: PoolRow[]; total: number },
  selection?: { ids: number[]; customerId: number },
) {
  const pages = [...new Set(range.map(r => Math.floor(r.index / pageSize)))];
  const needed = pages.filter(n => selection || n > 0);
  const queries = useQueries({
    queries: needed.map(n => selection ? pageOptions(
      { customerId: selection.customerId }, 1, selection.ids.slice(n * pageSize, (n + 1) * pageSize),
    ) : pageOptions(filters, n + 1)),
  });
  const byPage = new Map(needed.map((n, i) => [n, queries[i].data?.items]));
  if (!selection) byPage.set(0, first?.items);
  const seen = new Set<number>();
  const changed = !selection && queries.some(q => q.data && q.data.total !== first?.total) ||
    [...byPage.values()].some(rows => rows?.some(row => {
      if (seen.has(row.id)) return true;
      seen.add(row.id);
      return false;
    }));
  return {
    row: (index: number) => byPage.get(Math.floor(index / pageSize))?.[index % pageSize],
    failed: changed || queries.some(q => q.isError),
    loading: queries.some(q => q.isLoading),
    retry: () => queries.forEach(q => void q.refetch()),
  };
}

export function usePoolCustomers(search: string, open: boolean) {
  return useInfiniteQuery({
    queryKey: ["customers", "ready-pool", search],
    enabled: open,
    initialPageParam: 1,
    queryFn: ({ signal, pageParam }) => {
      const params = { search: search || undefined, pageNumber: pageParam, pageSize: 100 };
      return getPage<Choice & { code?: string }>(API_SUFFIX.CUSTOMERS, params, signal);
    },
    getNextPageParam: last => last.page < last.totalPages ? last.page + 1 : undefined,
  });
}

export function usePoolAddresses(customerId: number | null) {
  return useQuery({
    queryKey: ["customers", customerId, "addresses", "ready-pool"],
    enabled: !!customerId,
    queryFn: async ({ signal }) => {
      const rows = await loadPages<CustomerAddress>(
        API_SUFFIX.CUSTOMER_ADDRESSES(customerId!), {}, signal, address => address.id!,
      );
      return rows.filter(address => address.isActive !== false);
    },
  });
}
