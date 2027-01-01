import { useEffect, useState } from "react";
import { DatePicker } from "@/components/ui/date-picker";
import { monthRange, shiftMonth, useVietnamDay } from "./printDates";
import { useQuery } from "@tanstack/react-query";
import { getPage } from "./QueuePages";
import { API_SUFFIX } from "@/apis";
import type { PrintOrderResponse } from "@/Schema/print-order.schema";

const pageSize = 30;
const control = "rounded-md border border-slate-200 bg-white px-2 py-1 text-xs hover:bg-slate-50 disabled:opacity-50";

export function useHistoryView(active: boolean, search: string, designTypeId?: number) {
  return usePagedHistory<PrintOrderResponse>(active, search, designTypeId, {
    key: "print-orders", url: API_SUFFIX.PRINT_ORDERS, label: "in", tab: "completed",
  });
}

export function usePagedHistory<T>(active: boolean, search: string, designTypeId: number | undefined,
  { key, url, label, tab }: { key: string; url: string; label: string; tab?: "completed" }) {
  const today = useVietnamDay();
  const [chosenMonth, setChosenMonth] = useState<string>();
  const [custom, setCustom] = useState<ReturnType<typeof monthRange>>();
  const [allTime, setAllTime] = useState(false);
  const month = chosenMonth ?? today.slice(0, 7);
  const range = custom ?? monthRange(month);
  const globalSearch = allTime && !!search;
  const fromDate = globalSearch ? undefined : range.fromDate || undefined;
  const toDate = globalSearch ? undefined : range.toDate || undefined;
  const invalid = !!(fromDate && toDate && fromDate > toDate);
  const scope = JSON.stringify([search, designTypeId, fromDate, toDate]);
  const [position, setPosition] = useState({ scope, page: 1 });
  const page = position.scope === scope ? position.page : 1;
  const go = (next: number) => setPosition({ scope, page: next });
  const params = {
    tab, pageNumber: page, pageSize, designTypeId,
    search: search || undefined, fromDate, toDate,
  };
  const query = useQuery({
    queryKey: [key, "completed-pages", url, params],
    enabled: active && !invalid,
    queryFn: ({ signal }) => getPage<T>(url, params, signal),
    retry: false,
    staleTime: 0,
  });
  const lastPage = Math.max(1, query.data?.totalPages ?? 1);
  useEffect(() => {
    if (position.scope !== scope || (query.data && page > lastPage)) {
      setPosition({ scope, page: 1 });
    }
  }, [scope, position.scope, query.data, page, lastPage]);
  useEffect(() => {
    if (!search) setAllTime(false);
  }, [search]);

  const pickMonth = (value?: string) => {
    setChosenMonth(value);
    setCustom(undefined);
    setAllTime(false);
  };
  const controls = (
    <div className="flex flex-wrap items-center gap-1.5 text-xs">
      <div className="flex items-center gap-1">
        <button className={control} aria-label="Tháng trước" onClick={() => pickMonth(shiftMonth(month, -1))}>‹</button>
        <input type="month" aria-label={"Tháng hoàn thành " + label} className={control}
          value={custom || globalSearch ? "" : month} min="1900-01" max="9998-12"
          onChange={e => { if (e.target.validity.valid) pickMonth(e.target.value || undefined); }} />
        <button className={control} aria-label="Tháng sau" onClick={() => pickMonth(shiftMonth(month, 1))}>›</button>
        <button className={control} onClick={() => pickMonth()}>Tháng này</button>
      </div>
      {!globalSearch && (
        <div className="flex flex-wrap items-center gap-1">
          <DatePicker value={range.fromDate} placeholder="Từ ngày" allowClear
            className="h-7 w-32 text-[11px]" onChange={val => setCustom({ ...range, fromDate: val || "" })} />
          <span>–</span>
          <DatePicker value={range.toDate} placeholder="Đến ngày" allowClear
            className="h-7 w-32 text-[11px]" onChange={val => setCustom({ ...range, toDate: val || "" })} />
          <button className={control} onClick={() => setCustom({ fromDate: today, toDate: today })}>Hôm nay</button>
          <button className={control} onClick={() => setCustom({
            fromDate: new Date(Date.parse(today) - 6 * 86400000).toISOString().slice(0, 10), toDate: today,
          })}>7 ngày</button>
        </div>
      )}
      {search && <label className="flex items-center gap-1">
        <input type="checkbox" checked={globalSearch} onChange={e => setAllTime(e.target.checked)} />
        Tìm tất cả thời gian
      </label>}
    </div>
  );
  const total = query.data?.total ?? 0;
  const navigation = total > 0 && (
    <nav aria-label={"Phân trang " + label} className="flex flex-wrap items-center justify-between gap-2">
      <span>{(page - 1) * pageSize + 1}–{Math.min(page * pageSize, total)} / {total} bài</span>
      <div className="flex items-center gap-2">
        <button className={control} disabled={page <= 1} onClick={() => go(page - 1)}>Trang trước</button>
        <span>Trang {page} / {lastPage}</span>
        <button className={control} disabled={page >= lastPage} onClick={() => go(page + 1)}>Trang sau</button>
      </div>
    </nav>
  );
  const empty = (
    <div className="space-y-2 rounded-xl border bg-white p-6 text-center text-slate-600">
      <p>{search || designTypeId != null || custom
        ? "Không có bài hoàn thành phù hợp với bộ lọc."
        : "Chưa có bài hoàn thành trong tháng " + month.split("-").reverse().join("/") + "."}</p>
      {!globalSearch && <button className={control} onClick={() => pickMonth(shiftMonth(month, -1))}>
        Xem tháng {shiftMonth(month, -1).split("-").reverse().join("/")}
      </button>}
    </div>
  );
  return { controls, navigation, empty, query, invalid, fromDate, toDate };
}
