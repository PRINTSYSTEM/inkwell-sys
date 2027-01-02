import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Bell, CheckCheck, Check, Clock3, Search, Trash2, AlertTriangle, FileText, ChevronLeft, ChevronRight } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { vi } from "date-fns/locale";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { useInbox, itemKey, typeName, urgent, inboxError, type InboxItem, type InboxAction } from "@/hooks/use-inbox";
import { cn } from "@/lib/utils";

const tabs = ["Tất cả", "Chưa đọc", "Đã đọc"];
const cleanup = [
  [0, "Xóa tất cả đã đọc"], [7, "Xóa thông báo cũ hơn 7 ngày"],
  [30, "Xóa thông báo cũ hơn 30 ngày"], [90, "Xóa thông báo cũ hơn 90 ngày"],
] as const;
const selectClass = "h-9 min-w-0 rounded-md border bg-background px-2 text-sm focus:ring-2 focus:ring-primary";

export default function NotificationCenter() {
  const [page, setPage] = useState(1);
  const [tab, setTab] = useState(0);
  const [type, setType] = useState("");
  const [input, setInput] = useState("");
  const [search, setSearch] = useState("");
  const [detail, setDetail] = useState<InboxItem | null>(null);
  const location = useLocation();
  const navigate = useNavigate();
  useEffect(() => {
    if (location.state?.detail) {
      setDetail(location.state.detail);
      navigate(location.pathname, { replace: true, state: null });
    }
  }, [location, navigate]);
  const [confirm, setConfirm] = useState<InboxAction | null>(null);
  useEffect(() => {
    const timer = setTimeout(() => { setSearch(input.trim()); setPage(1); }, 300);
    return () => clearTimeout(timer);
  }, [input]);
  const { data, isLoading, isFetching, error, refetch, change, openItem, isConnected } = useInbox({
    page, size: 15, isRead: tab === 0 ? undefined : tab === 2, search: search || undefined, type: type || undefined,
  });
  useEffect(() => {
    if (data && page !== data.page) setPage(data.page);
  }, [data, page]);
  const busy = change.isPending;
  const types = (data?.types ?? []).map(t => ({ key: (t.debt ? "debt:" : "system:") + t.type, label: typeName(t) }))
    .sort((a,b) => a.label.localeCompare(b.label, "vi"));
  const pending = confirm && "item" in confirm ? confirm.item : undefined;
  const days = confirm?.kind === "cleanup" ? confirm.days : undefined;
  const allRead = confirm?.kind === "read-all";
  const title = pending ? "Xóa thông báo này?" : allRead ? "Đánh dấu tất cả là đã đọc?"
    : days ? "Xóa thông báo cũ hơn " + days + " ngày?" : "Xóa tất cả thông báo đã đọc?";
  return (
    <main className="mx-auto max-w-6xl space-y-4 p-3 md:p-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-bold"><Bell className="h-5 w-5" />Trung tâm thông báo</h1>
          <div className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
            <span className={cn("h-2 w-2 rounded-full", isConnected ? "bg-emerald-500" : "bg-amber-500")} />
            {isConnected ? "Đang kết nối" : "Chưa kết nối trực tiếp"}
            {data && <span>· {data.unread} chưa đọc</span>}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" disabled={busy || !data?.unread} onClick={() => setConfirm({ kind: "read-all" })}>
            <CheckCheck className="mr-1 h-4 w-4" />Đọc tất cả
          </Button>
          <select aria-label="Dọn thông báo" className={selectClass} disabled={busy || !data} value=""
            onChange={e => {
              const option = cleanup.find(([d]) => String(d) === e.target.value);
              if (option) setConfirm({ kind: "cleanup", days: option[0] });
            }}>
            <option value="" disabled>Dọn thông báo</option>
            {cleanup.map(([d,label]) => <option value={d} key={d}>{label}</option>)}
          </select>
        </div>
      </header>

      <div className="flex flex-wrap items-center gap-2 rounded-xl border bg-card p-2.5">
        <div className="flex rounded-lg bg-muted p-1">
          {tabs.map((text,i) => <button key={text} aria-pressed={tab === i}
            onClick={() => { setTab(i); setPage(1); }}
            className={cn("rounded-md px-3 py-1.5 text-sm", tab === i ? "bg-background font-semibold shadow-sm" : "text-muted-foreground")}>{text}</button>)}
        </div>
        <label className="relative min-w-[180px] flex-1">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input type="search" value={input} onChange={e => setInput(e.target.value)} className="h-9 pl-9"
            placeholder="Tìm nội dung, mã bài…" aria-label="Tìm thông báo" />
        </label>
        <select className={cn(selectClass, "max-w-full")} aria-label="Loại thông báo" value={type}
          onChange={e => { setType(e.target.value); setPage(1); }}>
          <option value="">Tất cả loại</option>
          {type && !types.some(t => t.key === type) && <option value={type}>Loại đã chọn</option>}
          {types.map(t => <option key={t.key} value={t.key}>{t.label}</option>)}
        </select>
      </div>

      <section className="divide-y overflow-hidden rounded-xl border bg-card" aria-busy={isFetching}>
        {error ? <div role="alert" className="space-y-2 p-6 text-center text-sm text-destructive">
          <p>{inboxError(error, "tải thông báo")}</p><Button variant="outline" onClick={() => refetch()}>Tải lại</Button>
        </div> : isLoading ? <p className="p-8 text-center">Đang tải thông báo…</p> :
          !data?.items.length ? <div className="p-10 text-center text-sm text-muted-foreground">Không có thông báo phù hợp.</div> :
          data.items.map(n => {
            const late = urgent(n);
            const Icon = late ? AlertTriangle : n.debt ? FileText : Bell;
            const date = new Date(n.createdAt);
            return <article key={itemKey(n)} className={cn("flex items-center gap-1 border-l-[3px] pr-2 hover:bg-muted/60",
              n.isRead ? "border-l-transparent" : "border-l-primary bg-primary/5", late && !n.isRead && "border-l-red-500 bg-red-50/60")}>
              <button className="flex min-w-0 flex-1 items-start gap-3 px-3 py-3 text-left" onClick={() => openItem(n, () => setDetail(n))}>
                <span className={cn("mt-0.5 rounded-lg p-2", late ? "bg-red-100 text-red-700" : n.isRead ? "bg-muted text-muted-foreground" : "bg-amber-100 text-amber-800")}><Icon className="h-4 w-4" /></span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    {!n.isRead && <span aria-label="Chưa đọc" className="h-2 w-2 rounded-full bg-primary" />}
                    <span className={cn("break-words text-sm", n.isRead ? "font-medium" : "font-bold", late && "text-red-700")}>{n.title || typeName(n)}</span>
                    {late && <span className="rounded bg-red-100 px-1.5 py-0.5 text-[11px] font-semibold text-red-800">Cần xử lý</span>}
                    <time className="ml-auto flex items-center gap-1 text-xs text-muted-foreground" title={date.toLocaleString("vi-VN")}>
                      <Clock3 className="h-3 w-3" />{isNaN(date.getTime()) ? "Chưa rõ thời gian" : formatDistanceToNow(date, { locale: vi, addSuffix: true })}
                    </time>
                  </span>
                  <span className="mt-0.5 line-clamp-2 break-words text-[13px] text-foreground/80">{n.message}</span>
                </span>
              </button>
              <div className="flex w-16 shrink-0 justify-end">
                {!n.isRead && <Button variant="ghost" size="icon" className="h-8 w-8" title="Đánh dấu đã đọc" aria-label="Đánh dấu đã đọc"
                  disabled={busy} onClick={() => change.mutate({ kind: "read", item: n })}><Check className="h-4 w-4" /></Button>}
                <Button variant="ghost" size="icon" className="h-8 w-8 text-red-600 hover:bg-red-50 hover:text-red-800" title="Xóa thông báo" aria-label="Xóa thông báo"
                  disabled={busy} onClick={() => setConfirm({ kind: "hide", item: n })}><Trash2 className="h-4 w-4" /></Button>
              </div>
            </article>;
          })}
      </section>
      {data && <footer className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
        <span>{data.total} thông báo</span>
        <div className="flex items-center gap-3">
          <Button variant="outline" size="icon" aria-label="Trang trước" disabled={data.page <= 1} onClick={() => setPage(data.page - 1)}><ChevronLeft className="h-4 w-4" /></Button>
          Trang {data.page} / {data.totalPages}
          <Button variant="outline" size="icon" aria-label="Trang sau" disabled={data.page >= data.totalPages} onClick={() => setPage(data.page + 1)}><ChevronRight className="h-4 w-4" /></Button>
        </div>
      </footer>}

      <Dialog open={!!detail} onOpenChange={open => !open && setDetail(null)}>
        <DialogContent><DialogHeader><DialogTitle>{detail?.title || "Thông báo"}</DialogTitle>
          <DialogDescription className="max-h-[60vh] overflow-auto whitespace-pre-wrap break-words">{detail?.message}</DialogDescription>
        </DialogHeader></DialogContent>
      </Dialog>
      <Dialog open={!!confirm} onOpenChange={open => { if (!open && !busy) { change.reset(); setConfirm(null); } }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>
              {pending ? (pending.debt ? "Công nợ" : "Hệ thống") + " · #" + pending.id + " · " + new Date(pending.createdAt).toLocaleString("vi-VN")
                : "Áp dụng cho tất cả các trang, cả thông báo hệ thống và công nợ, kể cả ngoài bộ lọc hiện tại."}
            </DialogDescription>
          </DialogHeader>
          {pending && <div className="max-h-40 overflow-auto break-words rounded-lg bg-muted p-3 text-sm"><strong>{pending.title}</strong><p>{pending.message}</p></div>}
          {!!days && <p className="font-semibold text-red-700">Bao gồm cả thông báo chưa đọc đã quá {days} ngày.</p>}
          <p className="text-sm">{allRead ? "Chỉ thay đổi trạng thái đọc của bạn." : "Chỉ xóa khỏi hộp thư của bạn. Dữ liệu nghiệp vụ và thông báo của người khác vẫn được giữ nguyên."}</p>
          {change.error && <p className="text-sm text-destructive" role="alert">{inboxError(change.error, allRead ? "đánh dấu đã đọc" : "xóa thông báo")}</p>}
          <DialogFooter>
            <Button variant="outline" disabled={busy} onClick={() => { change.reset(); setConfirm(null); }}>Hủy</Button>
            <Button variant={allRead ? "default" : "destructive"} disabled={busy} onClick={() => confirm && change.mutate(confirm, { onSuccess: () => setConfirm(null) })}>
              {busy ? "Đang xử lý…" : allRead ? "Đánh dấu đã đọc" : "Xác nhận xóa"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  );
}
