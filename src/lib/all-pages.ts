import { apiRequest } from "@/lib/http";

export type Page<T> = { items: T[]; page?: number; total: number; totalPages: number };

// A missing/duplicated page must never become a successful partial result.
export async function allPages<T>(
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
