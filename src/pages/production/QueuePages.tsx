import { useEffect, useMemo } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/http";

type Page<T> = {
  items: T[];
  page?: number;
  pageNumber?: number;
  total?: number;
  totalCount?: number;
  totalPages: number;
};

export async function getPage<T>(url: string, params: { pageNumber: number; pageSize: number }, signal: AbortSignal) {
  const { data } = await apiRequest.get<Page<T>>(url, { params, signal });
  const total = data?.total ?? data?.totalCount;
  const page = data?.page ?? data?.pageNumber ?? params.pageNumber;
  if (!Array.isArray(data?.items) || page !== params.pageNumber || typeof total !== "number" ||
      !Number.isInteger(data.totalPages) || total < 0 || (total > 0 && data.totalPages < 1)) {
    throw new Error("Dữ liệu phân trang không hợp lệ");
  }
  return { items: data.items, page: params.pageNumber, total, totalPages: data.totalPages };
}

// Only the active work queues load successive pages. Never use this for historical data.
export function useQueuePages<T>(
  key: readonly string[], url: string, params: object, idOf: (item: T) => number, enabled: boolean,
) {
  const query = useInfiniteQuery({
    queryKey: [...key, "queue-pages", params],
    enabled,
    initialPageParam: 1,
    staleTime: 0,
    retry: false,
    queryFn: ({ pageParam, signal }) => getPage<T>(url, {
      ...params, pageNumber: pageParam, pageSize: 100,
    }, signal),
    getNextPageParam: (last, pages) =>
      last.items.length && last.page < pages[0].totalPages && last.page < last.totalPages
        ? last.page + 1 : undefined,
  });
  const { data, hasNextPage, isFetching, isError, fetchNextPage } = query;
  useEffect(() => {
    if (enabled && hasNextPage && !isFetching && !isError) {
      void fetchNextPage({ cancelRefetch: false });
    }
  }, [enabled, data, hasNextPage, isFetching, isError, fetchNextPage]);

  const items = useMemo(() => {
    const unique = new Map<number, T>();
    for (const page of data?.pages ?? []) {
      for (const item of page.items) unique.set(idOf(item), item);
    }
    return Array.from(unique.values());
  }, [data, idOf]);
  const total = data?.pages[0]?.total ?? 0;
  // Offset paging can drift if a different operator dispatches an order during a load.
  const inconsistent = !!data && !hasNextPage &&
    (items.length !== total || data.pages.some(page => page.total !== total));
  return {
    items, total,
    failed: isError || inconsistent,
    loading: query.isLoading,
    incomplete: !data || isFetching || isError || inconsistent || hasNextPage,
    refresh: () => query.refetch({ cancelRefetch: false }),
  };
}

export function QueueNotice({ queue }: { queue: ReturnType<typeof useQueuePages> }) {
  if (!queue.incomplete || queue.loading) return null;
  if (!queue.failed && queue.items.length === queue.total) return <p role="status">Đang cập nhật danh sách…</p>;
  if (!queue.failed) return <p role="status">Đang tải {queue.items.length}/{queue.total} bài…</p>;
  return (
    <div role="alert" className="rounded-lg border border-amber-300 bg-amber-50 p-2 text-amber-950">
      {queue.items.length ? "Danh sách chưa đầy đủ hoặc đã thay đổi." : "Không tải được danh sách."}
      <button className="ml-2 font-bold underline" onClick={queue.refresh}>Tải lại danh sách</button>
    </div>
  );
}
