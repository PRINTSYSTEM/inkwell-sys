import React, { useMemo, useState } from "react";
import { ChevronDown, FileImage, Copy, RotateCcw, Crown, Loader2 } from "lucide-react";
import { useToggleCustomerVip } from "@/hooks/use-customer";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import {
  TableCell,
  TableRow,
  Table,
  TableHeader,
  TableHead,
  TableBody,
} from "@/components/ui/table";
import { StatusBadge } from "@/components/ui/status-badge";
import {
  HoverCard,
  HoverCardTrigger,
  HoverCardContent,
} from "@/components/ui/hover-card";
import { cn } from "@/lib/utils";
import { formatDesignDimensions } from "@/utils/format-die-size";
import { format } from "date-fns";
import {
  processClassificationLabels,
  laminationTypeLabels,
  proofingStatusLabels,
  getSpecificationBadges,
  sortSpecificationSteps,
  getFlowCode,
  getSpecBadgeStyle,
} from "@/lib/status-utils";
import { ImageViewerDialog } from "@/components/design/image-viewer-dialog";

function DesignHoverContent({ design, pod, order }: { design: any; pod: any; order?: any }) {
  const rawFlowCode =
    pod?.flowCode ||
    pod?.productionFlowCode ||
    pod?.flow ||
    pod?.productionFlow?.code ||
    design?.flowCode ||
    design?.productionFlowCode ||
    design?.flow ||
    design?.productionFlow?.code ||
    order?.flowCode ||
    order?.productionFlowCode ||
    order?.flow ||
    order?.productionFlow?.code;

  const flowCode = typeof rawFlowCode === "string" ? rawFlowCode.trim().toUpperCase() : null;

  const flowName =
    pod?.flowName ||
    pod?.productionFlowName ||
    pod?.productionFlow?.name ||
    design?.flowName ||
    design?.productionFlowName ||
    design?.productionFlow?.name ||
    order?.flowName ||
    order?.productionFlowName ||
    order?.productionFlow?.name;

  return (
    <div className="flex gap-4 p-2 text-xs">
      <div className="w-28 h-28 shrink-0 rounded-md border bg-muted overflow-hidden">
        {design?.designThumbnailUrl ? (
          <img
            src={design.designThumbnailUrl}
            alt={design.code}
            loading="lazy"
            decoding="async"
            className="w-full h-full object-cover"
          />
        ) : design?.designImageUrl ? (
          <img
            src={design.designImageUrl}
            alt={design.code}
            loading="lazy"
            decoding="async"
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center">
            <FileImage className="h-8 w-8 text-muted-foreground opacity-40" />
          </div>
        )}
      </div>
      <div className="flex-1 min-w-0 space-y-1.5 text-left">
        <h4 className="font-bold text-sm text-foreground truncate">
          {design?.code || "—"}
        </h4>
        <p className="text-[11px] text-muted-foreground font-medium truncate">
          {design?.designName || "—"}
        </p>
        <div className="space-y-1 pt-1 border-t border-dashed">
          <div className="flex justify-between gap-2">
            <span className="text-muted-foreground">Đơn hàng:</span>
            <span className="font-mono font-semibold text-foreground truncate max-w-[120px]">
              {design?.latestOrderCode || design?.orderCode || "—"}
            </span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-muted-foreground">Luồng sản xuất:</span>
            <span className="font-mono font-bold text-blue-600 dark:text-blue-400 truncate max-w-[160px]">
              {flowCode ? `${flowCode}${flowName ? ` (${flowName})` : ""}` : "—"}
            </span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-muted-foreground">Người tạo:</span>
            <span className="font-semibold text-foreground truncate max-w-[120px]">
              {design?.designer?.fullName || design?.designer?.username || "—"}
            </span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-muted-foreground">Số lượng bình:</span>
            <span className="font-bold text-blue-600">
              {(pod.quantity || 0).toLocaleString("vi-VN")}
            </span>
          </div>
          {design?.notes && (
            <div className="text-[10px] text-muted-foreground mt-1 bg-muted/40 p-1 rounded italic truncate" title={design.notes}>
              Ghi chú: {design.notes}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

const isReprintDesign = (pod: any) => Boolean(pod.isReprint || pod.design?.isReprint);
const isVipDesign = (pod: any) =>
  Boolean(pod.customerIsVip || pod.design?.customerIsVip || pod.design?.customer?.isVip);

function PendingDesigns({ designs, renderCode }: {
  designs: any[];
  renderCode: (pod: any, index: number) => React.ReactNode;
}) {
  const { pinned, regular } = useMemo(() => {
    const urgent: any[] = [];
    const vip: any[] = [];
    const reprints: any[] = [];
    const regular: any[] = [];
    for (const pod of designs) {
      if (pod.isUrgent) urgent.push(pod);
      else if (isVipDesign(pod)) vip.push(pod);
      else if (isReprintDesign(pod)) reprints.push(pod);
      else regular.push(pod);
    }
    return { pinned: [...urgent, ...vip, ...reprints], regular };
  }, [designs]);

  const [active, setActive] = useState(false);
  const timer = React.useRef<number>();
  React.useEffect(() => () => window.clearTimeout(timer.current), []);
  const slots = Math.max(0, 3 - pinned.length);
  const hidden = regular.length - slots;
  if (hidden <= 0) return <>{[...pinned, ...regular].map(renderCode)}</>;

  // The hint occupies one row, reused for scrolling when all three slots are pinned.
  return (
    <div
      className="flex flex-col gap-1.5"
      onPointerEnter={(event) => {
        if (event.pointerType === "mouse") {
          timer.current = window.setTimeout(() => setActive(true), 400);
        }
      }}
      onPointerLeave={() => {
        window.clearTimeout(timer.current);
        setActive(false);
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget) && !event.currentTarget.matches(":hover")) {
          setActive(false);
        }
      }}
    >
      {pinned.map(renderCode)}
      <div
        role="region"
        aria-label={`Mã hàng thường (${regular.length})`}
        tabIndex={0}
        onFocus={(event) => {
          if (event.target.matches(":focus-visible")) setActive(true);
        }}
        className={cn(
          "flex flex-col gap-1.5 rounded cursor-auto [scrollbar-width:thin] [scrollbar-gutter:stable]",
          active
            ? "overflow-y-auto snap-y snap-mandatory bg-blue-100 ring-1 ring-blue-300 [scrollbar-color:#2563eb_#bfdbfe] dark:bg-blue-950 dark:ring-blue-700 dark:[scrollbar-color:#93c5fd_#1e40af] [&>*]:snap-start"
            : "overflow-hidden",
        )}
        // Each code (or the hint) is h-5, separated by gap-1.5.
        style={{ height: `${(slots + 1) * 1.25 + slots * 0.375}rem` }}
      >
        {(active ? regular : regular.slice(0, slots)).map((pod, i) => renderCode(pod, pinned.length + i))}
        {!active && (
          <span
            className="flex h-5 shrink-0 items-center gap-1 text-[11px] font-medium text-blue-600 dark:text-blue-400"
            onClick={(event) => {
              event.stopPropagation();
              setActive(true);
            }}
          >
            <ChevronDown className="size-3" />
            Còn {hidden} mã
          </span>
        )}
      </div>
    </div>
  );
}

function DesignCodeHoverCard({
  pod,
  order,
  idx,
  debouncedSearchTerm,
  highlightText,
}: {
  pod: any;
  order?: any;
  idx: number;
  debouncedSearchTerm: string;
  highlightText: (text: string, term: string) => any;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const toggleVipMutation = useToggleCustomerVip();
  const [isTogglingVip, setIsTogglingVip] = useState(false);
  const code = pod.design?.code || "—";
  const isPodReprint = isReprintDesign(pod);
  const isPodVip = isVipDesign(pod);
  const customerId =
    pod.design?.customer?.id ??
    pod.design?.customerId ??
    pod.customerId ??
    null;
  const designId = pod.design?.id ?? pod.designId ?? null;

  const handleToggleVip = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!customerId && !designId) {
      toast.error("Không tìm thấy thông tin khách hàng của thiết kế này");
      return;
    }
    setIsTogglingVip(true);
    try {
      await toggleVipMutation.mutateAsync({
        customerId,
        designId,
        isVip: !isPodVip,
      });
    } catch {
      // Handled in mutation onError
    } finally {
      setIsTogglingVip(false);
    }
  };

  return (
    <HoverCard openDelay={300} onOpenChange={setIsOpen}>
      <HoverCardTrigger asChild>
        <div className="flex items-center gap-1.5 min-h-5 whitespace-nowrap cursor-help">
          <span
            className={cn(
              "hover:underline font-mono font-semibold whitespace-nowrap",
              isPodVip
                ? "text-red-700 dark:text-red-400 font-bold"
                : isPodReprint
                  ? "text-orange-700 dark:text-orange-400 font-bold"
                  : "text-blue-600 dark:text-blue-400",
            )}
          >
            {highlightText(code, debouncedSearchTerm.trim())}
          </span>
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
              onClick={handleToggleVip}
              disabled={isTogglingVip}
              className="bg-red-600 hover:bg-red-700 text-white text-[9px] px-1 py-0.5 rounded font-bold uppercase tracking-wide shrink-0 inline-flex items-center gap-0.5 cursor-pointer disabled:opacity-60"
              title="Bấm để bỏ đánh dấu Khách hàng VIP"
            >
              {isTogglingVip ? (
                <Loader2 className="h-2.5 w-2.5 animate-spin" />
              ) : (
                <Crown className="h-2.5 w-2.5 text-amber-300 fill-amber-300" />
              )}
              VIP
            </button>
          ) : (
            (customerId || designId) && (
              <button
                type="button"
                onClick={handleToggleVip}
                disabled={isTogglingVip}
                className="text-muted-foreground/50 hover:text-red-600 hover:bg-red-50 p-0.5 rounded shrink-0 transition-colors cursor-pointer disabled:opacity-60"
                title="Đánh dấu khách hàng của thiết kế này là VIP"
              >
                {isTogglingVip ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <Crown className="h-3 w-3" />
                )}
              </button>
            )
          )}
          {code !== "—" && (
            <Button
              variant="ghost"
              size="icon"
              className="h-4.5 w-4.5 p-0 shrink-0 text-muted-foreground hover:text-foreground"
              onClick={(e) => {
                e.stopPropagation();
                navigator.clipboard.writeText(code);
                toast.success("Đã sao chép mã hàng", {
                  description: code,
                  duration: 1500,
                });
              }}
              title="Sao chép mã hàng"
            >
              <Copy className="h-3 w-3" />
            </Button>
          )}
        </div>
      </HoverCardTrigger>
      <HoverCardContent
        className="w-[420px] p-3 bg-popover/95 backdrop-blur-sm border shadow-2xl ring-1 ring-black/5 rounded-xl"
        side="right"
        align="start"
        sideOffset={10}
      >
        {isOpen && <DesignHoverContent design={pod.design} pod={pod} order={order} />}
      </HoverCardContent>
    </HoverCard>
  );
}

interface PrepressOrderRowProps {
  order: any;
  shouldShowExpand: boolean;
  searchTermLower: string;
  debouncedSearchTerm: string;
  onNavigate: (id: number) => void;
  compactPendingDesigns?: boolean;
}

export const PrepressOrderRow = React.memo(function PrepressOrderRow({
  order,
  shouldShowExpand,
  searchTermLower,
  debouncedSearchTerm,
  onNavigate,
  compactPendingDesigns = false,
}: PrepressOrderRowProps) {
  const designs = order.proofingOrderDesigns ?? [];
  const isDieExported =
    (order.dieExports?.length ?? 0) > 0 ||
    (order.proofingOrderDies?.length ?? 0) > 0;
  const orderCodeMatches =
    (shouldShowExpand || compactPendingDesigns) && order.code?.toLowerCase().includes(searchTermLower);

  const [viewingImageUrl, setViewingImageUrl] = useState<string | null>(null);
  const [isDesignsExpanded, setIsDesignsExpanded] = useState(false);

  const formatImageUrl = (url: string | null | undefined) => {
    if (!url) return null;
    if (url.startsWith("http")) return url;
    const baseUrl = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/api\/?$/, "");
    return `${baseUrl}/${url.startsWith("/") ? url.slice(1) : url}`;
  };

  const proofingImgUrl = useMemo(() => {
    if (order.images && order.images.length > 0) {
      const firstImg = order.images[0];
      const url = firstImg.thumbnailUrl || firstImg.imageUrl;
      if (url) return formatImageUrl(url);
    }
    const orderImg = order.thumbnailUrl || order.proofingImageUrl || order.proofingImageUrlConverted || order.imageUrl;
    return formatImageUrl(orderImg);
  }, [order.images, order.thumbnailUrl, order.proofingImageUrl, order.proofingImageUrlConverted, order.imageUrl]);

  const proofingOriginalImgUrl = useMemo(() => {
    if (order.images && order.images.length > 0) {
      const firstImg = order.images[0];
      const url = firstImg.imageUrl || firstImg.thumbnailUrl;
      if (url) return formatImageUrl(url);
    }
    const orderImg = order.imageUrl || order.proofingImageUrl || order.proofingImageUrlConverted || order.thumbnailUrl;
    return formatImageUrl(orderImg);
  }, [order.images, order.imageUrl, order.proofingImageUrl, order.proofingImageUrlConverted, order.thumbnailUrl]);

  const searchMatchesDesignCode = useMemo(() => {
    const term = debouncedSearchTerm.trim().toLowerCase();
    if (!term) return false;
    return designs.some((pod: any) =>
      pod.design?.code?.toLowerCase().includes(term) ||
      pod.design?.designName?.toLowerCase().includes(term)
    );
  }, [designs, debouncedSearchTerm]);

  const showAllDesigns = compactPendingDesigns || searchMatchesDesignCode || isDesignsExpanded;

  const hasReprint = useMemo(
    () => Boolean(order.isReprint) || designs.some(isReprintDesign),
    [order.isReprint, designs],
  );

  const hasVipCustomer = useMemo(
    () =>
      Boolean(order.hasVipCustomer) ||
      designs.some(isVipDesign),
    [order.hasVipCustomer, designs],
  );

  const isUrgent = useMemo(() => {
    if (designs.some((pod: any) => pod.isUrgent)) return true;

    if (!order.deliveryDate) return false;
    try {
      const deliveryDate = new Date(order.deliveryDate);
      const now = new Date();
      const d1 = new Date(deliveryDate.getFullYear(), deliveryDate.getMonth(), deliveryDate.getDate());
      const d2 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const diffTime = d1.getTime() - d2.getTime();
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
      return diffDays <= 2;
    } catch (e) {
      return false;
    }
  }, [order.deliveryDate, designs]);

  const highlightText = (text: string, searchTerm: string) => {
    if (!searchTerm || !text) return text;
    const regex = new RegExp(
      `(${searchTerm.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})`,
      "gi",
    );
    const parts = text.split(regex);
    return parts.map((part, index) =>
      regex.test(part) ? (
        <span
          key={index}
          className="bg-emerald-500 text-white font-semibold px-0.5 rounded"
        >
          {part}
        </span>
      ) : (
        part
      ),
    );
  };



  const designTypeNames = useMemo(() => {
    const set = new Set<string>();
    const orderTypeName = order.designType?.name || (order as any).designTypeName;
    if (orderTypeName) set.add(orderTypeName);
    designs.forEach((pod: any) => {
      const name = pod.design?.designType?.name || (pod.design as any)?.designTypeName;
      if (name) set.add(name);
    });
    const list = Array.from(set).filter((s) => s && s !== "—");
    return list.length > 0 ? list : ["—"];
  }, [order.designType, order.designTypeName, designs]);

  const materialTypeTexts = useMemo(() => {
    const set = new Set<string>();
    const orderMatName = order.materialType?.name || (order as any).materialTypeName;
    const orderBw = order.basisWeight;
    if (orderMatName) {
      set.add(`${orderMatName}${orderBw ? ` ${orderBw}gsm` : ""}`);
    }
    designs.forEach((pod: any) => {
      const matName = pod.design?.materialType?.name || (pod.design as any)?.materialTypeName;
      const bw = pod.design?.basisWeight || orderBw;
      if (matName) {
        set.add(`${matName}${bw ? ` ${bw}gsm` : ""}`);
      }
    });
    const list = Array.from(set).filter((s) => s && s !== "—");
    return list.length > 0 ? list : ["—"];
  }, [order.materialType, order.materialTypeName, order.basisWeight, designs]);

  const paperSizeDisplay = useMemo(() => {
    if (order.paperSize?.name) return order.paperSize.name;
    if (order.customPaperSize) return order.customPaperSize;
    if (order.rollWidth) return `Cuộn (Rộng: ${order.rollWidth} mm)`;
    return "—";
  }, [order.paperSize, order.customPaperSize, order.rollWidth]);

  const specTexts = useMemo(() => {
    const set = new Set<string>();
    getSpecificationBadges(order).forEach((s) => set.add(s));
    designs.forEach((pod: any) => {
      if (pod.design) getSpecificationBadges(pod.design).forEach((s) => set.add(s));
      getSpecificationBadges(pod).forEach((s) => set.add(s));
    });
    const flowCode =
      order.flowCode ||
      order.productionFlowCode ||
      order.flow ||
      order.productionFlow?.code;
    const sorted = sortSpecificationSteps(Array.from(set), flowCode);
    return sorted.length > 0 ? sorted : ["—"];
  }, [order, designs]);

  const renderCode = (pod: any, idx: number) => (
    <DesignCodeHoverCard
      key={pod.id || idx}
      pod={pod}
      order={order}
      idx={idx}
      debouncedSearchTerm={debouncedSearchTerm}
      highlightText={highlightText}
    />
  );

  return (
    <>
      <TableRow
        className={cn(
          "h-10 cursor-pointer group hover:bg-muted/50 transition-colors",
          hasReprint
            ? "bg-orange-50/70 hover:bg-orange-100/70 border-l-4 border-l-orange-600 dark:bg-orange-950/25 dark:hover:bg-orange-900/25"
            : hasVipCustomer
              ? "bg-red-50/70 hover:bg-red-100/70 border-l-4 border-l-red-600 dark:bg-red-950/25 dark:hover:bg-red-900/25"
              : isUrgent && "bg-rose-50/60 hover:bg-rose-100/60 border-l-4 border-l-rose-500 dark:bg-rose-950/20 dark:hover:bg-rose-900/20 dark:border-l-rose-600"
        )}
        onClick={() => onNavigate(order.id)}
      >
        {shouldShowExpand && (
          <TableCell className="py-3 w-10">
            <div className="flex items-center justify-center">
              <ChevronDown
                className={cn(
                  "h-4 w-4 text-muted-foreground transition-transform duration-200",
                )}
              />
            </div>
          </TableCell>
        )}
        <TableCell className="py-2 w-12 align-top">
          <div className="w-10 h-10 shrink-0">
            {proofingImgUrl ? (
              <img
                src={proofingImgUrl}
                alt={order.code}
                loading="lazy"
                decoding="async"
                className="w-10 h-10 object-cover rounded border shadow-sm cursor-zoom-in hover:scale-105 transition-transform"
                onClick={(e) => {
                  e.stopPropagation();
                  setViewingImageUrl(proofingOriginalImgUrl);
                }}
              />
            ) : (
              <div className="w-10 h-10 bg-muted rounded border flex items-center justify-center">
                <FileImage className="h-4 w-4 text-muted-foreground" />
              </div>
            )}
          </div>
        </TableCell>
        <TableCell className="py-3 font-semibold align-top min-w-[120px] w-32 whitespace-nowrap">
          <div className="flex flex-col gap-1">
            <span
              className={cn(
                order.status === "not_completed" && "max-w-[96px] whitespace-normal [overflow-wrap:anywhere] leading-5",
                hasVipCustomer && "text-red-700 dark:text-red-400 font-bold",
              )}
            >
              {orderCodeMatches
                ? highlightText(order.code || "", debouncedSearchTerm.trim())
                : order.code}
            </span>
            {(hasReprint || hasVipCustomer) && (
              <div className="flex items-center gap-1 flex-wrap">
                {hasReprint && (
                  <Badge className="bg-orange-600 hover:bg-orange-600 text-white text-[9px] px-1.5 py-0 h-4 gap-0.5 font-bold">
                    <RotateCcw className="h-2.5 w-2.5" />
                    IN LẠI
                  </Badge>
                )}
                {hasVipCustomer && (
                  <Badge className="bg-red-600 hover:bg-red-600 text-white text-[9px] px-1.5 py-0 h-4 gap-0.5 font-bold">
                    <Crown className="h-2.5 w-2.5 text-amber-300 fill-amber-300" />
                    VIP
                  </Badge>
                )}
              </div>
            )}
          </div>
        </TableCell>

        <TableCell className="py-3 font-semibold text-xs align-top min-w-[100px] w-28 whitespace-nowrap">
          <div className="flex flex-col gap-1">
            {designTypeNames.map((text: string, idx: number) => (
              <span key={idx} className="block text-slate-800 dark:text-slate-200">
                {text}
              </span>
            ))}
          </div>
        </TableCell>

        <TableCell className="py-3 font-medium text-xs align-top min-w-[130px] w-36 break-words">
          <div className="flex flex-col gap-1">
            {materialTypeTexts.map((text: string, idx: number) => (
              <span key={idx} className="block text-muted-foreground break-words leading-tight">
                {text}
              </span>
            ))}
          </div>
        </TableCell>

        <TableCell className="py-3 font-bold text-xs align-top min-w-[130px] w-36 text-slate-800 dark:text-slate-200">
          <div className="flex flex-col gap-1.5">
            {designs.length > 0 ? (
              compactPendingDesigns && !debouncedSearchTerm.trim() ? (
                <PendingDesigns designs={designs} renderCode={renderCode} />
              ) : (
                (showAllDesigns ? designs : designs.slice(0, 1)).map(renderCode)
              )
            ) : (
              <span className="text-muted-foreground font-normal">—</span>
            )}
            {!showAllDesigns && designs.length > 1 && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setIsDesignsExpanded(true);
                }}
                className="text-left text-[11px] font-bold text-blue-600 hover:text-blue-700 hover:underline mt-0.5"
              >
                +{designs.length - 1} mã khác
              </button>
            )}
            {isDesignsExpanded && !searchMatchesDesignCode && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setIsDesignsExpanded(false);
                }}
                className="text-left text-[10px] font-bold text-slate-500 hover:text-slate-600 hover:underline mt-0.5"
              >
                Thu gọn
              </button>
            )}
          </div>
        </TableCell>

        <TableCell className="py-3 font-medium text-xs align-top text-center">
          {paperSizeDisplay}
        </TableCell>
        <TableCell className="py-3 font-bold text-sm align-top text-center text-rose-600 font-mono">
          {order.totalQuantity ? order.totalQuantity.toLocaleString("vi-VN") : "0"}
        </TableCell>
        <TableCell className="py-3 text-xs align-top min-w-[240px] w-64">
          <div className="flex flex-wrap gap-1 items-center">
            {(() => {
              const flowCode = getFlowCode(order);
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
                  {specTexts.map((spec: string, idx: number) => (
                    <Badge
                      key={idx}
                      variant="outline"
                      className={cn(
                        "text-[11px] font-medium px-1.5 py-0.5 rounded whitespace-nowrap border",
                        getSpecBadgeStyle(spec)
                      )}
                    >
                      {spec}
                    </Badge>
                  ))}
                </>
              );
            })()}
          </div>
        </TableCell>
        <TableCell className="py-3 align-top">
          <StatusBadge
            status={order.status || ""}
            label={
              proofingStatusLabels[order.status || ""] || order.status || "—"
            }
            className={cn(
              "text-xs font-bold",
              order.status === "completed"
                ? "bg-green-100 text-green-800 border-green-300"
                : "bg-amber-100 text-amber-800 border-amber-300",
            )}
          />
          {order.status === "production_returned" && (order.returnTypeDisplayName || order.returnType || order.returnReason) && (
            <div className="mt-1 flex flex-col gap-0.5">
              <Badge variant="outline" className={cn(
                "text-[9.5px] font-bold py-0 px-1.5 border w-fit",
                order.returnType === "dispatch" ? "bg-red-50 text-red-700 border-red-200" : "bg-rose-50 text-rose-700 border-rose-200"
              )}>
                {order.returnTypeDisplayName || (order.returnType === "dispatch" ? "Điều lệnh trả về" : "Lệnh in trả về")}
              </Badge>
              {order.returnReason && (
                <span className="text-[10px] text-rose-700 font-medium italic line-clamp-2" title={order.returnReason}>
                  Lý do: {order.returnReason}
                </span>
              )}
            </div>
          )}
        </TableCell>
        <TableCell className="py-3 align-top">
          <StatusBadge
            status={(order.plateOutputCount ?? 0) > 0 ? "exported" : "not_exported"}
            label={(order.plateOutputCount ?? 0) > 0 ? "Đã xuất" : "Chưa xuất"}
            className={cn(
              "text-xs font-semibold",
              (order.plateOutputCount ?? 0) > 0
                ? "bg-green-100 text-green-800 border-green-300"
                : "bg-red-100 text-red-800 border-red-300",
            )}
          />
        </TableCell>
        <TableCell className="py-3 align-top">
          {order.proofingOrderDesigns?.some(
            (pod: any) => pod.design?.processClassification === "die_cut",
          ) ? (
            <StatusBadge
              status={isDieExported ? "exported" : "not_exported"}
              label={isDieExported ? "Đã xuất" : "Chưa xuất"}
              className={cn(
                "text-xs font-semibold",
                isDieExported
                  ? "bg-green-100 text-green-800 border-green-300"
                  : "bg-red-100 text-red-800 border-red-300",
              )}
            />
          ) : (
            <span className="text-[10px] font-medium text-muted-foreground italic">
              Không có bế
            </span>
          )}
        </TableCell>

        <TableCell className="py-3 align-top whitespace-nowrap">
          <div className="flex flex-col gap-0.5">
            {order.status === "completed" ? (
              <div className="text-xs font-bold text-slate-900 dark:text-slate-100 font-mono tracking-tight">
                {order.completedAt
                  ? format(new Date(order.completedAt), "HH:mm:ss dd/MM/yyyy")
                  : order.updatedAt
                    ? format(new Date(order.updatedAt), "HH:mm:ss dd/MM/yyyy")
                    : "—"}
              </div>
            ) : (
              <span className="text-xs text-muted-foreground italic font-medium">Chưa hoàn thành</span>
            )}
            {order.createdBy && (
              <span className="text-[10px] text-muted-foreground/80 mt-0.5">
                Tạo bởi: {order.createdBy.fullName || order.createdBy.username || "—"}
              </span>
            )}
          </div>
        </TableCell>
      </TableRow>

      {viewingImageUrl && (
        <ImageViewerDialog
          imageUrl={viewingImageUrl}
          open={!!viewingImageUrl}
          onOpenChange={(open) => {
            if (!open) setViewingImageUrl(null);
          }}
        />
      )}
    </>
  );
});
