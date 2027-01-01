import { useDesignWork } from "./useDesignWork";
import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { StatusBadge } from "@/components/ui/status-badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Search,
  Package,
  Plus,
  Eye,
} from "lucide-react";
import { useFilters, useUsers, useUpdateDesign, useAuth, useReprintDesign } from "@/hooks";
import { useDesignTypeList } from "@/hooks/use-design-type";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import type { DesignResponse } from "@/Schema";
import { DesignCreateDialog } from "@/components/design";
import { ImageViewerDialog } from "@/components/design/image-viewer-dialog";
import { designStatusConfig, designStatusLabels } from "@/lib/status-utils";
import { formatImageUrl } from "@/lib/utils";
import {
  Table,
  TableHeader,
  TableRow,
  TableHead,
  TableBody,
  TableCell,
} from "@/components/ui/table";
import { TableSkeleton } from "@/components/ui/skeleton-components";
import { SortControls, type SortOrder } from "@/components/ui/sort-controls";

type DesignWithSearch = DesignResponse & {
  designerFullName: string;
  customerName: string;
};

export default function AllDesignsPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const { data: designTypesData } = useDesignTypeList({ status: "active" });
  const designTypes = useMemo(() => {
    return Array.isArray(designTypesData)
      ? designTypesData
      : (designTypesData as any)?.items || [];
  }, [designTypesData]);
  const [filterState, filterActions] = useFilters({
    initialFilters: {},
    initialSearch: "",
    initialSort: {
      field: "createdAt",
      order: "desc",
    },
    persistKey: "designs-work-list",
  });

  const work = useDesignWork(false, filterState.searchQuery, {
    designTypeId: filterState.filters["designTypeId"]?.value as number | undefined,
    sortColumn: filterState.sortBy || undefined,
    sortOrder: filterState.sortOrder,
  });
  const { items: designs, total: totalCount, loading: isLoading, tableContainerRef } = work;
  const todayCreatedCount = work.stats?.createdToday ?? "–";
  const totalReturnedCount = work.count("returned");
  const confirmedCount = work.count("confirmed_for_printing");

  // Designers list for assignment
  const { data: designersData } = useUsers({ role: "design", pageSize: 100 });
  const designers = designersData?.items || [];

  const { user } = useAuth();
  const isDesignLeadOrAdmin = user?.role === "design_lead" || user?.role === "admin";
  const canCreateDesign = user?.role === "admin" || user?.role === "manager" || user?.role === "design" || user?.role === "design_lead";

  const { mutate: updateDesign, isPending: updatingDesign } = useUpdateDesign();

  // Reprint dialog state
  const [reprintDialogOpen, setReprintDialogOpen] = useState(false);
  const [reprintQuantity, setReprintQuantity] = useState<number | undefined>(1000);
  const [reprintNotes, setReprintNotes] = useState<string>("");
  const [reprintTargetId, setReprintTargetId] = useState<number | null>(null);
  const reprintDesignMutation = useReprintDesign();
  const [viewingImage, setViewingImage] = useState<{ url: string; title?: string } | null>(null);

  const handleReprintSubmit = async () => {
    if (!reprintTargetId || !reprintQuantity || reprintQuantity <= 0) return;
    try {
      await reprintDesignMutation.mutate({
        id: reprintTargetId,
        quantity: reprintQuantity,
        notes: reprintNotes.trim() || undefined
      });
      setReprintDialogOpen(false);
      setReprintTargetId(null);
      setReprintNotes("");
    } catch (err) {
      // error handled in hook
    }
  };

  // map thêm field để hiển thị (tên designer, tên khách hàng...)
  const designsWithSearch: DesignWithSearch[] = useMemo(
    () =>
      designs.map((d) => ({
        ...d,
        designerFullName: d.designer?.fullName ?? "",
        customerName: d.customer?.name ?? d.customer?.companyName ?? "",
      })),
    [designs]
  );

  const handleSearchChange = (value: string) => {
    filterActions.setSearch(value);
  };

  const handleTypeChange = (value: string) => {
    if (value === "all") {
      filterActions.removeFilter("designTypeId");
    } else {
      filterActions.setFilter("designTypeId", Number(value), "eq");
    }
  };

  const handleSortColumnChange = (value: string) => {
    const next = value.trim();
    if (!next) {
      filterActions.clearSort();
    } else {
      filterActions.setSort(next, filterState.sortOrder);
    }
  };

  const handleSortOrderChange = (value: SortOrder) => {
    if (!filterState.sortBy) return;
    filterActions.setSort(filterState.sortBy, value);
  };

  // giá trị đang chọn cho Select (đọc từ filterState)
  const typeFilterValue =
    (
      filterState.filters["designTypeId"]?.value as number | undefined
    )?.toString() ?? "all";

  return (
    <div className="h-full flex flex-col overflow-y-auto bg-background">
      {/* Header */}
      <div className="flex flex-wrap gap-3 items-center md:justify-between mb-4 shrink-0">
        <div>
          <h1 className="text-2xl font-bold text-foreground">
            Danh sách thiết kế
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Tổng số: {isLoading ? "…" : totalCount} thiết kế
            {filterState.activeFiltersCount > 0 && (
              <> · {filterState.activeFiltersCount} bộ lọc đang áp dụng</>
            )}
          </p>
        </div>

        {/* Micro Stats Panel (optimized inside header to save space) */}
        <div className="flex items-center gap-1.5 p-1 bg-slate-50/50 dark:bg-slate-900/40 border rounded-xl shadow-sm md:mx-4 max-w-full overflow-x-auto shrink-0 select-none">
          {/* Stat 1: Created Today */}
          <div className="flex flex-col items-center justify-center min-w-[64px] h-8 px-2 border rounded bg-blue-50/20 border-blue-200/40 dark:bg-blue-950/10 dark:border-blue-900/30">
            <span className="text-[8px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider leading-none whitespace-nowrap">
              Tạo hôm nay
            </span>
            <span className="text-xs font-black text-blue-600 dark:text-blue-400 mt-0.5 leading-none">
              {todayCreatedCount}
            </span>
          </div>

          <button type="button" aria-pressed={work.status === "returned"} onClick={() => work.setStatus(work.status === "returned" ? "all" : "returned")} className="flex flex-col items-center justify-center min-w-[64px] h-8 px-2 border rounded bg-red-50/20 border-red-200/40 dark:bg-red-950/10 dark:border-red-900/30">
            <span className="text-[8px] font-bold text-red-500 uppercase tracking-wider leading-none whitespace-nowrap">
              Bị trả về
            </span>
            <span className="text-xs font-black text-red-600 dark:text-red-400 mt-0.5 leading-none">
              {totalReturnedCount}
            </span>
          </button>


          <div className="h-6 w-[1px] bg-slate-200 dark:bg-slate-800 shrink-0 mx-0.5" />

          {/* Stat 3: Total Confirmed */}
          <div className="flex flex-col items-center justify-center min-w-[64px] h-8 px-2 border rounded bg-emerald-100/30 border-emerald-300 dark:bg-emerald-950/20 dark:border-emerald-800">
            <span className="text-[8px] font-bold text-emerald-850 dark:text-emerald-300 uppercase tracking-wider leading-none whitespace-nowrap">
              Đã chốt in
            </span>
            <span className="text-xs font-black text-emerald-700 dark:text-emerald-400 mt-0.5 leading-none">
              {confirmedCount}
            </span>
          </div>

          <div className="h-6 w-[1px] bg-slate-200 dark:bg-slate-800 shrink-0 mx-0.5" />

          {/* 6 Design Types Stats for Confirmed */}
          {designTypes.map((type: any) => {
            const count = work.stats ? work.stats.confirmedByType[type.id] ?? 0 : "–";
            return (
              <div
                key={type.id}
                className="flex flex-col items-center justify-center min-w-[64px] h-8 px-2 border rounded bg-emerald-50/20 border-emerald-200/40 dark:bg-emerald-950/10 dark:border-emerald-900/30"
                title={`Chốt in: ${type.name}`}
              >
                <span className="text-[8px] font-bold text-emerald-800 dark:text-emerald-300 uppercase tracking-wider leading-none whitespace-nowrap">
                  {type.name}
                </span>
                <span className="text-xs font-black text-emerald-600 dark:text-emerald-400 mt-0.5 leading-none">
                  {count}
                </span>
              </div>
            );
          })}
        </div>

        {canCreateDesign && (
          <Button
            onClick={() => setCreateDialogOpen(true)}
            className="gap-2 font-semibold shadow-md shrink-0 animate-in fade-in duration-300 h-9"
          >
            <Plus className="h-4 w-4" />
            Tạo thiết kế mới
          </Button>
        )}
      </div>

      {work.notice}
      {/* Filters */}
      <Card className="p-3 mb-3 shrink-0">
        <CardContent className="p-0">
          <div className="flex flex-wrap items-center gap-2">
            {/* Search - Compact fixed width */}
            <div className="relative w-[250px] shrink-0">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                placeholder="Tìm kiếm..."
                value={filterState.searchQuery}
                onChange={(e) => handleSearchChange(e.target.value)}
                className="pl-9 h-9 text-sm"
              />
            </div>

            {/* Status filter */}
            <Select
              value={work.status}
              onValueChange={work.setStatus}
            >
              <SelectTrigger className="h-9 text-sm w-[160px] shrink-0">
                <SelectValue placeholder="Trạng thái" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Tất cả trạng thái</SelectItem>
                {Object.entries(designStatusLabels).filter(([key]) => key in designStatusConfig).map(([key, label]) => (
                  <SelectItem key={key} value={key}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {/* Type filter */}
            <Select value={typeFilterValue} onValueChange={handleTypeChange}>
              <SelectTrigger className="h-9 text-sm w-[105px] shrink-0">
                <SelectValue placeholder="Loại" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Tất cả loại</SelectItem>
                {designTypes.map((type: any) => (
                  <SelectItem key={type.id} value={type.id.toString()}>
                    {type.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {work.datePicker}
            {work.calendar}
            {/* Sort (server-side) */}
            <div className="shrink-0">
              <SortControls
                sortColumn={filterState.sortBy ?? ""}
                sortOrder={filterState.sortOrder}
                onSortColumnChange={handleSortColumnChange}
                onSortOrderChange={handleSortOrderChange}
                onClear={() => {
                  filterActions.clearSort();
                }}
                options={[
                  { value: "createdAt", label: "Ngày tạo" },
                  { value: "code", label: "Mã thiết kế" },
                  { value: "status", label: "Trạng thái" },
                  { value: "designTypeId", label: "Loại thiết kế" },
                ]}
                placeholder="Sắp xếp theo"
                columnSelectWidth="w-[150px]"
                orderSelectWidth="w-[120px]"
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Designs Table */}
      <Card className="flex-1 flex flex-col min-h-48 overflow-hidden">
        <CardContent className="p-0 flex-1 flex flex-col min-h-48 overflow-hidden">
          <div ref={tableContainerRef} className="overflow-auto flex-1 relative">
            <table className="w-full caption-bottom text-sm">
              <TableHeader className="sticky top-0 bg-background z-10">
                <TableRow>
                  <TableHead className="h-9 text-sm font-bold w-12">
                    Ảnh
                  </TableHead>
                  <TableHead className="h-9 text-sm font-bold min-w-[115px] whitespace-nowrap">
                    Mã thiết kế
                  </TableHead>
                  <TableHead className="h-9 text-sm font-bold min-w-[125px] whitespace-nowrap">
                    Mã đơn hàng
                  </TableHead>
                  <TableHead className="h-9 text-sm font-bold min-w-[240px]">
                    Tên thiết kế
                  </TableHead>
                  <TableHead className="h-9 text-sm font-bold min-w-[130px]">
                    Khách hàng
                  </TableHead>
                  {/* Yêu cầu column hidden per request */}
                  <TableHead className="h-9 text-sm font-bold min-w-[110px] whitespace-nowrap">
                    Trạng thái
                  </TableHead>
                  <TableHead className="h-9 text-sm font-bold min-w-[155px] whitespace-nowrap">Người thiết kế</TableHead>
                  <TableHead className="h-9 text-sm font-bold min-w-[70px] whitespace-nowrap">
                    Loại
                  </TableHead>
                  <TableHead className="h-9 text-sm font-bold min-w-[135px] whitespace-nowrap">
                    Kích thước
                  </TableHead>
                  <TableHead className="h-9 text-sm font-bold min-w-[160px] max-w-[220px]">
                    Ghi chú
                  </TableHead>
                  <TableHead className="h-9 text-sm font-bold text-right whitespace-nowrap">
                    Thao tác
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableSkeleton cols={11} rows={10} rowHeight="h-14" />
                ) : designsWithSearch.length > 0 ? (
                  designsWithSearch.map((design) => (
                    <TableRow
                      key={design.id}
                      className={`cursor-pointer hover:bg-muted/50 h-14 ${design.status === "returned" && `bg-red-50`}`}
                      onClick={() => navigate(`/design/detail/${design.id}`)}
                    >
                      <TableCell className="py-2">
                        {(() => {
                          const rawThumb = design.designThumbnailUrl || (design as any).thumbnailUrl || (design as any).files?.[0]?.thumbnailUrl || design.designImageUrl || design.designFileUrl;
                          const rawFull = design.designImageUrl || design.designFileUrl || (design as any).files?.[0]?.fileUrl || rawThumb;
                          const thumbUrl = formatImageUrl(rawThumb);
                          const fullUrl = formatImageUrl(rawFull);
                          if (!thumbUrl) return <span className="text-muted-foreground" aria-label="Chưa có ảnh">—</span>;

                          return (
                            <div
                              className="w-10 h-10 rounded-md overflow-hidden bg-muted/20 flex items-center justify-center group relative cursor-pointer"
                              onClick={(e) => {
                                e.stopPropagation();
                                if (fullUrl) {
                                  setViewingImage({
                                    url: fullUrl,
                                    title: design.designName || ""
                                  });
                                }
                              }}
                            >
                              <img
                                src={thumbUrl}
                                alt={design.designName || "image"}
                                loading="lazy"
                                decoding="async"
                                className="w-full h-full object-cover"
                              />
                              <div className="absolute inset-0 flex items-center justify-center bg-black/30 opacity-0 group-hover:opacity-100 transition-opacity">
                                <Eye className="w-4 h-4 text-white" />
                              </div>
                            </div>
                          );
                        })()}
                      </TableCell>
                      <TableCell className="py-3 font-semibold text-sm min-w-[115px] whitespace-nowrap">
                        {design.code?.startsWith("NHAP") ? (
                          <Badge variant="outline" className="bg-orange-50/80 dark:bg-orange-950/30 text-orange-600 dark:text-orange-400 border-orange-200/80 dark:border-orange-900/50 font-semibold px-2 py-0.5 rounded whitespace-nowrap">
                            {design.code}
                          </Badge>
                        ) : (
                          <span>{design.code || `DES-${design.id}`}</span>
                        )}
                      </TableCell>
                      <TableCell className="py-3 min-w-[125px] whitespace-nowrap">
                        {design.latestOrderCode ? (
                          <Badge
                            variant="outline"
                            className="font-mono font-semibold text-xs whitespace-nowrap inline-block"
                          >
                            {design.latestOrderCode}
                          </Badge>
                        ) : (
                          <span className="font-medium text-muted-foreground">—</span>
                        )}
                      </TableCell>
                      <TableCell className="py-3 text-xs font-semibold leading-snug min-w-[240px]">
                        <div
                          className="break-words"
                          title={design.designName || "—"}
                        >
                          {design.designName || "—"}
                        </div>
                      </TableCell>
                      <TableCell className="py-3 text-sm font-semibold min-w-[130px] max-w-[180px]">
                        <div
                          className="truncate"
                          title={
                            design.customer?.name ||
                            design.customer?.companyName ||
                            "—"
                          }
                        >
                          {design.customer?.name ||
                            design.customer?.companyName ||
                            "—"}
                        </div>
                      </TableCell>
                      {/* Removed requirements column (moved to detail) */}
                      <TableCell className="py-3 min-w-[110px] whitespace-nowrap">
                        <StatusBadge
                          status={design.status || ""}
                          label={
                            designStatusLabels[design.status || ""] ||
                            design.status ||
                            "N/A"
                          }
                        />
                      </TableCell>
                      <TableCell className="py-3 text-xs font-semibold min-w-[155px]">
                        {isDesignLeadOrAdmin ? (
                          <div onClick={(e) => e.stopPropagation()}>
                            <Select
                              value={
                                design.assignedDesignerId != null
                                  ? design.assignedDesignerId.toString()
                                  : design.designer?.id != null
                                    ? design.designer.id.toString()
                                    : "__none__"
                              }
                              onValueChange={(val) => {
                                const assignedId = val === "__none__" ? null : Number(val);
                                updateDesign({ id: design.id, data: { assignedDesignerId: assignedId } } as any);
                              }}
                            >
                              <SelectTrigger className="h-8 text-xs w-[145px]">
                                <SelectValue placeholder="Chọn designer" />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="__none__">(Chưa gán)</SelectItem>
                                {designers.map((d) => (
                                  <SelectItem key={d.id} value={d.id.toString()}>
                                    {d.fullName}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                        ) : (
                          <div className="truncate whitespace-nowrap">{design.designer?.fullName || '—'}</div>
                        )}
                      </TableCell>
                      <TableCell className="py-3 text-sm font-semibold min-w-[70px] whitespace-nowrap">
                        {design.designType?.name || "—"}
                      </TableCell>
                      <TableCell className="py-3 min-w-[135px] whitespace-nowrap">
                        <div className="flex items-center gap-1 font-mono text-xs font-semibold whitespace-nowrap">
                          <span>
                            {[design.length, design.width, design.height].filter(value => value != null).join(" × ") || "—"}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="py-3 text-xs text-muted-foreground min-w-[160px] max-w-[220px] break-words" title={design.notes || ""}>
                        {design.notes || "—"}
                      </TableCell>
                      <TableCell className="py-3 text-right">
                        {design.status === "confirmed_for_printing" ? (
                          <div onClick={(e) => e.stopPropagation()}>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setReprintTargetId(design.id);
                                setReprintQuantity(1000);
                                setReprintNotes("");
                                setReprintDialogOpen(true);
                              }}
                              className="h-8"
                            >
                              Tái bản
                            </Button>
                          </div>
                        ) : (
                          <span className="text-sm text-muted-foreground">—</span>
                        )}
                      </TableCell>
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell colSpan={11} className="text-center py-12">
                      <div className="flex flex-col items-center justify-center text-muted-foreground">
                        <Package className="h-10 w-10 mb-2 opacity-50" />
                        {work.empty}
                      </div>
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </table>
          </div>

          {viewingImage && (
            <ImageViewerDialog
              open={!!viewingImage}
              onOpenChange={(open) => { if (!open) setViewingImage(null); }}
              imageUrl={viewingImage.url}
              title={viewingImage.title}
            />
          )}

          {work.pagination}
        </CardContent>
      </Card>
      <DesignCreateDialog
        open={createDialogOpen}
        onOpenChange={setCreateDialogOpen}
        onSuccess={() => {
          queryClient.invalidateQueries({ queryKey: ["designs"] });
        }}
      />
      {/* Reprint Dialog (from list) */}
      <Dialog open={reprintDialogOpen} onOpenChange={setReprintDialogOpen}>
        <DialogContent className="max-w-md bg-background border border-border shadow-2xl rounded-2xl p-6">
          <DialogHeader className="pb-3 border-b border-border/40">
            <DialogTitle className="text-lg font-bold bg-gradient-to-r from-primary to-indigo-600 bg-clip-text text-transparent">
              Yêu cầu tái bản thiết kế
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground mt-1">
              Nhập số lượng sản phẩm cần sản xuất thêm cho thiết kế này. Hệ thống sẽ tạo một yêu cầu in mới trong kho sẵn sàng.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4 text-sm">
            <div className="space-y-2">
              <Label className="font-semibold text-foreground">Số lượng tái bản *</Label>
              <Input
                type="number"
                min="1"
                placeholder="VD: 1000"
                value={reprintQuantity || ""}
                onChange={(e) => setReprintQuantity(Number(e.target.value))}
                className="h-11 bg-background"
              />
            </div>
            <div className="space-y-2">
              <Label className="font-semibold text-foreground">Ghi chú tái bản</Label>
              <Textarea
                placeholder="Nhập lý do hoặc yêu cầu tái bản đặc biệt nếu có..."
                value={reprintNotes}
                onChange={(e) => setReprintNotes(e.target.value)}
                className="min-h-[80px] bg-background"
              />
            </div>
          </div>
          <DialogFooter className="pt-3 border-t border-border/40 gap-2 shrink-0">
            <Button
              variant="outline"
              onClick={() => setReprintDialogOpen(false)}
              disabled={reprintDesignMutation.loading}
            >
              Hủy bỏ
            </Button>
            <Button
              onClick={handleReprintSubmit}
              disabled={reprintDesignMutation.loading || !reprintQuantity || reprintQuantity <= 0}
              className="font-semibold"
            >
              {reprintDesignMutation.loading ? "Đang xử lý..." : "Xác nhận tái bản"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
