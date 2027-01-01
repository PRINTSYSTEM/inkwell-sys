import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useDebounce } from "use-debounce";
import { API_SUFFIX } from "@/apis";
import { useAuth } from "@/hooks/use-auth";
import { apiRequest } from "@/lib/http";
import type { DesignResponse } from "@/Schema";
import { QueueNotice, getPage, useQueuePages } from "../production/QueuePages";
import { monthRange, shiftMonth, useVietnamDay } from "../production/printDates";

const workUrl = API_SUFFIX.DESIGNS + "/work";
const designId = (item: DesignResponse) => item.id;
const archived = (status: string) => status === "confirmed_for_printing" || status === "cancelled";
const button = "rounded-md border bg-card px-2 py-1 text-xs hover:bg-muted disabled:opacity-50";
const pageSize = 30;
type Summary = {
  createdToday: number;
  byStatus: Record<string, number>;
  confirmedByType: Record<number, number>;
};

export function useDesignWork(mine: boolean, input: string, options: {
  designTypeId?: number; sortColumn?: string; sortOrder?: string;
} = {}) {
  const { user } = useAuth();
  const [search] = useDebounce(input.trim(), 300);
  const today = useVietnamDay();
  const [history, setHistory] = useState(false);
  const [status, setStatus] = useState("all");
  const [chosen, setChosen] = useState<string>();
  const [range, setRange] = useState<ReturnType<typeof monthRange>>();
  const [allTime, setAllTime] = useState(false);
  const month = chosen ?? today.slice(0, 7);
  const global = allTime && !!search;
  const dates = range ?? monthRange(month);
  const fromDate = history && !global ? dates.fromDate || undefined : undefined;
  const toDate = history && !global ? dates.toDate || undefined : undefined;
  const invalid = !!(fromDate && toDate && fromDate > toDate);
  const scope = { mine, history, fromDate, toDate, search: search || undefined, designTypeId: options.designTypeId };
  const params = { ...scope, ...options, status: status === "all" ? undefined : status };
  const key = ["designs", mine ? "my" : "all", "work", String(user?.id)];
  const signature = JSON.stringify(params);
  const [position, setPosition] = useState({ signature, page: 1 });
  const page = position.signature === signature ? position.page : 1;
  const go = (next: number) => setPosition({ signature, page: next });
  const tableContainerRef = useRef<HTMLDivElement>(null);
  const queue = useQueuePages(key, workUrl, params, designId, !history);
  const result = useQuery({
    queryKey: [...key, "history", params, page],
    queryFn: ({ signal }) => getPage<DesignResponse>(workUrl, { ...params, pageNumber: page, pageSize }, signal),
    enabled: history && !invalid, retry: false, staleTime: 0,
  });
  const summary = useQuery({
    queryKey: [...key, "summary", scope, today],
    queryFn: async ({ signal }) => (await apiRequest.get<Summary>(workUrl + "/summary", { params: scope, signal })).data,
    enabled: !invalid, retry: false, staleTime: 0,
  });
  const total = history ? result.data?.total ?? 0 : queue.total;
  const pages = Math.max(1, result.data?.totalPages ?? 1);
  const items = history ? result.data?.items ?? [] : queue.items;
  useEffect(() => {
    if (position.signature !== signature || (result.data && page > pages))
      setPosition({ signature, page: 1 });
  }, [signature, position.signature, result.data, page, pages]);
  useEffect(() => { tableContainerRef.current?.scrollTo(0, 0); }, [signature, page]);
  useEffect(() => { if (!search) setAllTime(false); }, [search]);
  const pick = (value?: string) => {
    setChosen(value);
    setRange(undefined);
    setAllTime(false);
  };
  const previous = shiftMonth(month, -1);
  const refresh = () => {
    if (invalid) return;
    void summary.refetch();
    void (history ? result.refetch() : queue.refresh());
  };
  const controls = (
    <div className="flex flex-wrap items-center gap-2 mb-2 text-xs shrink-0">
      <div className="inline-flex gap-1 rounded-lg bg-muted p-1">
        {[false, true].map(h => (
          <button key={String(h)} aria-pressed={history === h}
            className={"rounded-md px-3 py-1.5 font-semibold " + (history === h ? "bg-background text-primary shadow-sm" : "")}
            onClick={() => { if (history !== h) { setHistory(h); setStatus("all"); } }}>
            {h ? "Lịch sử chốt in và hủy" : "Đang xử lý"}
          </button>
        ))}
      </div>
      {history && <>
        <span>Ngày cập nhật</span>
        <div className="inline-flex items-center gap-1">
          <button className={button} aria-label="Tháng trước" disabled={month <= "1900-01"} onClick={() => pick(previous)}>‹</button>
          <input className={button} aria-label="Tháng cập nhật" type="month" value={range || global ? "" : month}
            min="1900-01" max="9998-12" onChange={e => { if (e.target.validity.valid) pick(e.target.value || undefined); }} />
          <button className={button} aria-label="Tháng sau" disabled={month >= "9998-12"} onClick={() => pick(shiftMonth(month, 1))}>›</button>
          <button className={button} onClick={() => pick()}>Tháng này</button>
        </div>
        {!global && <div className="inline-flex items-center gap-1">
          <input type="date" aria-label="Từ ngày" className={button} value={dates.fromDate}
            onChange={e => setRange({ ...dates, fromDate: e.target.value })} />
          <span>–</span>
          <input type="date" aria-label="Đến ngày" className={button} value={dates.toDate}
            onChange={e => setRange({ ...dates, toDate: e.target.value })} />
        </div>}
        {search && <label className="flex items-center gap-1">
          <input type="checkbox" checked={global} onChange={e => setAllTime(e.target.checked)} /> Tìm tất cả thời gian
        </label>}
      </>}
      <button className={button + " ml-auto"} onClick={refresh} disabled={invalid}>Làm mới</button>
      {!history && <QueueNotice queue={queue} />}
      {summary.isError && <span role="alert">Chưa tải được thống kê. <button className="underline" onClick={() => void summary.refetch()}>Tải lại thống kê</button></span>}
    </div>
  );
  const empty = invalid ? <p role="alert">Ngày bắt đầu phải trước hoặc bằng ngày kết thúc.</p>
    : history && result.isError ? <p role="alert">Không tải được lịch sử. <button className="underline" onClick={refresh}>Thử lại</button></p>
    : !history && queue.failed ? null
    : history && !range && !global && !search && !options.designTypeId && status === "all" ?
      <div className="space-y-2"><p>Chưa có thiết kế trong tháng {month.split("-").reverse().join("/")}.</p>
        <button className={button} onClick={() => pick(previous)}>Xem tháng {previous.split("-").reverse().join("/")}</button>
      </div> : "Không tìm thấy thiết kế phù hợp.";
  const [pageInput, setPageInput] = useState("1");
  useEffect(() => setPageInput(String(page)), [page]);
  const jump = () => {
    const next = Number(pageInput);
    if (Number.isInteger(next) && next >= 1 && next <= pages) go(next);
    else setPageInput(String(page));
  };
  const pagination = history && !invalid && !result.isError && total > 0 && (
    <nav className="flex flex-wrap justify-between items-center gap-2 border-t p-2 text-xs">
      <span>{(page - 1) * pageSize + 1}–{Math.min(total, page * pageSize)} / {total} thiết kế</span>
      <div className="flex items-center gap-2">
        <button className={button} disabled={page <= 1} onClick={() => go(page - 1)}>Trang trước</button>
        <label>Trang <input className="w-14 rounded border bg-background px-1 py-1 text-center"
          aria-label="Số trang" inputMode="numeric" value={pageInput}
          onChange={e => setPageInput(e.target.value)} onBlur={jump}
          onKeyDown={e => { if (e.key === "Enter") e.currentTarget.blur(); }} /> / {pages}</label>
        <button className={button} disabled={page >= pages} onClick={() => go(page + 1)}>Trang sau</button>
      </div>
    </nav>
  );
  const stats = summary.data;
  return { items, total, history, status, setStatus, controls, pagination, empty, tableContainerRef,
    loading: history ? result.isLoading : queue.loading,
    accepts: (value: string) => archived(value) === history,
    stats, count: (value: string) => stats ? stats.byStatus[value] ?? 0 : "–",
    reset: () => { setStatus("all"); pick(); },
  };
}
