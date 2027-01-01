import { useDesignWork } from "./useDesignWork";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { cn, formatImageUrl } from "@/lib/utils";
import {
  Search,
  Filter,
  Clock,
  Palette,
  Edit3,
  AlertCircle,
  CheckCircle2,
  Plus,
  ExternalLink,
  ImageIcon,
  SlidersHorizontal,
  Eye,
  RotateCcw,
  XCircle,
  type LucideIcon,
} from "lucide-react";

import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { TableSkeleton } from "@/components/ui/skeleton-components";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { ImageViewerDialog } from "@/components/design/image-viewer-dialog";

import { useReprintDesign } from "@/hooks";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { useQueryClient } from "@tanstack/react-query";
import { DesignCreateDialog } from "@/components/design";
import type { DesignResponse } from "@/Schema";
import {
  designStatusConfig,
  formatDate,
  type DesignStatusKey,
} from "@/lib/status-utils";

// Icon mapping for design statuses
const DESIGN_STATUS_ICONS: Record<DesignStatusKey, LucideIcon> = {
  received_info: Clock,
  designing: Palette,
  editing: Edit3,
  waiting_for_customer_approval: AlertCircle,
  confirmed_for_printing: CheckCircle2,
  returned: RotateCcw,
  cancelled: XCircle,
};

// Main Page Component
export default function MyWorkPage() {
  const navigate = useNavigate();
  // State
  const [searchQuery, setSearchQuery] = useState("");
  const queryClient = useQueryClient();
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  // Reprint dialog state (from list)
  const [reprintDialogOpen, setReprintDialogOpen] = useState(false);
  const [reprintQuantity, setReprintQuantity] = useState<number | undefined>(1000);
  const [reprintNotes, setReprintNotes] = useState<string>("");
  const [reprintTargetId, setReprintTargetId] = useState<number | null>(null);
  const reprintDesignMutation = useReprintDesign();
  const [viewingImage, setViewingImage] = useState<{ url: string; title?: string } | null>(null);

  const work = useDesignWork(true, searchQuery);
  const { status: statusFilter, setStatus: setStatusFilter, items: filteredDesigns,
    loading: isLoading, tableContainerRef } = work;
  const statuses = (Object.keys(designStatusConfig) as DesignStatusKey[]);
  const total = work.stats ? Object.values(work.stats.byStatus).reduce((n, count) => n + count, 0) : "–";

  const getStatusInfo = (design: DesignResponse) => {
    const status = (design.status || "received_info") as DesignStatusKey;
    const config =
      designStatusConfig[status] || designStatusConfig.received_info;
    const Icon = DESIGN_STATUS_ICONS[status] || Clock;
    return { status, config, Icon };
  };

  return (
    <div className="h-full flex flex-col overflow-y-auto bg-background">
      {/* Header */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between mb-4 shrink-0">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Công việc của tôi
          </h1>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {work.calendar}
          <Button
            onClick={() => setCreateDialogOpen(true)}
            className="gap-2 font-semibold shadow-md shrink-0 h-8 text-sm"
          >
            <Plus className="h-4 w-4" />
            Tạo thiết kế mới
          </Button>
        </div>
      </div>

      {work.notice}
      {/* Stats Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2 mb-3 shrink-0 px-3">
        <Card
          className={`cursor-pointer transition-all p-1 px-1.5 border hover:border-slate-350 ${statusFilter === "all" ? "ring-2 ring-primary bg-slate-50 dark:bg-slate-900" : "hover:shadow-md bg-card"
            }`}
          onClick={() => {
            setStatusFilter("all");
          }}
        >
          <CardContent className="p-0 flex items-center justify-between h-full min-h-[26px] px-0.5 gap-1">
            <span className="text-[10px] font-bold text-foreground truncate">
              Tổng cộng
            </span>
            <span className="text-[11px] font-extrabold text-foreground ml-1 shrink-0 bg-muted px-1.5 py-0.2 rounded">
              {total}
            </span>
          </CardContent>
        </Card>

        {statuses.map((key) => {
          const config = designStatusConfig[key];
          const count = work.count(key);
          const Icon = DESIGN_STATUS_ICONS[key];
          const isActive = statusFilter === key;

          let cardBgAndBorder = "";
          let badgeStyle = "bg-muted text-foreground";

          if (key === "confirmed_for_printing") {
            cardBgAndBorder = isActive
              ? "ring-2 ring-emerald-500 bg-emerald-50 border-emerald-500 dark:bg-emerald-950/30 dark:border-emerald-600"
              : "border-emerald-200 bg-emerald-50/30 hover:bg-emerald-50 dark:bg-emerald-950/10 dark:border-emerald-900/40";
            badgeStyle = "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200 font-extrabold border border-emerald-200 dark:border-emerald-800";
          } else if (key === "returned") {
            cardBgAndBorder = isActive
              ? "ring-2 ring-red-500 bg-red-50 border-red-500 dark:bg-red-950/30 dark:border-red-600"
              : "border-red-200 bg-red-50/30 hover:bg-red-50 dark:bg-red-950/10 dark:border-red-900/40";
            badgeStyle = "bg-red-100 text-red-800 dark:bg-red-900/60 dark:text-red-200 font-extrabold border border-red-200 dark:border-red-800";
          } else if (key === "received_info") {
            cardBgAndBorder = isActive
              ? "ring-2 ring-blue-500 bg-blue-50 border-blue-500 dark:bg-blue-950/30 dark:border-blue-600"
              : "border-blue-200 bg-blue-50/30 hover:bg-blue-50 dark:bg-blue-950/10 dark:border-blue-900/40";
            badgeStyle = "bg-blue-100 text-blue-800 dark:bg-blue-900/60 dark:text-blue-200 font-extrabold border border-blue-200 dark:border-blue-800";
          } else {
            cardBgAndBorder = isActive
              ? `ring-2 ring-primary ${config.bgColor}`
              : `border bg-card/60 hover:bg-card ${config.bgColor}/40`;
          }

          return (
            <Card
              key={key}
              className={cn("cursor-pointer transition-all p-1 px-1.5", cardBgAndBorder)}
              onClick={() => {
                setStatusFilter(key);
              }}
            >
              <CardContent className="p-0 flex items-center justify-between h-full min-h-[26px] px-0.5 gap-1">
                <div className="flex items-center gap-1 min-w-0">
                  <Icon className="w-3 h-3 text-muted-foreground shrink-0" />
                  <span className="text-[10px] font-bold text-foreground truncate">
                    {config.label}
                  </span>
                </div>
                <span className={cn("text-[11px] font-extrabold px-1.5 py-0.2 rounded shrink-0", badgeStyle)}>
                  {count}
                </span>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Toolbar */}
      <div className="flex flex-wrap gap-2 items-center bg-card border rounded-lg p-3 mb-3 shrink-0">
        {/* Search */}
        <div className="relative flex-1 min-w-[210px] max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
          <Input
            placeholder="Tìm theo mã, tên, loại thiết kế..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9 h-9 text-sm"
          />
        </div>

        {/* Filters */}
        <div className="flex items-center gap-2">
          {work.datePicker}
          <Select
            value={statusFilter}
            onValueChange={(v) => {
              setStatusFilter(v);
            }}
          >
            <SelectTrigger className="w-[180px] h-9 text-sm">
              <Filter className="w-3.5 h-3.5 mr-2" />
              <SelectValue placeholder="Lọc trạng thái" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tất cả trạng thái</SelectItem>
              {statuses.map(
                (key) => (
                  <SelectItem key={key} value={key}>
                    {designStatusConfig[key].label}
                  </SelectItem>
                )
              )}
            </SelectContent>
          </Select>

          {(searchQuery || statusFilter !== "all" || work.custom) && (
              <Button
                variant="ghost"
                size="sm"
                className="h-9 text-xs"
                onClick={() => {
                  setSearchQuery("");
                  work.reset();
                }}
              >
                <SlidersHorizontal className="w-3.5 h-3.5 mr-1.5" />
                Xóa lọc
              </Button>
            )}
        </div>
      </div>

      {/* Table */}
      <Card className="flex-1 flex flex-col min-h-48 overflow-hidden">
        <div ref={tableContainerRef} className="overflow-auto flex-1 relative">
          <table className="w-full caption-bottom text-sm">
            <TableHeader className="sticky top-0 bg-background z-10">
              <TableRow>
                <TableHead className="h-9 text-sm font-bold w-12">Ảnh</TableHead>
                <TableHead className="h-9 text-sm font-bold">
                  Mã thiết kế
                </TableHead>
                <TableHead className="h-9 text-sm font-bold min-w-[250px] lg:min-w-[300px]">
                  Tên thiết kế
                </TableHead>
                <TableHead className="h-9 text-sm font-bold">Loại</TableHead>
                <TableHead className="h-9 text-sm font-bold">
                  Chất liệu
                </TableHead>
                <TableHead className="h-9 text-sm font-bold">
                  Kích thước
                </TableHead>
                <TableHead className="h-9 text-sm font-bold">
                  Trạng thái
                </TableHead>
                <TableHead className="h-9 text-sm font-bold">
                  Cập nhật
                </TableHead>
                <TableHead className="h-9 text-sm font-bold text-right">Thao tác</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableSkeleton cols={9} rows={10} rowHeight="h-14" />
              ) : filteredDesigns.length > 0 ? (
                filteredDesigns.map((design) => {
                  const { config, Icon } = getStatusInfo(design);

                  return (
                    <TableRow
                      key={design.id}
                      className={cn("hover:bg-muted/50 cursor-pointer h-14", design.status === "returned" && "bg-red-50 dark:bg-red-950/30")}
                      onClick={() => navigate(`/design/detail/${design.id}`)}
                    >
                      {/* Image thumbnail */}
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
                      {/* Code */}
                      <TableCell className="py-3">
                        <span className="font-semibold text-sm text-primary">
                          {design.code || `DES-${design.id}`}
                        </span>
                      </TableCell>

                      {/* Name */}
                      <TableCell className="py-3 min-w-[250px] lg:min-w-[300px]">
                        <p className="font-semibold text-sm line-clamp-2 break-words">
                          {design.designName || "Chưa đặt tên"}
                        </p>
                      </TableCell>

                      {/* Design Type */}
                      <TableCell className="py-3">
                        <span className="text-sm font-semibold">
                          {design.designType?.name || "—"}
                        </span>
                      </TableCell>

                      {/* Material Type */}
                      <TableCell className="py-3">
                        <span className="text-sm font-semibold">
                          {design.materialType?.name || "—"}
                        </span>
                      </TableCell>

                      {/* Dimensions */}
                      <TableCell className="py-3">
                        <span className="text-sm font-mono font-semibold">
                          {[design.length, design.width, design.height].filter(value => value != null).join(" × ") || "—"}
                        </span>
                      </TableCell>

                      {/* Status */}
                      <TableCell className="py-3">
                        <Badge
                          className={`${config.color} border text-xs font-medium`}
                        >
                          <Icon className="w-3 h-3 mr-1" />
                          {config.label}
                        </Badge>
                      </TableCell>

                      {/* Updated At */}
                      <TableCell className="py-3">
                        <span className="text-sm font-medium text-muted-foreground">
                          {formatDate(design.updatedAt ?? design.createdAt)}
                        </span>
                      </TableCell>
                      {/* Actions */}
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
                  );
                })
              ) : (
                <TableRow>
                  <TableCell colSpan={9} className="text-center py-12">
                    <div className="flex flex-col items-center justify-center text-muted-foreground">
                      <Palette className="w-10 h-10 mb-2 opacity-50" />
                      {work.empty}
                    </div>
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </table>
        </div>

        {work.pagination}
      </Card>
      <DesignCreateDialog
        open={createDialogOpen}
        onOpenChange={setCreateDialogOpen}
        onSuccess={() => {
          queryClient.invalidateQueries({ queryKey: ["designs"] });
        }}
      />
      {viewingImage && (
        <ImageViewerDialog
          open={!!viewingImage}
          onOpenChange={(open) => { if (!open) setViewingImage(null); }}
          imageUrl={viewingImage.url}
          title={viewingImage.title}
        />
      )}
      {/* Reprint Dialog (from my work list) */}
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
              onClick={async () => {
                if (!reprintTargetId || !reprintQuantity || reprintQuantity <= 0) return;
                try {
                  await reprintDesignMutation.mutate({
                    id: reprintTargetId,
                    quantity: reprintQuantity,
                    notes: reprintNotes.trim() || undefined
                  });
                  setReprintDialogOpen(false);
                  setReprintTargetId(null);
                } catch (err) {
                  // handled in hook
                }
              }}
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
