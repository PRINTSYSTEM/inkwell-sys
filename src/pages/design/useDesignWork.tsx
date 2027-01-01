import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useDebounce } from "use-debounce";
import { format } from "date-fns";
import type { DateRange } from "react-day-picker";
import { Calendar, ChevronLeft, ChevronRight } from "lucide-react";
import { DateRangePicker } from "@/components/forms/DateRangePicker";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { API_SUFFIX } from "@/apis";
import { useAuth } from "@/hooks/use-auth";
import { apiRequest } from "@/lib/http";
import type { DesignResponse } from "@/Schema";
import { getPage } from "../production/QueuePages";
import { monthRange, useVietnamDay } from "../production/printDates";

const workUrl = API_SUFFIX.DESIGNS + "/work";
const pageSize = 10;
type Summary = {
  createdToday: number;
  byStatus: Record<string, number>;
  confirmedByType: Record<number, number>;
};
type Options = {
  designTypeId?: number;
  sortColumn?: string;
  sortOrder?: string;
};

export function useDesignWork(
  mine: boolean,
  input: string,
  options: Options = {},
) {
  const { user } = useAuth();
  const [search] = useDebounce(input.trim(), 300);
  const today = useVietnamDay();
  const [status, setStatus] = useState("all");
  const [chosen, setChosen] = useState<string>();
  const [range, setRange] = useState<DateRange>();
  const [allTime, setAllTime] = useState(true);
  const month = chosen ?? today.slice(0, 7);
  const [year, monthNumber] = month.split("-");
  const global = !!search && allTime;
  const dates = global
    ? {}
    : range?.from
      ? {
          fromDate: format(range.from, "yyyy-MM-dd"),
          toDate: format(range.to ?? range.from, "yyyy-MM-dd"),
        }
      : !year
        ? {}
        : monthNumber
          ? monthRange(month)
          : { fromDate: year + "-01-01", toDate: year + "-12-31" };
  const scope = {
    mine,
    section: "combined",
    ...dates,
    search: search || undefined,
    designTypeId: options.designTypeId,
  };
  const params = {
    ...scope,
    ...options,
    status: status === "all" ? undefined : status,
  };
  const key = ["designs", mine ? "my" : "all", "work", String(user?.id)];
  const signature = JSON.stringify([key, params, today]);
  const [position, setPosition] = useState({ signature, page: 1 });
  const page = position.signature === signature ? position.page : 1;
  const queryParams = { ...params, pageNumber: page, pageSize };
  const result = useQuery({
    queryKey: [...key, queryParams, today],
    queryFn: ({ signal }) =>
      getPage<DesignResponse>(workUrl, queryParams, signal),
    retry: false,
    staleTime: 0,
  });
  const summary = useQuery({
    queryKey: [...key, "summary", scope, today],
    queryFn: async ({ signal }) =>
      (
        await apiRequest.get<Summary>(workUrl + "/summary", {
          params: scope,
          signal,
        })
      ).data,
    retry: false,
    staleTime: 0,
  });
  const tableContainerRef = useRef<HTMLDivElement>(null);
  const pages = Math.max(1, result.data?.totalPages ?? 1);
  const total = result.data?.total ?? 0;
  const go = (next: number) => {
    if (Number.isInteger(next) && next >= 1 && next <= pages)
      setPosition({ signature, page: next });
  };
  useEffect(() => {
    if (position.signature !== signature || (result.data && page > pages))
      setPosition({ signature, page: 1 });
  }, [signature, position.signature, result.data, page, pages]);
  useEffect(() => {
    tableContainerRef.current?.scrollTo(0, 0);
  }, [signature, page]);
  useEffect(() => {
    if (!search) setAllTime(true);
  }, [search]);
  const pick = (value: string) => {
    setChosen(value);
    setRange(undefined);
    if (search) setAllTime(false);
  };
  const calendar = (
    <>
      {mine && (
        <Calendar className="w-3.5 h-3.5 text-muted-foreground mr-0.5" />
      )}
      <Select
        value={monthNumber || "all"}
        onValueChange={(v) =>
          pick(v === "all" ? year : (year || today.slice(0, 4)) + "-" + v)
        }
      >
        <SelectTrigger
          aria-label="Tháng tạo"
          className={
            mine
              ? "w-[100px] h-8 text-xs bg-card"
              : "h-9 text-sm w-[110px] shrink-0"
          }
        >
          <SelectValue placeholder="Tháng" />
        </SelectTrigger>
        <SelectContent className="max-h-[460px]">
          <SelectItem value="all">Tất cả tháng</SelectItem>
          {Array.from({ length: 12 }, (_, i) => (
            <SelectItem key={i} value={String(i + 1).padStart(2, "0")}>
              Tháng {i + 1}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select
        value={year || "all"}
        onValueChange={(v) =>
          pick(v === "all" ? "" : v + (monthNumber ? "-" + monthNumber : ""))
        }
      >
        <SelectTrigger
          aria-label="Năm tạo"
          className={
            mine
              ? "w-[82px] h-8 text-xs bg-card"
              : "h-9 text-sm w-[82px] shrink-0"
          }
        >
          <SelectValue placeholder="Năm" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">Tất cả</SelectItem>
          {Array.from({ length: Number(today.slice(0, 4)) - 1898 }, (_, i) =>
            String(Number(today.slice(0, 4)) + 1 - i),
          ).map((y) => (
            <SelectItem key={y} value={y}>
              {y}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </>
  );
  const datePicker = (
    <>
      <DateRangePicker
        value={range}
        onValueChange={(value) => {
          setRange(value);
          if (search) setAllTime(false);
        }}
        placeholder="Chọn khoảng ngày"
        showClear
        className={
          mine
            ? "w-[238px] h-9 text-sm bg-card"
            : "h-9 text-sm flex-1 min-w-[200px] bg-card"
        }
      />
      {search && (
        <label className="flex items-center gap-1 text-xs">
          <input
            type="checkbox"
            checked={global}
            onChange={(e) => setAllTime(e.target.checked)}
          />
          Tìm tất cả thời gian
        </label>
      )}
    </>
  );
  const notice = (result.isError || summary.isError) && (
    <div role="alert" className="p-2 text-xs text-red-700 bg-red-50">
      Chưa tải đủ dữ liệu.{" "}
      <button
        className="underline"
        onClick={() => {
          void result.refetch();
          void summary.refetch();
        }}
      >
        Thử lại
      </button>
    </div>
  );
  const pagination = total > 0 && (
    <div className="flex items-center justify-between px-3 py-2 border-t shrink-0 bg-background">
      <div className="text-xs text-muted-foreground">
        Hiển thị{" "}
        <b>
          {(page - 1) * pageSize + 1} - {Math.min(total, page * pageSize)}
        </b>{" "}
        trong tổng số <b>{total}</b> thiết kế
      </div>
      <nav className="flex items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          className="h-8"
          disabled={page === 1}
          onClick={() => go(page - 1)}
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Trang trước</span>
        </Button>
        <label className="flex items-center gap-1 text-xs text-muted-foreground">
          Trang{" "}
          <Input
            key={page}
            type="number"
            min="1"
            max={pages}
            aria-label="Số trang"
            className="w-14 h-8 text-center text-xs"
            defaultValue={page}
            onBlur={(e) => {
              go(Number(e.target.value));
              e.target.value = String(page);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.currentTarget.blur();
            }}
          />{" "}
          / {pages}
        </label>
        <Button
          variant="outline"
          size="sm"
          className="h-8"
          disabled={page === pages}
          onClick={() => go(page + 1)}
        >
          <span className="hidden sm:inline">Trang sau</span>
          <ChevronRight className="h-3.5 w-3.5" />
        </Button>
      </nav>
    </div>
  );
  const stats = summary.data;
  return {
    items: result.data?.items ?? [],
    total: result.isError ? "–" : total,
    loading: result.isLoading,
    status,
    setStatus,
    calendar,
    datePicker,
    notice,
    pagination,
    tableContainerRef,
    custom: !!range || chosen !== undefined,
    empty: result.isError
      ? "Chưa tải đủ dữ liệu."
      : "Không tìm thấy thiết kế phù hợp.",
    stats,
    count: (value: string) => (stats ? (stats.byStatus[value] ?? 0) : "–"),
    reset: () => {
      setChosen(undefined);
      setRange(undefined);
      setStatus("all");
      setAllTime(true);
    },
  };
}
