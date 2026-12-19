import * as React from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Layers,
  Plus,
  FileImage,
  Search,
  Edit,
  Download,
  Trash2,
  Loader2,
  RotateCcw,
  Copy,
  Check,
  Package,
  AlertTriangle,
  Crown,
} from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import {
  HoverCard,
  HoverCardTrigger,
  HoverCardContent,
} from "@/components/ui/hover-card";
import {
  processClassificationLabels,
  sidesClassificationLabels,
  laminationTypeLabels,
  getSpecificationBadges,
  getFlowCode,
  getSpecBadgeStyle,
} from "@/lib/status-utils";
import { formatDesignDimensions } from "@/utils/format-die-size";
import { downloadFile } from "@/lib/download-utils";
import { QuantityCell } from "./QuantityCell";
import { cn, formatImageUrl } from "@/lib/utils";
import { format } from "date-fns";
import { useToggleCustomerVip } from "@/hooks/use-customer";

function HoverInfoCopy({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = React.useState(false);

  const handleCopy = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!value || value === "—" || value === "0") return;
    navigator.clipboard.writeText(value);
    setCopied(true);
    toast.success(`Đã sao chép ${label.toLowerCase()}: ${value}`);
    setTimeout(() => setCopied(false), 2000);
  };

  if (!value || value === "—" || value === "0") return null;

  return (
    <button
      onClick={handleCopy}
      className="inline-flex items-center justify-center p-0.5 ml-1 rounded text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors h-4 w-4 shrink-0"
      title={`Sao chép ${label}`}
    >
      {copied ? (
        <Check className="h-3 w-3 text-green-600 dark:text-green-400" />
      ) : (
        <Copy className="h-3 w-3" />
      )}
    </button>
  );
}

function formatDesignCreatedDate(value?: string | null) {
  if (!value) return "—";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";

  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(date);
}

interface DetailDesignsListCardProps {
  order: any;
  orderDesigns: any[];
  editingQuantityDesignId: number | null;
  setEditingQuantityDesignId: (id: number | null) => void;
  inlineQuantityValue: string;
  setInlineQuantityValue: (val: string) => void;
  inlineItemsPerSheetValue?: string;
  setInlineItemsPerSheetValue?: (val: string) => void;
  updatingDesignId: number | null;
  handleUpdateDesignQuantity: (designId: number) => void;
  setIsAddDesignDialogOpen: (val: boolean) => void;
  setSelectedDesignForRelatedDies: (data: any) => void;
  setIsRelatedDiesDialogOpen: (val: boolean) => void;
  setViewingImageUrl: (url: string | null) => void;
  setImageViewerOpen: (val: boolean) => void;
  setRemoveDesignTarget: (data: any) => void;
  setIsConfirmRemoveDesignDialogOpen: (val: boolean) => void;
  isRemovingDesign: boolean;
  onReject?: (pod: any) => void;
  isRejecting?: boolean;
  onFindDie?: (design: any, dimensions: string) => void;
  highlightSearchTerm?: string;
  isProofer?: boolean;
  onUpdateSide?: (designId: number, side: "both" | "front" | "back") => void;
}

export function DetailDesignsListCard({
  order,
  orderDesigns,
  editingQuantityDesignId,
  setEditingQuantityDesignId,
  inlineQuantityValue,
  setInlineQuantityValue,
  inlineItemsPerSheetValue,
  setInlineItemsPerSheetValue,
  updatingDesignId,
  handleUpdateDesignQuantity,
  setIsAddDesignDialogOpen,
  setSelectedDesignForRelatedDies,
  setIsRelatedDiesDialogOpen,
  setViewingImageUrl,
  setImageViewerOpen,
  setRemoveDesignTarget,
  setIsConfirmRemoveDesignDialogOpen,
  isRemovingDesign,
  onReject,
  isRejecting,
  onFindDie,
  highlightSearchTerm = "",
  isProofer = true,
  onUpdateSide,
}: DetailDesignsListCardProps) {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const toggleVipMutation = useToggleCustomerVip();
  const [togglingVipPodId, setTogglingVipPodId] = React.useState<number | null>(null);

  const handleTogglePodVip = async (pod: any, isCurrentlyVip: boolean, e: React.MouseEvent) => {
    e.stopPropagation();
    const customerId =
      pod.design?.customer?.id ??
      pod.design?.customerId ??
      pod.customerId ??
      null;
    const designId = pod.design?.id ?? pod.designId ?? null;
    if (!customerId && !designId) {
      toast.error("Không tìm thấy thông tin khách hàng của thiết kế này");
      return;
    }
    setTogglingVipPodId(pod.id);
    try {
      await toggleVipMutation.mutateAsync({
        customerId,
        designId,
        isVip: !isCurrentlyVip,
      });
    } catch {
      // Handled in mutation onError
    } finally {
      setTogglingVipPodId(null);
    }
  };
  const highlightDesignIds = React.useMemo(() => {
    const raw = searchParams.get("highlightDesignId");
    if (!raw) return [];
    return raw.split(",").map(id => parseInt(id, 10)).filter(id => !isNaN(id));
  }, [searchParams]);

  const rowRef = React.useRef<HTMLTableRowElement | null>(null);

  React.useEffect(() => {
    if (highlightDesignIds.length > 0 && rowRef.current) {
      const timer = setTimeout(() => {
        rowRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      }, 300);
      return () => clearTimeout(timer);
    }
  }, [highlightDesignIds]);

  // order null check moved below (hooks must be called first)

  const isDieExported = (order?.dieExports?.length ?? 0) > 0 || (order?.proofingOrderDies?.length ?? 0) > 0;

  const highlightText = (text: string, search: string) => {
    if (!search || !text) return text;
    const regex = new RegExp(
      `(${search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})`,
      "gi",
    );
    const parts = text.split(regex);
    return parts.map((part, index) =>
      regex.test(part) ? (
        <span
          key={index}
          className="bg-emerald-500 text-white font-semibold px-0.5 rounded animate-pulse"
        >
          {part}
        </span>
      ) : (
        part
      ),
    );
  };
  const isDecal =
    orderDesigns?.[0]?.design?.designType?.name
      ?.toLowerCase()
      .includes("decal") ?? false;
  const hasDieCutDesigns = React.useMemo(() => {
    if (!orderDesigns || orderDesigns.length === 0) return false;
    return orderDesigns.some(
      (pod) => pod.design?.processClassification === "die_cut",
    );
  }, [orderDesigns]);

  return (
    <Card className="relative">
      <CardHeader className="pb-3 px-6">
        <div className="flex items-center justify-between">
          <CardTitle className="text-base flex items-center gap-2">
            <Layers className="h-4 w-4" />
            Danh sách mã hàng ({orderDesigns?.length ?? 0})
          </CardTitle>
          {order && order.status !== "completed" && isProofer && (
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5 h-7 text-xs"
              onClick={() => setIsAddDesignDialogOpen(true)}
            >
              <Plus className="h-3.5 w-3.5" />
              Thêm mã hàng
            </Button>
          )}
        </div>
      </CardHeader>
      <CardContent className="p-0">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="h-10">
                <TableHead className="w-8 text-center">STT</TableHead>

                <TableHead className="w-14 text-center">
                  Ảnh
                </TableHead>

                <TableHead className="w-36">
                  Mã hàng
                </TableHead>

                <TableHead className="w-28">
                  Kích thước (mm)
                </TableHead>

                <TableHead className="w-16 text-center">
                  SL
                </TableHead>

                <TableHead className="w-24 whitespace-nowrap">
                  Ngày TK
                </TableHead>

                <TableHead className="w-20 text-center">
                  {isDecal ? "Loại SP" : "Số mặt"}
                </TableHead>

                <TableHead className="min-w-[220px]">
                  Quy cách đầy đủ
                </TableHead>

                {isProofer && (
                  <TableHead className="w-32 text-right">
                    Thao tác
                  </TableHead>
                )}
              </TableRow>
            </TableHeader>
            <TableBody>
              {!orderDesigns || orderDesigns.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={9} className="h-48 text-center">
                    <div className="flex flex-col items-center justify-center gap-2 py-8 text-muted-foreground">
                      <div className="h-12 w-12 bg-muted/60 rounded-full flex items-center justify-center mb-1">
                        <Package className="h-6 w-6 text-muted-foreground/50" />
                      </div>
                      <p className="font-semibold text-foreground text-sm">Bài bình chưa có thiết kế nào</p>
                      <p className="text-xs max-w-md text-muted-foreground">
                        Tất cả thiết kế đã bị xóa hoặc chưa được thêm vào. Các thông số bài bình vẫn được giữ nguyên. Bạn có thể nhấn nút bên dưới để thêm mã hàng mới hoặc xem tab "Lịch sử" để đối chiếu.
                      </p>
                      {isProofer && order?.status !== "completed" && (
                        <Button
                          size="sm"
                          className="mt-2 gap-1.5 font-medium"
                          onClick={() => setIsAddDesignDialogOpen(true)}
                        >
                          <Plus className="h-4 w-4" />
                          Thêm mã hàng ngay
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ) : (
                orderDesigns.map((pod, index) => {
                  const isHighlighted = pod.design?.id ? highlightDesignIds.includes(pod.design.id) : false;
                  const isPodReprint = Boolean(pod.isReprint || pod.design?.isReprint);
                  const isPodVip = Boolean(
                    pod.customerIsVip || pod.design?.customerIsVip || pod.design?.customer?.isVip,
                  );
                  const podIsDecal = pod.design?.designType?.name?.toLowerCase().includes("decal") ||
                                     pod.design?.materialType?.name?.toLowerCase().includes("decal");
                  const isBo =
                    Boolean(pod.isDecalSet) ||
                    (podIsDecal && pod.design?.sidesClassification === "two_side");
                  const unitLabel = isBo ? "bộ" : "con";
                  const orderedQty: number | null =
                    typeof pod.orderedQty === "number" ? pod.orderedQty : null;
                  const proofedQtyTotal: number | null =
                    typeof pod.proofedQtyTotal === "number" ? pod.proofedQtyTotal : null;
                  const unproofedQty: number =
                    typeof pod.unproofedQty === "number" ? Math.max(0, pod.unproofedQty) : 0;
                  const allAllocations =
                    pod.proofingAllocations || pod.design?.proofingAllocations || [];
                  const allocations = allAllocations.filter(
                    (alloc: any) => alloc.proofingOrderId !== order?.id,
                  );
                  const formatProofingStatusLabel = (status?: string | null) => {
                    switch (status) {
                      case "completed":
                        return "Hoàn thành";
                      case "not_completed":
                        return "Chưa hoàn thành";
                      case "paused":
                        return "Tạm dừng";
                      case "production_returned":
                        return "SX trả về";
                      case "cancelled":
                        return "Đã hủy";
                      default:
                        return status || "";
                    }
                  };
                  const fullInfo = (
                    <div className="space-y-2 text-sm max-w-md">
                      <div className="font-semibold text-base border-b pb-2 flex flex-col gap-1 w-full">
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0 break-words flex-1 leading-snug">
                            {pod.design?.designName}
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            {isPodReprint && (
                              <span className="bg-orange-600 text-white text-[10px] px-1.5 py-0.5 rounded font-bold uppercase tracking-wide inline-flex items-center gap-0.5">
                                <RotateCcw className="h-2.5 w-2.5" />
                                In lại
                              </span>
                            )}
                            {pod.isUrgent && (
                              <span className="bg-red-100 text-red-800 dark:bg-red-950/40 dark:text-red-400 text-[10px] px-1.5 py-0.5 rounded font-bold uppercase tracking-wide border border-red-300">
                                Gấp
                              </span>
                            )}
                            {isPodVip && (
                              <span className="bg-red-600 text-white text-[10px] px-1.5 py-0.5 rounded font-bold uppercase tracking-wide inline-flex items-center gap-0.5">
                                <Crown className="h-2.5 w-2.5 text-amber-300 fill-amber-300" />
                                VIP
                              </span>
                            )}
                          </div>
                        </div>
                        {pod.design?.customer && (
                          <div className="text-muted-foreground font-normal text-sm break-words w-full">
                            {pod.design.customer.companyName || pod.design.customer.name}
                          </div>
                        )}
                      </div>

                      <div className="grid grid-cols-2 gap-x-4 gap-y-1.5">
                        <div className="flex items-center">
                          <span className="text-muted-foreground">Mã hàng:</span>
                          <span className="ml-2 font-mono">
                            {pod.design?.code}
                          </span>
                          {pod.design?.code && (
                            <HoverInfoCopy value={pod.design.code} label="Mã hàng" />
                          )}
                        </div>

                        <div className="flex items-center">
                          <span className="text-muted-foreground">Loại:</span>
                          <span className="ml-2">
                            {pod.design?.designType?.name || "—"}
                          </span>
                          {pod.design?.designType?.name && (
                            <HoverInfoCopy value={pod.design.designType.name} label="Loại" />
                          )}
                        </div>

                        <div className="flex items-center">
                          <span className="text-muted-foreground">
                            Chất liệu:
                          </span>
                          <span className="ml-2">
                            {(() => {
                              const matName = pod.design?.materialType?.name || "—";
                              const bw = pod.design?.basisWeight || pod.basisWeight;
                              return matName !== "—"
                                ? `${matName}${bw && bw > 0 ? ` (${bw} gsm)` : ""}`
                                : "—";
                            })()}
                          </span>
                          {pod.design?.materialType?.name && (
                            <HoverInfoCopy
                              value={(() => {
                                const matName = pod.design.materialType.name;
                                const bw = pod.design?.basisWeight || pod.basisWeight;
                                return `${matName}${bw && bw > 0 ? ` (${bw} gsm)` : ""}`;
                              })()}
                              label="Chất liệu"
                            />
                          )}
                        </div>

                        <div className="flex items-center">
                          <span className="text-muted-foreground">
                            Kích thước:
                          </span>
                          <span className="ml-2">
                            {formatDesignDimensions(
                              pod.design?.length,
                              pod.design?.width,
                              pod.design?.height,
                            )}
                          </span>
                          {pod.design?.length && (
                            <HoverInfoCopy
                              value={`${formatDesignDimensions(
                                pod.design?.length,
                                pod.design?.width,
                                pod.design?.height,
                              )} mm`}
                              label="Kích thước"
                            />
                          )}
                        </div>

                      <div>
                        <span className="text-muted-foreground">SL:</span>
                        <span className="ml-2 font-semibold">
                          {(() => {
                            const qty = pod.quantity ?? 0;
                            const isDecal = (pod.design?.designType?.name || "").toLowerCase().includes("decal") || (pod.design?.materialType?.name || "").toLowerCase().includes("decal");
                            const isBo = isDecal && pod.design?.sidesClassification === "two_side";
                            if (isBo) {
                              const sets = Math.floor(qty / 2);
                              return `${qty.toLocaleString("vi-VN")} (${sets.toLocaleString("vi-VN")} bộ)`;
                            }
                            return qty.toLocaleString("vi-VN");
                          })()}
                        </span>
                      </div>

                      <div>
                        <span className="text-muted-foreground">
                          Thiết kế:
                        </span>
                        <span className="ml-2">
                          {pod.design?.designer?.fullName || "—"}
                        </span>
                      </div>
                    </div>

                    <div className="pt-2 border-t space-y-1.5 text-xs">
                      <div className="flex justify-between items-center gap-4">
                        <span className="text-muted-foreground">Ngày tạo TK:</span>
                        <span className="font-medium text-foreground">
                          {pod.design?.createdAt
                            ? new Date(pod.design.createdAt).toLocaleString("vi-VN", {
                                day: "2-digit",
                                month: "2-digit",
                                year: "numeric",
                                hour: "2-digit",
                                minute: "2-digit",
                                second: "2-digit",
                              })
                            : "—"}
                        </span>
                      </div>
                      <div className="flex justify-between items-center gap-4">
                        <span className="text-muted-foreground">Thao tác cuối:</span>
                        <span className="font-medium text-foreground">
                          {pod.design?.updatedAt
                            ? new Date(pod.design.updatedAt).toLocaleString("vi-VN", {
                                day: "2-digit",
                                month: "2-digit",
                                year: "numeric",
                                hour: "2-digit",
                                minute: "2-digit",
                                second: "2-digit",
                              })
                            : "—"}
                        </span>
                      </div>
                      <div className="flex justify-between items-center gap-4">
                        <span className="text-muted-foreground">Mã đơn hàng:</span>
                        <span className="font-semibold text-primary font-mono">
                          {pod.design?.latestOrderCode || "—"}
                        </span>
                      </div>
                      <div className="flex justify-between items-center gap-4">
                        <span className="text-muted-foreground">Luồng sản xuất:</span>
                        <span className="font-bold text-blue-600 dark:text-blue-400 font-mono">
                          {(() => {
                            const rawCode =
                              pod.flowCode ||
                              pod.productionFlowCode ||
                              pod.flow ||
                              pod.productionFlow?.code ||
                              pod.design?.flowCode ||
                              pod.design?.productionFlowCode ||
                              pod.design?.flow ||
                              pod.design?.productionFlow?.code ||
                              (order as any)?.flowCode ||
                              (order as any)?.productionFlowCode ||
                              (order as any)?.productionFlow?.code;
                            const codeUpper = typeof rawCode === "string" ? rawCode.trim().toUpperCase() : null;
                            const name =
                              pod.flowName ||
                              pod.productionFlowName ||
                              pod.productionFlow?.name ||
                              pod.design?.flowName ||
                              pod.design?.productionFlowName ||
                              pod.design?.productionFlow?.name ||
                              (order as any)?.flowName ||
                              (order as any)?.productionFlowName ||
                              (order as any)?.productionFlow?.name;
                            return codeUpper ? `${codeUpper}${name ? ` (${name})` : ""}` : "—";
                          })()}
                        </span>
                      </div>
                    </div>

                    {/* Tiến độ bình bài (Tổng đặt / Đã bình / Chưa bình) */}
                    {(orderedQty != null || proofedQtyTotal != null || unproofedQty > 0) && (
                      <div className="pt-2 border-t space-y-1.5 text-xs">
                        <div className="font-semibold text-[10px] text-muted-foreground uppercase tracking-wider">
                          Tiến độ bình bài{isBo ? " (Decal bộ 2 mặt)" : ""}:
                        </div>
                        <div className="grid grid-cols-3 gap-1.5 rounded-md border bg-muted/30 p-2 text-center">
                          <div>
                            <div className="text-[10px] text-muted-foreground">Tổng đặt</div>
                            <div className="font-bold text-foreground tabular-nums">
                              {orderedQty != null ? orderedQty.toLocaleString("vi-VN") : "—"}
                            </div>
                          </div>
                          <div>
                            <div className="text-[10px] text-muted-foreground">Đã bình</div>
                            <div className="font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                              {proofedQtyTotal != null ? proofedQtyTotal.toLocaleString("vi-VN") : "—"}
                            </div>
                          </div>
                          <div>
                            <div className="text-[10px] text-muted-foreground">Chưa bình</div>
                            <div
                              className={cn(
                                "font-bold tabular-nums",
                                unproofedQty > 0
                                  ? "text-amber-700 dark:text-amber-400"
                                  : "text-muted-foreground",
                              )}
                            >
                              {unproofedQty.toLocaleString("vi-VN")}
                            </div>
                          </div>
                        </div>
                        {allAllocations.length > 0 && (
                          <div className="space-y-1 pt-0.5">
                            {allAllocations.map((alloc: any, idx: number) => {
                              const sideLabel =
                                alloc.side === "front"
                                  ? "Mặt trước"
                                  : alloc.side === "back"
                                    ? "Mặt sau"
                                    : isBo
                                      ? "Cả 2 mặt"
                                      : "";
                              const statusText = formatProofingStatusLabel(alloc.proofingOrderStatus);
                              return (
                                <div
                                  key={idx}
                                  className="flex items-center justify-between gap-2 text-[11px]"
                                >
                                  <span className="font-mono font-semibold text-blue-600 dark:text-blue-400">
                                    {alloc.proofingOrderCode || `Bài #${alloc.proofingOrderId}`}
                                    {alloc.proofingOrderId === order?.id ? " (bài này)" : ""}
                                  </span>
                                  <span className="text-muted-foreground">
                                    <strong className="text-foreground tabular-nums">
                                      {(alloc.quantityTaken ?? 0).toLocaleString("vi-VN")}
                                    </strong>
                                    {sideLabel ? ` · ${sideLabel}` : ""}
                                    {statusText ? ` · ${statusText}` : ""}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Full Specifications */}
                    {(() => {
                      const specs = getSpecificationBadges({
                        ...(pod.design || {}),
                        ...pod,
                        specification:
                          (pod.design as any)?.specification ||
                          (pod.design as any)?.specifications ||
                          (pod as any).specification ||
                          (pod as any).specifications ||
                          (pod as any).orderDetail?.specification,
                      });

                      if (specs.length > 0) {
                        return (
                          <div className="pt-2 border-t space-y-1">
                            <div className="font-semibold text-[10px] text-muted-foreground uppercase tracking-wider">
                              Quy cách đầy đủ:
                            </div>
                            <div className="flex flex-wrap gap-1">
                              {specs.map((spec, i) => (
                                <Badge
                                  key={i}
                                  variant="outline"
                                  className={cn(
                                    "text-[10px] py-0 h-5 whitespace-nowrap border px-1.5 rounded",
                                    getSpecBadgeStyle(spec)
                                  )}
                                >
                                  {spec}
                                </Badge>
                              ))}
                            </div>
                          </div>
                        );
                      }
                      return null;
                    })()}


                    <div className="pt-2 border-t space-y-1">
                      <div className="font-semibold text-xs text-muted-foreground">
                        Ghi chú:
                      </div>
                      <div className="text-xs text-foreground whitespace-pre-wrap leading-relaxed bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800 rounded p-2">
                        {pod.design?.notes || "---"}
                      </div>
                    </div>
                  </div>
                );

                return (
                  <HoverCard key={pod.id} openDelay={300}>
                    <HoverCardTrigger asChild>
                      <TableRow
                        ref={isHighlighted ? rowRef : undefined}
                        className={cn(
                          "min-h-[44px] transition-all duration-300",
                          isHighlighted
                            ? "bg-emerald-100/90 dark:bg-emerald-950/40 ring-2 ring-emerald-400/60 shadow-[inset_4px_0_0_0_#10b981] animate-pulse"
                            : isPodReprint
                              ? "bg-orange-50/70 dark:bg-orange-950/25 shadow-[inset_4px_0_0_0_#ea580c]"
                              : isPodVip
                                ? "bg-red-50/70 dark:bg-red-950/25 shadow-[inset_4px_0_0_0_#dc2626]"
                                : "",
                        )}
                      >
                         <TableCell className="px-1 py-1 text-center w-8">
                           <p className="text-xs text-muted-foreground font-medium">
                             {index + 1}
                           </p>
                         </TableCell>
                        <TableCell className="px-2 py-1">
                          {(() => {
                            const rawDesignThumb =
                              pod.design?.thumbnailUrl ||
                              pod.design?.designThumbnailUrl ||
                              pod.design?.images?.[0]?.thumbnailUrl ||
                              pod.design?.imageUrl ||
                              pod.design?.designImageUrl ||
                              pod.design?.images?.[0]?.imageUrl;
                            const designThumb = formatImageUrl(rawDesignThumb);

                            const rawFullDesignImg =
                              pod.design?.imageUrl ||
                              pod.design?.designImageUrl ||
                              pod.design?.images?.[0]?.imageUrl ||
                              pod.design?.thumbnailUrl ||
                              pod.design?.designThumbnailUrl ||
                              pod.design?.images?.[0]?.thumbnailUrl;
                            const fullDesignImg = formatImageUrl(rawFullDesignImg) || designThumb;

                            return designThumb ? (
                              <img
                                src={designThumb}
                                alt={pod.design?.code || pod.design?.designName || "Mã hàng"}
                                className="w-10 h-10 object-cover rounded border cursor-pointer hover:opacity-80 transition-opacity"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setViewingImageUrl(fullDesignImg);
                                  setImageViewerOpen(true);
                                }}
                              />
                            ) : (
                              <div className="w-10 h-10 bg-muted rounded border flex items-center justify-center">
                                <FileImage className="h-4 w-4 text-muted-foreground" />
                              </div>
                            );
                          })()}
                        </TableCell>
                        <TableCell className="px-2 py-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <p
                              className={cn(
                                "font-medium text-xs",
                                isPodVip && "text-red-700 dark:text-red-400 font-bold",
                                isPodReprint && !isPodVip && "text-orange-800 dark:text-orange-300 font-bold",
                              )}
                            >
                              {highlightText(pod.design?.code || "", highlightSearchTerm)}
                            </p>
                            {isPodReprint && (
                              <span className="bg-orange-600 text-white text-[9px] px-1 py-0.5 rounded font-bold uppercase tracking-wide shrink-0 inline-flex items-center gap-0.5">
                                <RotateCcw className="h-2.5 w-2.5" />
                                In lại
                              </span>
                            )}
                            {pod.isUrgent && (
                              <span className="bg-red-500 text-white text-[9px] px-1 py-0.5 rounded font-bold uppercase tracking-wide shrink-0">
                                Gấp
                              </span>
                            )}
                            {isPodVip ? (
                              <button
                                type="button"
                                onClick={(e) => handleTogglePodVip(pod, true, e)}
                                disabled={togglingVipPodId === pod.id}
                                className="bg-red-600 hover:bg-red-700 text-white text-[9px] px-1 py-0.5 rounded font-bold uppercase tracking-wide shrink-0 inline-flex items-center gap-0.5 cursor-pointer disabled:opacity-60"
                                title="Bấm để bỏ đánh dấu Khách hàng VIP"
                              >
                                {togglingVipPodId === pod.id ? (
                                  <Loader2 className="h-2.5 w-2.5 animate-spin" />
                                ) : (
                                  <Crown className="h-2.5 w-2.5 text-amber-300 fill-amber-300" />
                                )}
                                VIP
                              </button>
                            ) : (
                              (pod.design?.customer?.id || pod.design?.customerId || pod.customerId || pod.design?.id || pod.designId) && (
                                <button
                                  type="button"
                                  onClick={(e) => handleTogglePodVip(pod, false, e)}
                                  disabled={togglingVipPodId === pod.id}
                                  className="text-muted-foreground/60 hover:text-red-600 hover:bg-red-50 p-0.5 rounded shrink-0 transition-colors cursor-pointer disabled:opacity-60"
                                  title="Đánh dấu khách hàng của thiết kế này là VIP"
                                >
                                  {togglingVipPodId === pod.id ? (
                                    <Loader2 className="h-3 w-3 animate-spin" />
                                  ) : (
                                    <Crown className="h-3 w-3" />
                                  )}
                                </button>
                              )
                            )}
                            {isBo && pod.side === "front" && (
                              <span className="bg-blue-600 text-white text-[9px] px-1.5 py-0.5 rounded font-bold uppercase tracking-wide shrink-0">
                                Mặt trước
                              </span>
                            )}
                            {isBo && pod.side === "back" && (
                              <span className="bg-purple-600 text-white text-[9px] px-1.5 py-0.5 rounded font-bold uppercase tracking-wide shrink-0">
                                Mặt sau
                              </span>
                            )}
                          </div>
                        </TableCell>

                        <TableCell className="px-2 py-1 whitespace-nowrap">
                          <div className="text-xs font-mono">
                            {formatDesignDimensions(
                              pod.design?.length,
                              pod.design?.width,
                              pod.design?.height,
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="px-2 py-1">
                          <QuantityCell
                            pod={pod}
                            editingQuantityDesignId={editingQuantityDesignId}
                            inlineQuantityValue={inlineQuantityValue}
                            setInlineQuantityValue={setInlineQuantityValue}
                            inlineItemsPerSheetValue={inlineItemsPerSheetValue}
                            setInlineItemsPerSheetValue={setInlineItemsPerSheetValue}
                            setEditingQuantityDesignId={
                              setEditingQuantityDesignId
                            }
                            handleUpdateDesignQuantity={
                              handleUpdateDesignQuantity
                            }
                            updatingDesignId={updatingDesignId}
                          />
                          {unproofedQty > 0 ? (
                            <div className="mt-1 flex flex-col gap-0.5">
                              <span
                                className="inline-flex items-center gap-1 w-fit rounded bg-amber-100 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-700 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 dark:text-amber-300 whitespace-nowrap"
                                title={
                                  orderedQty != null
                                    ? `Tổng đặt ${orderedQty.toLocaleString("vi-VN")}, đã bình ${(proofedQtyTotal ?? 0).toLocaleString("vi-VN")}, còn ${unproofedQty.toLocaleString("vi-VN")} ${unitLabel} chưa bình`
                                    : undefined
                                }
                              >
                                <AlertTriangle className="h-3 w-3 shrink-0" />
                                Còn {unproofedQty.toLocaleString("vi-VN")} {unitLabel} chưa bình
                              </span>
                              {orderedQty != null && orderedQty > 0 && (
                                <span className="text-[10px] text-muted-foreground whitespace-nowrap tabular-nums">
                                  Đặt: {orderedQty.toLocaleString("vi-VN")}
                                  {proofedQtyTotal != null
                                    ? ` · Đã bình: ${proofedQtyTotal.toLocaleString("vi-VN")}`
                                    : ""}
                                </span>
                              )}
                            </div>
                          ) : (
                            orderedQty != null &&
                            orderedQty > (pod.quantity ?? 0) && (
                              <div className="mt-1 text-[10px] text-muted-foreground whitespace-nowrap tabular-nums">
                                Đặt: {orderedQty.toLocaleString("vi-VN")} · Đã bình đủ
                              </div>
                            )
                          )}
                          {allocations && allocations.length > 0 && (
                            <div className="mt-1.5 space-y-1 border-t border-dashed pt-1.5 text-[11px] text-muted-foreground">
                              {allocations.map((alloc: any, idx: number) => {
                                const side = alloc.side || "both";
                                const qtyInSheets = alloc.quantityInSheets ?? (alloc.quantityTaken ?? 0);
                                const qtyTaken = alloc.quantityTaken ?? 0;

                                let allocText = "";
                                if (side === "front") {
                                  allocText = `Đã bình ${qtyInSheets.toLocaleString("vi-VN")} mặt trước`;
                                } else if (side === "back") {
                                  allocText = `Đã bình ${qtyInSheets.toLocaleString("vi-VN")} mặt sau`;
                                } else if (isBo) {
                                  allocText = `Đã bình ${qtyTaken.toLocaleString("vi-VN")} bộ`;
                                } else {
                                  allocText = qtyTaken.toLocaleString("vi-VN");
                                }

                                return (
                                  <div key={idx} className="flex justify-between gap-2.5 whitespace-nowrap">
                                    <span
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        if (alloc.proofingOrderId) {
                                          navigate(`/proofing/${alloc.proofingOrderId}?highlightDesignId=${pod.design?.id || pod.designId}`);
                                        }
                                      }}
                                      className="font-mono text-blue-600 dark:text-blue-400 font-medium hover:underline cursor-pointer"
                                    >
                                      {alloc.proofingOrderCode || `Bài #${alloc.proofingOrderId}`}
                                    </span>
                                    <span className={cn(
                                      "font-semibold text-[11px]",
                                      side === "front"
                                        ? "text-blue-600 dark:text-blue-400 font-bold"
                                        : side === "back"
                                          ? "text-purple-600 dark:text-purple-400 font-bold"
                                          : isBo
                                            ? "text-green-600 dark:text-green-400 font-bold"
                                            : "text-foreground"
                                    )}>
                                      {allocText}
                                    </span>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </TableCell>
                        <TableCell className="px-2 py-1 whitespace-nowrap text-xs">
                          {pod.design?.createdAt ? (
                            <div className="flex flex-col">
                              <span className="text-foreground font-medium">
                                {formatDesignCreatedDate(pod.design.createdAt)}
                              </span>
                              <span className="text-[10.5px] text-muted-foreground mt-0.5">
                                {format(new Date(pod.design.createdAt), "HH:mm")}
                              </span>
                            </div>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </TableCell>
                        <TableCell className="px-2 py-1 text-center">
                          <div className="flex flex-col items-center justify-center gap-1 min-w-[90px] mx-auto text-center">
                            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                              {pod.design?.sidesClassification
                                ? pod.design.designType?.name?.toLowerCase().includes("decal")
                                  ? pod.design.sidesClassification === "one_side"
                                    ? "Decal lẻ"
                                    : pod.design.sidesClassification === "two_side"
                                      ? "Decal bộ"
                                      : sidesClassificationLabels[
                                      pod.design.sidesClassification
                                      ] || pod.design.sidesClassification
                                  : sidesClassificationLabels[
                                  pod.design.sidesClassification
                                  ] || pod.design.sidesClassification
                                : "—"}
                            </span>
                            {isBo && (
                              <span className={cn(
                                "text-[11px] font-bold px-1.5 py-0.5 rounded w-fit select-none",
                                pod.side === "front"
                                  ? "bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300 border border-blue-200"
                                  : pod.side === "back"
                                    ? "bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-300 border border-purple-200"
                                    : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border border-slate-200"
                              )}>
                                {pod.side === "front" ? "Mặt trước" : pod.side === "back" ? "Mặt sau" : "Cả 2 mặt"}
                              </span>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="px-2 py-1 min-w-[220px]">
                          <div className="flex flex-wrap gap-1 items-center">
                            {(() => {
                              const flowCode = getFlowCode(pod.design || pod);
                              const specs = getSpecificationBadges({
                                ...(pod.design || {}),
                                ...pod,
                              });

                              if (specs.length > 0 || flowCode) {
                                return (
                                  <>
                                    {flowCode && (
                                      <Badge
                                        variant="default"
                                        className="text-[10px] font-bold bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 border-none px-1.5 py-0.5 rounded whitespace-nowrap"
                                        title={`Luồng sản xuất: ${flowCode}`}
                                      >
                                        {flowCode}
                                      </Badge>
                                    )}
                                    {specs.map((spec, i) => (
                                      <Badge
                                        key={i}
                                        variant="secondary"
                                        className={cn(
                                          "text-[10px] whitespace-nowrap border px-1.5 py-0.5 rounded",
                                          getSpecBadgeStyle(spec)
                                        )}
                                      >
                                        {spec}
                                      </Badge>
                                    ))}
                                  </>
                                );
                              }
                              return (
                                <span className="text-xs text-muted-foreground">
                                  —
                                </span>
                              );
                            })()}
                          </div>
                        </TableCell>
                        {isProofer && (
                          <TableCell className="px-3 py-2 text-right">
                            <div className="flex flex-col gap-1 items-stretch w-28 ml-auto py-1">
                              {hasDieCutDesigns && pod.design?.id && pod.design?.processClassification === "die_cut" && (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  className="h-7 px-2 justify-start gap-1.5 text-[11px] font-normal"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    const dims = formatDesignDimensions(
                                      pod.design?.length,
                                      pod.design?.width,
                                      pod.design?.height,
                                    );
                                    onFindDie?.(pod.design, dims);
                                  }}
                                  title="Tìm khuôn liên quan"
                                >
                                  <Search className="h-3 w-3 text-muted-foreground shrink-0" />
                                  <span className="truncate">Tìm khuôn</span>
                                </Button>
                              )}
                              {order && order.status !== "completed" && pod.id && isProofer && (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  className="h-7 px-2 justify-start gap-1.5 text-[11px] font-normal"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setEditingQuantityDesignId(pod.id!);
                                    setInlineQuantityValue(
                                      pod.quantity?.toString() || "",
                                    );
                                    setInlineItemsPerSheetValue?.(
                                      (pod.itemsPerSheet != null && pod.itemsPerSheet > 0 ? pod.itemsPerSheet : 1).toString(),
                                    );
                                  }}
                                  disabled={
                                    editingQuantityDesignId === pod.id ||
                                    updatingDesignId === pod.id
                                  }
                                  title="Cập nhật số lượng"
                                >
                                  <Edit className="h-3 w-3 text-muted-foreground shrink-0" />
                                  <span className="truncate">Sửa SL</span>
                                </Button>
                              )}
                              {order && order.status !== "completed" && pod.id && isProofer && (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  className="h-7 px-2 justify-start gap-1.5 text-[11px] font-normal text-destructive hover:text-destructive hover:bg-destructive/5 border-destructive/10 hover:border-destructive/20"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setRemoveDesignTarget({
                                      proofingOrderDesignId: pod.id!,
                                      designCode: pod.design?.code,
                                      designName: pod.design?.designName,
                                    });
                                    setIsConfirmRemoveDesignDialogOpen(true);
                                  }}
                                  disabled={isRemovingDesign}
                                  title="Xóa mã hàng"
                                >
                                  <Trash2 className="h-3 w-3 shrink-0" />
                                  <span className="truncate">Xóa Mã</span>
                                </Button>
                              )}
                            </div>
                          </TableCell>
                        )}
                      </TableRow>
                    </HoverCardTrigger>
                    <HoverCardContent className="w-[450px] p-4 max-w-md" side="right" align="start">
                      {fullInfo}
                    </HoverCardContent>
                  </HoverCard>
                );
              }))}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}
