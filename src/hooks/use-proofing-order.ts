import { z } from "zod";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { apiRequest } from "@/lib/http";
import { buildFilename, formatDateForFilename } from "@/utils/file-name";
import { createCrudHooks, getErrorMessage } from "./use-base";
import { DesignTypeCountResponseSchema } from "@/Schema/generated";

// Error type for API responses
type ApiError = {
  response?: { data?: { message?: string }; status?: number };
  message?: string;
};

import type {
  ProofingOrderResponse,
  ProofingOrderResponsePaginate,
  AvailableBinResponse,
  CompletedProofingOrderListParams,
  ProofingOrderHistoryParams,
  ProofingOrderHistoryResponsePaginate,
} from "@/Schema/proofing-order.schema";
import { ProofingOrderResponseSchema } from "@/Schema/proofing-order.schema";
import type {
  PaperSizeResponse,
  CreatePaperSizeRequest,
} from "@/Schema/paper-size.schema";
import {
  PaperSizeResponseSchema,
  PaperSizeResponseIPaginateSchema,
} from "@/Schema/paper-size.schema";
import type {
  ProofingOrderListParams,
  UpdateProofingOrderRequest,
  OrderDetailResponse,
  OrderDetailResponsePaginate,
  RecordPlateExportRequest,
  RecordDieExportRequest,
  AddDesignsToProofingOrderRequest,
  RejectDesignRequest,
  ProofingOrderForProductionListParams,
  ProofingOrdersPauseParams,
  ProofingOrderAvailableOrderDetailsParams,
  UpdatePlateExportRequest,
  PlateExportResponse,
} from "@/Schema";
import { RecordDieExportRequestSchema } from "@/Schema";
import type { DesignResponse } from "@/Schema/design.schema";
import { API_SUFFIX } from "@/apis";
import { useAsyncCallback } from "@/hooks/use-async";
import { normalizeParams } from "@/apis/util.api";

type DesignTypeCountResponse = z.infer<typeof DesignTypeCountResponseSchema>;

const {
  api: proofingCrudApi,
  keys: proofingKeys,
  useList: useProofingOrderListBase,
  useDetail: useProofingOrderDetailBase,
  useCreate: useCreateProofingOrderBase,
  useUpdate: useUpdateProofingOrderBase,
  useDelete: useDeleteProofingOrderBase,
} = createCrudHooks<
  ProofingOrderResponse,
  unknown,
  UpdateProofingOrderRequest,
  number,
  ProofingOrderListParams,
  ProofingOrderResponsePaginate
>({
  rootKey: "proofing-orders",
  basePath: API_SUFFIX.PROOFING_ORDERS,
  getItems: (resp) => resp.items ?? [],
  messages: {
    createSuccess: "Đã tạo bình bài thành công",
    updateSuccess: "Đã cập nhật bình bài thành công",
    deleteSuccess: "Đã xóa bình bài thành công",
  },
});

export const useProofingOrders = (params?: ProofingOrderListParams) =>
  useProofingOrderListBase(params ?? ({} as ProofingOrderListParams));

export const useProofingOrder = (id: number | string | null, enabled = true) => {
  return useQuery({
    queryKey: ["proofing-orders", "detail-by-id-or-code", id],
    queryFn: async () => {
      if (!id && id !== 0) return null;

      const cleanStr = String(id).trim();
      if (!cleanStr) return null;

      // 1. Try direct ID lookup if id is a positive number or numeric string
      const numId = typeof id === "number" ? id : Number(id);
      const isNumeric = !isNaN(numId) && numId > 0;

      if (isNumeric) {
        try {
          const directRes = await apiRequest.get<ProofingOrderResponse>(
            `${API_SUFFIX.PROOFING_ORDERS}/${numId}`
          );
          if (directRes?.data && (directRes.data.id || directRes.data.code)) {
            return directRes.data;
          }
        } catch (err: any) {
          // Direct ID lookup failed (e.g. 404 because numId is a code or archived), fallback to code & search lookup
        }
      }

      // Generate search terms and code variations
      const rawDigits = cleanStr.replace(/\D/g, "");
      const searchTerms = new Set<string>();
      searchTerms.add(cleanStr);

      const stripped = cleanStr
        .replace(/^bài\s*/i, "")
        .replace(/^bb-?\s*/i, "")
        .trim();
      if (stripped) searchTerms.add(stripped);

      if (rawDigits) {
        searchTerms.add(rawDigits);
        searchTerms.add(`BB${rawDigits}`);
        searchTerms.add(`BB-${rawDigits}`);
        searchTerms.add(`BB${rawDigits.padStart(4, "0")}`);
        searchTerms.add(`BB${rawDigits.padStart(5, "0")}`);
        searchTerms.add(`BB${rawDigits.padStart(6, "0")}`);
      }

      const checkMatch = (item: any) => {
        if (!item) return false;
        const itemCode = String(item.code || "").toUpperCase().trim();
        const itemCodeDigits = itemCode.replace(/\D/g, "");
        const itemId = String(item.id || "");

        if (itemId === cleanStr || (rawDigits && itemId === rawDigits)) return true;

        for (const term of Array.from(searchTerms)) {
          const uTerm = term.toUpperCase();
          if (itemCode === uTerm) return true;
          if (uTerm.startsWith("BB") && itemCode.endsWith(uTerm.substring(2))) return true;
          if (rawDigits && itemCodeDigits === rawDigits) return true;
        }
        return false;
      };

      const fetchDetailById = async (foundId: number) => {
        try {
          const detailRes = await apiRequest.get<ProofingOrderResponse>(
            `${API_SUFFIX.PROOFING_ORDERS}/${foundId}`
          );
          return detailRes.data;
        } catch {
          return null;
        }
      };

      // 2. Lookup in standard proofing orders API using code / search
      for (const term of Array.from(searchTerms)) {
        try {
          const listRes = await apiRequest.get<ProofingOrderResponsePaginate>(
            API_SUFFIX.PROOFING_ORDERS,
            { params: { code: term, pageSize: 20 } }
          );
          const items = listRes?.data?.items ?? [];
          const matched = items.find(checkMatch) || (items.length > 0 ? items[0] : null);
          if (matched?.id) {
            const detail = await fetchDetailById(matched.id);
            if (detail) return detail;
            return matched as any;
          }
        } catch {}

        try {
          const listRes = await apiRequest.get<ProofingOrderResponsePaginate>(
            API_SUFFIX.PROOFING_ORDERS,
            { params: { search: term, pageSize: 20 } }
          );
          const items = listRes?.data?.items ?? [];
          const matched = items.find(checkMatch) || (items.length > 0 ? items[0] : null);
          if (matched?.id) {
            const detail = await fetchDetailById(matched.id);
            if (detail) return detail;
            return matched as any;
          }
        } catch {}
      }

      // 3. Fallback: Search in completed or for-production proofing orders endpoints
      const fallbackEndpoints = [
        "/proofing-orders/completed",
        "/proofing-orders/for-production",
      ];

      for (const endpoint of fallbackEndpoints) {
        for (const term of Array.from(searchTerms).slice(0, 3)) {
          try {
            const listRes = await apiRequest.get<ProofingOrderResponsePaginate>(
              endpoint,
              { params: { search: term, pageSize: 20 } }
            );
            const items = listRes?.data?.items ?? [];
            const matched = items.find(checkMatch) || (items.length > 0 ? items[0] : null);
            if (matched?.id) {
              const detail = await fetchDetailById(matched.id);
              if (detail) return detail;
              return matched as any;
            }
          } catch {}
        }
      }

      return null;
    },
    enabled: Boolean(enabled && id !== null && id !== undefined && id !== ""),
  });
};


export const useCreateProofingOrder = () => useCreateProofingOrderBase();
export const useUpdateProofingOrder = () => useUpdateProofingOrderBase();
export const useDeleteProofingOrder = () => useDeleteProofingOrderBase();

// Note: POST /proofing-orders/from-designs endpoint has been removed from the API.
// Use the two-step approach instead:
// 1. Create proofing order with useCreateProofingOrder
// 2. Add designs with useAddDesignsToProofingOrder

export const isItemAvailableForProofing = (od: any): boolean => {
  const design = od?.design;
  if (!design) return false;

  // 1. Filter out completed items
  if (od.isCompleted === true || od.status === "completed" || od.orderDetailStatus === "completed") {
    return false;
  }

  // 2. Check split front / back quantities (for 2-sided decal sets)
  const frontQty = od.availableFrontQty ?? od.readyDesign?.availableFrontQty ?? null;
  const backQty = od.availableBackQty ?? od.readyDesign?.availableBackQty ?? null;

  if (frontQty !== null || backQty !== null) {
    // For 2-sided items, keep ONLY if AT LEAST ONE side has remaining quantity > 0
    const remainingFront = frontQty != null ? Number(frontQty) : 0;
    const remainingBack = backQty != null ? Number(backQty) : 0;
    return remainingFront > 0 || remainingBack > 0;
  }

  // 3. For single items (non-split items):
  // Check availableQuantity / availableForProofing / availableQuantityForProofing
  const avForProofing =
    od.availableForProofing !== undefined && od.availableForProofing !== null
      ? Number(od.availableForProofing)
      : od.availableQuantityForProofing !== undefined && od.availableQuantityForProofing !== null
        ? Number(od.availableQuantityForProofing)
        : od.availableQuantity !== undefined && od.availableQuantity !== null
          ? Number(od.availableQuantity)
          : design.availableQuantityForProofing !== undefined && design.availableQuantityForProofing !== null
            ? Number(design.availableQuantityForProofing)
            : undefined;

  // If available quantity is explicitly 0 or <= 0, filter out!
  if (avForProofing !== undefined && avForProofing !== null && avForProofing <= 0) {
    return false;
  }

  return true;
};

export type AvailableOrderDetailsForProofingParams =
  ProofingOrderAvailableOrderDetailsParams & {
    isMetaline?: boolean | null;
  };

// GET /proofing-orders/available-order-details
export const useAvailableOrderDetailsForProofing = (
  params?: AvailableOrderDetailsForProofingParams,
) => {
  return useQuery({
    // Use specific value in queryKey instead of object to ensure proper refetch
    queryKey: [
      proofingKeys.all[0],
      "available-order-details",
      params?.materialTypeId ?? null,
      params?.designTypeId ?? null,
      params?.isMetaline ?? null,
      params?.designCode ?? null,
      params?.pageNumber ?? 1,
      params?.pageSize ?? 50,
    ],
    queryFn: async () => {
      // 1. Resolve parameters for backend
      const normalizedParams = normalizeParams(params ?? {});
      const reqDesignTypeId = params?.designTypeId;
      const apiParams: Record<string, unknown> = { ...normalizedParams };

      // Fallback resolution if caller passes virtual Metaline IDs (999001 / 999002)
      if (reqDesignTypeId === 999001 || reqDesignTypeId === 999002) {
        const designTypesRes = await apiRequest.get<any>(API_SUFFIX.DESIGN_TYPES);
        const designTypes = Array.isArray(designTypesRes.data)
          ? designTypesRes.data
          : (designTypesRes.data.items ?? []);
        const isNotRoll = (name: string) => {
          const lower = name.toLowerCase();
          return !lower.includes("cuộn") && !lower.includes("cuon");
        };
        if (reqDesignTypeId === 999001) {
          const nhanGiayType = designTypes.find(
            (dt: any) =>
              isNotRoll(dt.name || "") &&
              ((dt.name || "").toLowerCase().includes("nhãn") ||
                (dt.name || "").toLowerCase().includes("nhan")),
          );
          if (nhanGiayType?.id) apiParams.designTypeId = nhanGiayType.id;
          apiParams.isMetaline = true;
        } else {
          const tuiType = designTypes.find(
            (dt: any) =>
              isNotRoll(dt.name || "") &&
              ((dt.name || "").toLowerCase().includes("túi") ||
                (dt.name || "").toLowerCase().includes("tui")),
          );
          if (tuiType?.id) apiParams.designTypeId = tuiType.id;
          apiParams.isMetaline = true;
        }
      }

      // API returns OrderDetailResponsePaginate (already sorted by BE: IsUrgent DESC -> Design.CreatedAt DESC -> DesignId DESC)
      const res = await apiRequest.get<OrderDetailResponsePaginate>(
        API_SUFFIX.PROOFING_AVAILABLE_ORDER_DETAILS,
        { params: apiParams },
      );

      // Extract items from paginate response
      const orderDetails = res.data.items ?? [];

      // Transform OrderDetailResponse[] to expected structure
      let designs = orderDetails
        .filter((od) => {
          const hasDesign = od.design != null;
          if (!hasDesign) {
            console.warn("⚠️ OrderDetail missing design:", od.id);
            return false;
          }
          return isItemAvailableForProofing(od);
        })
        .map((od, index) => {
          const design = od.design!;
          const isPoolDesign = od.orderDetailId == null;
          const rDesignId = od.readyDesignId ?? design.id;
          const qId = (od as any).queueItemId || (isPoolDesign ? `RD_${rDesignId}` : `OD_${od.id}`);
          const avForProofing = (od as any).availableForProofing ?? (design.availableQuantityForProofing != null ? design.availableQuantityForProofing : undefined);

          let designTypeId = design.designTypeId ?? 0;
          let designTypeName = design.designType?.name || "";

          const lowerDesignName = designTypeName.toLowerCase();
          const lowerMaterialName = (design.materialType?.name || "").toLowerCase();
          const isMetaline = lowerMaterialName.includes("metaline") || lowerMaterialName.includes("metalize");
          const isRollType = lowerDesignName.includes("cuộn") || lowerDesignName.includes("cuon");

          if (isMetaline && !isRollType) {
            if (lowerDesignName.includes("nhãn") || lowerDesignName.includes("nhan")) {
              designTypeId = 999001;
              designTypeName = "Nhãn Metaline";
            } else if (lowerDesignName.includes("túi") || lowerDesignName.includes("tui")) {
              designTypeId = 999002;
              designTypeName = "Túi Metaline";
            }
          }

          const designItem = {
            id: isPoolDesign ? -rDesignId : (od.id ?? 0),
            code: design.code || "",
            name: design.designName || "",
            designTypeId,
            designTypeName,
            materialTypeId: design.materialTypeId ?? 0,
            materialTypeName: design.materialType?.name || "",
            length: design.length ?? 0,
            width: design.width ?? undefined,
            height: design.height ?? 0,
            unit: "mm",
            quantity: od.quantity ?? 0,
            unitPrice: od.unitPrice ?? 0,
            availableQuantity: avForProofing,
            queueItemId: qId || undefined,
            readyDesignId: rDesignId,
            availableForProofing: avForProofing,
            orderId: od.orderId?.toString() || "",
            processClassificationOptionName:
              design.processClassification || undefined,
            sidesClassification: design.sidesClassification || undefined,
            laminationType: design.laminationType || undefined,
            thumbnailUrl: (design as any).designThumbnailUrl || design.designImageUrl || "",
            largeImageUrl: design.designImageUrl || "",
            createdAt: od.createdAt || design.createdAt || "",
            designCreatedAt: design.createdAt || undefined,
            designUpdatedAt: design.updatedAt || undefined,
            designId: od.designId || design?.id, // Store designId for fallback fetching if needed
            isUrgent: (od as any).isUrgent ?? (od as any).readyDesign?.isUrgent ?? (design as any).isUrgent ?? false,
            isReprint: (od as any).isReprint ?? (od as any).readyDesign?.isReprint ?? (design as any).isReprint ?? false,
            customerIsVip:
              (od as any).customerIsVip ??
              (od as any).readyDesign?.customerIsVip ??
              (design as any).customerIsVip ??
              (design as any).customer?.isVip ??
              (od as any).order?.customer?.isVip ??
              false,
            orderCode: od.orderCode || undefined,
            customerId:
              (design as any).customer?.id ??
              (design as any).customerId ??
              (od as any).customerId ??
              (od as any).order?.customerId ??
              (od as any).order?.customer?.id ??
              (od as any).readyDesign?.customerId ??
              undefined,
            customerName:
              (design as any).customer?.name ||
              (design as any).customerName ||
              (od as any).customerName ||
              (od as any).order?.customerName ||
              (od as any).order?.customer?.name ||
              undefined,
            customerCompanyName:
              (design as any).customer?.companyName ||
              (design as any).customerCompanyName ||
              (od as any).customerCompanyName ||
              (od as any).order?.customerCompanyName ||
              (od as any).order?.customer?.companyName ||
              undefined,
            basisWeight: design.basisWeight ?? undefined,
            unitName: (od as any).unitName ?? (design as any).unitName ?? undefined,
            isDecalSet: (od as any).isDecalSet ?? (od as any).readyDesign?.isDecalSet ?? (design as any).isDecalSet ?? false,
            availableFrontQty: (od as any).availableFrontQty ?? (od as any).readyDesign?.availableFrontQty ?? null,
            availableBackQty: (od as any).availableBackQty ?? (od as any).readyDesign?.availableBackQty ?? null,
            designerName: design.designer?.fullName || design.designer?.username || undefined,
            createdBy: (od as any).createdBy?.fullName || (od as any).createdBy?.username || undefined,
            proofingAllocations: od.proofingAllocations || undefined,
            productionFlowCode:
              (od as any).productionFlowCode ||
              (od as any).flowCode ||
              (od as any).productionFlow?.code ||
              (design as any).productionFlowCode ||
              (design as any).flowCode ||
              (design as any).productionFlow?.code ||
              undefined,
            flowCode:
              (od as any).productionFlowCode ||
              (od as any).flowCode ||
              (od as any).productionFlow?.code ||
              (design as any).productionFlowCode ||
              (design as any).flowCode ||
              (design as any).productionFlow?.code ||
              undefined,
            productionFlowName:
              (od as any).productionFlowName ||
              (od as any).flowName ||
              (od as any).productionFlow?.name ||
              (design as any).productionFlowName ||
              (design as any).flowName ||
              (design as any).productionFlow?.name ||
              undefined,
            flowName:
              (od as any).productionFlowName ||
              (od as any).flowName ||
              (od as any).productionFlow?.name ||
              (design as any).productionFlowName ||
              (design as any).flowName ||
              (design as any).productionFlow?.name ||
              undefined,
            specification: (() => {
              const rawSpec =
                (od as any).specification ||
                (design as any).specification ||
                (od as any).specifications ||
                (design as any).specifications;

              if (Array.isArray(rawSpec)) {
                return rawSpec.filter((s) => typeof s === "string" && s.trim());
              }

              if (typeof rawSpec === "string" && rawSpec.trim()) {
                // Check if it's a JSON array string
                if (rawSpec.trim().startsWith("[") && rawSpec.trim().endsWith("]")) {
                  try {
                    const parsed = JSON.parse(rawSpec);
                    if (Array.isArray(parsed)) {
                      return parsed.filter((s) => typeof s === "string" && s.trim());
                    }
                  } catch (e) {
                    // Not valid JSON, treat as single string
                  }
                }
                return [rawSpec.trim()];
              }

              return [];
            })(),
          };

          return designItem;
        });

      // 3. Perform 2-pass mapping to auto-fill missing customer name by matching customer code prefix (e.g. YV from 0428YV-N002)
      const getCustomerCode = (code: string): string => {
        const match = code.trim().match(/^\d{4}([A-Z]+)-/);
        return match ? match[1] : "";
      };

      const customerCodeMap = new Map<string, { name?: string; companyName?: string }>();

      // Pre-populate with known common codes in database as a safety net
      customerCodeMap.set("YV", { companyName: "CÔNG TY TNHH SẢN XUẤT THƯƠNG MẠI YAMATO VN" });
      customerCodeMap.set("VG", { companyName: "VITA GREEN" });
      customerCodeMap.set("GW", { companyName: "CÔNG TY TNHH SÀI GÒN YAMATO VN" });
      customerCodeMap.set("PN", { companyName: "VƯỢNG PHÁT NÔNG" });

      // Pass 1: Collect customer names for populated prefixes from other items in list
      designs.forEach((d) => {
        if (d.code && (d.customerName || d.customerCompanyName)) {
          const codePrefix = getCustomerCode(d.code);
          if (codePrefix && !customerCodeMap.has(codePrefix)) {
            customerCodeMap.set(codePrefix, {
              name: d.customerName,
              companyName: d.customerCompanyName,
            });
          }
        }
      });

      // Pass 2: Fallback fill for missing customer names
      designs = designs.map((d) => {
        if (d.code && !d.customerName && !d.customerCompanyName) {
          const codePrefix = getCustomerCode(d.code);
          const mappedCustomer = customerCodeMap.get(codePrefix);
          if (mappedCustomer) {
            return {
              ...d,
              customerName: mappedCustomer.name,
              customerCompanyName: mappedCustomer.companyName,
            };
          }
        }
        return d;
      });

      // Defensive filter if running against older BE that hasn't deployed `isMetaline` query param yet
      const effectiveIsMetaline =
        typeof apiParams.isMetaline === "boolean" ? apiParams.isMetaline : undefined;
      const beforeMetalineFilterCount = designs.length;
      if (effectiveIsMetaline !== undefined) {
        designs = designs.filter((d) => {
          const matLower = (d.materialTypeName || "").toLowerCase();
          const itemIsMetaline =
            matLower.includes("metaline") || matLower.includes("metalize");
          return effectiveIsMetaline ? itemIsMetaline : !itemIsMetaline;
        });
      }
      const hadClientMetalineDrop = designs.length !== beforeMetalineFilterCount;

      // Defensive sort matching BE contract (IsReprint DESC -> IsUrgent DESC -> Customer.IsVip DESC -> Design.CreatedAt DESC -> DesignId DESC)
      designs.sort((a, b) => {
        if (a.isReprint && !b.isReprint) return -1;
        if (!a.isReprint && b.isReprint) return 1;
        if (a.isUrgent && !b.isUrgent) return -1;
        if (!a.isUrgent && b.isUrgent) return 1;
        if (a.customerIsVip && !b.customerIsVip) return -1;
        if (!a.customerIsVip && b.customerIsVip) return 1;
        const aRaw = a.designCreatedAt || a.createdAt;
        const bRaw = b.designCreatedAt || b.createdAt;
        const aTime = aRaw ? new Date(aRaw).getTime() : 0;
        const bTime = bRaw ? new Date(bRaw).getTime() : 0;
        const timeDiff =
          (Number.isNaN(bTime) ? 0 : bTime) - (Number.isNaN(aTime) ? 0 : aTime);
        if (timeDiff !== 0) return timeDiff;
        return (b.designId ?? 0) - (a.designId ?? 0);
      });

      // Server pagination metadata from BE (already filtered by designTypeId + isMetaline and sorted by BE)
      const requestedPage = res.data.page ?? params?.pageNumber ?? 1;
      const requestedPageSize = res.data.size ?? params?.pageSize ?? 50;
      const totalCount = hadClientMetalineDrop
        ? designs.length
        : (res.data.total ?? designs.length);
      const totalPages = hadClientMetalineDrop
        ? Math.max(1, Math.ceil(totalCount / requestedPageSize))
        : (res.data.totalPages ?? Math.max(1, Math.ceil(totalCount / requestedPageSize)));

      // Extract unique design types with counts (for types summary when params has no type filter)
      const designTypeMap = new Map<
        number,
        { id: number; name: string; count: number }
      >();
      designs.forEach((d) => {
        const existing = designTypeMap.get(d.designTypeId);
        if (existing) {
          existing.count++;
        } else {
          designTypeMap.set(d.designTypeId, {
            id: d.designTypeId,
            name: d.designTypeName,
            count: 1,
          });
        }
      });

      // Extract unique material types with counts
      const materialTypeMap = new Map<
        number,
        { id: number; name: string; count: number }
      >();
      designs.forEach((d) => {
        const existing = materialTypeMap.get(d.materialTypeId);
        if (existing) {
          existing.count++;
        } else {
          materialTypeMap.set(d.materialTypeId, {
            id: d.materialTypeId,
            name: d.materialTypeName,
            count: 1,
          });
        }
      });

      return {
        // Pagination meta
        size: requestedPageSize,
        page: requestedPage,
        total: totalCount,
        totalPages,
        designs,
        designTypeOptions: Array.from(designTypeMap.values()),
        materialTypeOptions: Array.from(materialTypeMap.values()),
        // Keep old field name for backward compatibility
        totalCount,
      };
    },
    staleTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: true,
  });
};

// GET /proofing-orders/available-order-details/design-type-summary
export const useProofingAvailableOrderDetailsDesignTypeSummary = (
  enabled: boolean = true,
) => {
  return useQuery<DesignTypeCountResponse[]>({
    queryKey: [
      proofingKeys.all[0],
      "available-order-details",
      "design-type-summary",
    ],
    enabled,
    staleTime: 0,
    refetchOnMount: "always",
    queryFn: async () => {
      // 1. Fetch design types to resolve IDs
      const designTypesRes = await apiRequest.get<any>(API_SUFFIX.DESIGN_TYPES);
      const designTypes = Array.isArray(designTypesRes.data)
        ? designTypesRes.data
        : (designTypesRes.data.items ?? []);

      // 2. Fetch all available designs
      const res = await apiRequest.get<OrderDetailResponsePaginate>(
        API_SUFFIX.PROOFING_AVAILABLE_ORDER_DETAILS,
        { params: { pageNumber: 1, pageSize: 1000 } }
      );
      const orderDetails = res.data.items ?? [];

      const counts: Record<number, number> = {};
      const designTypeNameById = new Map<number, string>();

      // Initialize count for all design types
      designTypes.forEach((dt: any) => {
        counts[dt.id] = 0;
        if (typeof dt.id === "number") {
          designTypeNameById.set(dt.id, dt.name || "");
        }
      });
      counts[999001] = 0; // Nhãn Metaline
      counts[999002] = 0; // Túi Metaline

      orderDetails.forEach((od) => {
        if (!isItemAvailableForProofing(od)) return;
        const design = od.design;
        if (!design) return;

        let designTypeId = design.designTypeId;
        const designTypeName =
          design.designType?.name ||
          (design as any).designTypeName ||
          (designTypeId != null ? designTypeNameById.get(designTypeId) : "") ||
          "";
        const materialTypeName =
          design.materialType?.name ||
          (design as any).materialTypeName ||
          (od as any).materialTypeName ||
          "";

        const lowerDesignName = designTypeName.toLowerCase();
        const lowerMaterialName = materialTypeName.toLowerCase();
        const isMetaline = lowerMaterialName.includes("metaline") || lowerMaterialName.includes("metalize");
        const isRollType = lowerDesignName.includes("cuộn") || lowerDesignName.includes("cuon");

        if (isMetaline && !isRollType) {
          if (lowerDesignName.includes("nhãn") || lowerDesignName.includes("nhan")) {
            designTypeId = 999001;
          } else if (lowerDesignName.includes("túi") || lowerDesignName.includes("tui")) {
            designTypeId = 999002;
          }
        }

        if (designTypeId != null) {
          counts[designTypeId] = (counts[designTypeId] || 0) + 1;
        }
      });

      return Object.entries(counts).map(([id, count]) => ({
        designTypeId: parseInt(id, 10),
        count,
      }));
    },
  });
};

export { proofingCrudApi, proofingKeys };

// ================== PROOFING BY ORDER ==================
// GET /proofing-orders/by-order/{orderId}
export const useProofingOrdersByOrder = (
  orderId: number | null,
  enabled = true,
) => {
  return useQuery<ProofingOrderResponse[]>({
    queryKey: [proofingKeys.all[0], "by-order", orderId],
    enabled: enabled && !!orderId,
    queryFn: async () => {
      const res = await apiRequest.get<
        ProofingOrderResponsePaginate | ProofingOrderResponse[]
      >(API_SUFFIX.PROOFING_BY_ORDER(orderId as number));

      // Handle both paginated response and array response
      if (Array.isArray(res.data)) {
        return res.data;
      }

      // If paginated response, extract items
      return res.data.items ?? [];
    },
  });
};

// ================== PROOFING FOR PRODUCTION ==================
// GET /proofing-orders/for-production

export const useProofingOrdersForProduction = (
  params?: ProofingOrderForProductionListParams,
) => {
  return useQuery<ProofingOrderResponsePaginate>({
    queryKey: [proofingKeys.all[0], "for-production", params],
    queryFn: async () => {
      const res = await apiRequest.get<ProofingOrderResponsePaginate>(
        API_SUFFIX.PROOFING_FOR_PRODUCTION,
        { params },
      );
      return res.data;
    },
  });
};

// ================== UPLOAD / DOWNLOAD FILE ==================
// POST /proofing-orders/{id}/upload-file
// GET  /proofing-orders/{id}/download-file

export const useUploadProofingFile = () => {
  const queryClient = useQueryClient();

  const { data, loading, error, execute, reset } = useAsyncCallback<
    ProofingOrderResponse,
    [{ proofingOrderId: number; file: File }]
  >(async ({ proofingOrderId, file }) => {
    const form = new FormData();
    form.append("proofingFile", file);

    const res = await apiRequest.post<ProofingOrderResponse>(
      API_SUFFIX.PROOFING_UPLOAD_FILE(proofingOrderId),
      form,
      {
        headers: {
          "Content-Type": "multipart/form-data",
        },
      },
    );
    return res.data;
  });

  const mutate = async (args: { proofingOrderId: number; file: File }) => {
    try {
      const result = await execute(args);

      if (result.id != null) {
        queryClient.invalidateQueries({
          queryKey: proofingKeys.detail(result.id),
        });
      }
      queryClient.invalidateQueries({ queryKey: proofingKeys.all });

      toast.success("Thành công", {
        description: "Đã tải lên file bình bài",
      });

      return result;
    } catch (err: unknown) {
      toast.error("Lỗi", {
        description: getErrorMessage(err, "Không thể tải lên file bình bài"),
      });
      throw err;
    }
  };

  return { data, loading, error, mutate, reset };
};

export const useUploadProofingImage = () => {
  const queryClient = useQueryClient();

  const { data, loading, error, execute, reset } = useAsyncCallback<
    ProofingOrderResponse,
    [{ proofingOrderId: number; file: File }]
  >(async ({ proofingOrderId, file }) => {
    const form = new FormData();
    form.append("imageFile", file);

    const res = await apiRequest.post<ProofingOrderResponse>(
      API_SUFFIX.PROOFING_UPLOAD_IMAGE(proofingOrderId),
      form,
      {
        headers: {
          "Content-Type": "multipart/form-data",
        },
      },
    );
    return res.data;
  });

  const mutate = async (args: { proofingOrderId: number; file: File }) => {
    try {
      const result = await execute(args);

      if (result.id != null) {
        queryClient.invalidateQueries({
          queryKey: proofingKeys.detail(result.id),
        });
      }
      queryClient.invalidateQueries({ queryKey: proofingKeys.all });

      toast.success("Thành công", {
        description: "Đã upload ảnh bình bài",
      });

      return result;
    } catch (err: unknown) {
      toast.error("Lỗi", {
        description: getErrorMessage(err, "Không thể upload ảnh bình bài"),
      });
      throw err;
    }
  };

  return { data, loading, error, mutate, reset };
};

export const useUploadProofingImages = () => {
  const queryClient = useQueryClient();

  const { data, loading, error, execute, reset } = useAsyncCallback<
    ProofingOrderResponse,
    [{ proofingOrderId: number; files: File[] }]
  >(async ({ proofingOrderId, files }) => {
    const form = new FormData();
    files.forEach((file) => {
      form.append("files", file);
    });

    const res = await apiRequest.post<ProofingOrderResponse>(
      API_SUFFIX.PROOFING_UPLOAD_IMAGES(proofingOrderId),
      form,
      {
        headers: {
          "Content-Type": "multipart/form-data",
        },
      },
    );
    return res.data;
  });

  const mutate = async (args: { proofingOrderId: number; files: File[] }) => {
    try {
      const result = await execute(args);

      if (result.id != null) {
        queryClient.invalidateQueries({
          queryKey: proofingKeys.detail(result.id),
        });
      }
      queryClient.invalidateQueries({ queryKey: proofingKeys.all });

      toast.success("Thành công", {
        description: `Đã tải lên ${args.files.length} ảnh bình bài`,
      });

      return result;
    } catch (err: unknown) {
      toast.error("Lỗi", {
        description: getErrorMessage(err, "Không thể tải lên ảnh bình bài"),
      });
      throw err;
    }
  };

  return { data, loading, error, mutate, reset };
};

export const useDeleteProofingImage = () => {
  const queryClient = useQueryClient();

  const { data, loading, error, execute, reset } = useAsyncCallback<
    ProofingOrderResponse,
    [{ proofingOrderId: number; imageId: number }]
  >(async ({ proofingOrderId, imageId }) => {
    const res = await apiRequest.delete<ProofingOrderResponse>(
      API_SUFFIX.PROOFING_DELETE_IMAGE(proofingOrderId, imageId),
    );
    return res.data;
  });

  const mutate = async (args: { proofingOrderId: number; imageId: number }) => {
    try {
      const result = await execute(args);

      if (result.id != null) {
        queryClient.invalidateQueries({
          queryKey: proofingKeys.detail(result.id),
        });
      }
      queryClient.invalidateQueries({ queryKey: proofingKeys.all });

      toast.success("Thành công", {
        description: "Đã xóa ảnh bình bài",
      });

      return result;
    } catch (err: unknown) {
      toast.error("Lỗi", {
        description: getErrorMessage(err, "Không thể xóa ảnh bình bài"),
      });
      throw err;
    }
  };

  return { data, loading, error, mutate, reset };
};

// PUT /proofing-orders/{id}/update-file
export const useUpdateProofingFile = () => {
  const queryClient = useQueryClient();

  const { data, loading, error, execute, reset } = useAsyncCallback<
    ProofingOrderResponse,
    [{ proofingOrderId: number; file: File }]
  >(async ({ proofingOrderId, file }) => {
    const form = new FormData();
    form.append("proofingFile", file);

    const res = await apiRequest.put<ProofingOrderResponse>(
      API_SUFFIX.PROOFING_UPDATE_FILE(proofingOrderId),
      form,
      {
        headers: {
          "Content-Type": "multipart/form-data",
        },
      },
    );
    return res.data;
  });

  const mutate = async (args: { proofingOrderId: number; file: File }) => {
    try {
      const result = await execute(args);

      if (result.id != null) {
        queryClient.invalidateQueries({
          queryKey: proofingKeys.detail(result.id),
        });
      }
      queryClient.invalidateQueries({ queryKey: proofingKeys.all });

      toast.success("Thành công", {
        description: "Đã cập nhật file bình bài",
      });

      return result;
    } catch (err: unknown) {
      const error = err as ApiError;
      toast.error("Lỗi", {
        description:
          error?.response?.data?.message ||
          error?.message ||
          "Không thể cập nhật file bình bài",
      });
      throw err;
    }
  };

  return { data, loading, error, mutate, reset };
};

// PUT /proofing-orders/{id}/update-image
export const useUpdateProofingImage = () => {
  const queryClient = useQueryClient();

  const { data, loading, error, execute, reset } = useAsyncCallback<
    ProofingOrderResponse,
    [{ proofingOrderId: number; file: File }]
  >(async ({ proofingOrderId, file }) => {
    const form = new FormData();
    form.append("imageFile", file);

    const res = await apiRequest.put<ProofingOrderResponse>(
      API_SUFFIX.PROOFING_UPDATE_IMAGE(proofingOrderId),
      form,
      {
        headers: {
          "Content-Type": "multipart/form-data",
        },
      },
    );
    return res.data;
  });

  const mutate = async (args: { proofingOrderId: number; file: File }) => {
    try {
      const result = await execute(args);

      if (result.id != null) {
        queryClient.invalidateQueries({
          queryKey: proofingKeys.detail(result.id),
        });
      }
      queryClient.invalidateQueries({ queryKey: proofingKeys.all });

      toast.success("Thành công", {
        description: "Đã cập nhật ảnh bình bài",
      });

      return result;
    } catch (err: unknown) {
      const error = err as ApiError;
      toast.error("Lỗi", {
        description:
          error?.response?.data?.message ||
          error?.message ||
          "Không thể cập nhật ảnh bình bài",
      });
      throw err;
    }
  };

  return { data, loading, error, mutate, reset };
};

const getCachedProofingOrder = (queryClient: any, id: number) => {
  let order = queryClient.getQueryData(["proofing-orders", "detail", id]) as any;
  if (!order) {
    const queries = queryClient.getQueryCache().findAll({ queryKey: ["proofing-orders"] });
    for (const query of queries) {
      const data = query.state.data as any;
      if (data?.items && Array.isArray(data.items)) {
        const found = data.items.find((item: any) => item.id === id);
        if (found) {
          order = found;
          break;
        }
      } else if (Array.isArray(data)) {
        const found = data.find((item: any) => item.id === id);
        if (found) {
          order = found;
          break;
        }
      }
    }
  }
  return order;
};

export const useDownloadProofingFile = () => {
  const queryClient = useQueryClient();
  const { loading, error, execute, reset } = useAsyncCallback<
    void,
    [{ proofingOrderId: number; filename?: string }]
  >(async ({ proofingOrderId, filename }) => {
    const res = await apiRequest.get<ArrayBuffer>(
      API_SUFFIX.PROOFING_DOWNLOAD_FILE(proofingOrderId),
      { responseType: "arraybuffer" },
    );

    const blob = new Blob([res.data]);
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;

    const order = getCachedProofingOrder(queryClient, proofingOrderId);
    const code = order?.code || `BB${String(proofingOrderId).padStart(5, '0')}`;
    const customer = order?.customerName || order?.order?.customerName || "Khách hàng";
    const date = formatDateForFilename(order?.createdAt || new Date());

    link.download = filename || buildFilename(["Bản bình bài", code, customer, date], "pdf");
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  });

  const mutate = async (args: {
    proofingOrderId: number;
    filename?: string;
  }) => {
    try {
      await execute(args);
    } catch (err: unknown) {
      const error = err as ApiError;
      toast.error("Lỗi", {
        description:
          error?.response?.data?.message ||
          error?.message ||
          "Không thể tải file bình bài",
      });
      throw err;
    }
  };

  return { loading, error, mutate, reset };
};
// ================== COMPLETE PROOFING ORDER ==================
// PUT /proofing-orders/{id}/complete

export const useCompleteProofingOrder = () => {
  const queryClient = useQueryClient();

  const { data, loading, error, execute, reset } = useAsyncCallback<
    ProofingOrderResponse,
    [number, boolean?]
  >(async (id: number, forceEmpty?: boolean) => {
    const res = await apiRequest.put<ProofingOrderResponse>(
      API_SUFFIX.PROOFING_COMPLETE(id),
      undefined,
      forceEmpty ? { params: { forceEmpty: true } } : undefined,
    );
    return res.data;
  });

  const mutate = async (id: number, options?: { forceEmpty?: boolean }) => {
    try {
      const result = await execute(id, options?.forceEmpty);

      const targetId = result?.id ?? id;
      if (targetId != null) {
        queryClient.invalidateQueries({
          queryKey: proofingKeys.detail(targetId),
        });
      }
      queryClient.invalidateQueries({ queryKey: proofingKeys.all });
      queryClient.invalidateQueries({ queryKey: ["print-orders"] });
      queryClient.invalidateQueries({ queryKey: ["production-orders"] });

      toast.success("Thành công", {
        description: options?.forceEmpty
          ? "Đã hoàn thành bình bài rỗng"
          : "Đã hoàn tất bình bài",
      });

      return result;
    } catch (err: unknown) {
      const error = err as ApiError;
      toast.error("Lỗi", {
        description:
          error?.response?.data?.message ||
          error?.message ||
          "Không thể hoàn tất bình bài",
      });
      throw err;
    }
  };

  return { data, loading, error, mutate, reset };
};

// ================== PAUSE PROOFING ORDER ==================
// PUT /proofing-orders/{id}/pause
// Note: API accepts optional query parameter "reason"

export const usePauseProofingOrder = () => {
  const queryClient = useQueryClient();

  const { data, loading, error, execute, reset } = useAsyncCallback<
    ProofingOrderResponse,
    [{ id: number } & ProofingOrdersPauseParams]
  >(async ({ id, ...params }) => {
    const url = params.reason
      ? `${API_SUFFIX.PROOFING_PAUSE(id)}?reason=${encodeURIComponent(params.reason)}`
      : API_SUFFIX.PROOFING_PAUSE(id);
    const res = await apiRequest.put<ProofingOrderResponse>(url);
    return res.data;
  });

  const mutate = async (args: { id: number } & ProofingOrdersPauseParams) => {
    try {
      const result = await execute(args);

      if (result.id != null) {
        queryClient.invalidateQueries({
          queryKey: proofingKeys.detail(result.id),
        });
      }
      queryClient.invalidateQueries({ queryKey: proofingKeys.all });

      toast.success("Thành công", {
        description: "Đã tạm dừng bình bài",
      });

      return result;
    } catch (err: unknown) {
      const error = err as ApiError;
      toast.error("Lỗi", {
        description:
          error?.response?.data?.message ||
          error?.message ||
          "Không thể tạm dừng bình bài",
      });
      throw err;
    }
  };

  return { data, loading, error, mutate, reset };
};

export const usePaperSizes = () => {
  return useQuery({
    queryKey: ["paper-sizes"],
    queryFn: async () => {
      const response = await apiRequest.get(API_SUFFIX.PAPER_SIZES, {
        params: { pageSize: 1000 }
      });
      const paginated = PaperSizeResponseIPaginateSchema.parse(response.data);
      // Return items array, or empty array if items is null/undefined
      return paginated.items || [];
    },
  });
};

export const useCreatePaperSize = () => {
  const queryClient = useQueryClient();
  const { data, loading, error, execute, reset } = useAsyncCallback<
    PaperSizeResponse,
    [CreatePaperSizeRequest]
  >(async (payload) => {
    const res = await apiRequest.post<PaperSizeResponse>(
      API_SUFFIX.PAPER_SIZES,
      payload,
    );
    return PaperSizeResponseSchema.parse(res.data);
  });

  const mutate = async (payload: CreatePaperSizeRequest) => {
    try {
      const newPaperSize = await execute(payload);
      // Invalidate and refetch paper sizes list
      await queryClient.invalidateQueries({ queryKey: ["paper-sizes"] });
      toast.success("Thành công", {
        description: "Đã tạo khổ giấy mới thành công",
      });
      return newPaperSize;
    } catch (err: unknown) {
      const error = err as ApiError;
      toast.error("Lỗi", {
        description:
          error?.response?.data?.message ||
          error?.message ||
          "Không thể tạo khổ giấy mới",
      });
      throw err;
    }
  };

  return {
    data,
    loading,
    error,
    mutate,
    reset,
  };
};

export const useRecordPlateExport = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      id,
      request,
    }: {
      id: number;
      request: RecordPlateExportRequest;
    }) => {
      const response = await apiRequest.post(
        API_SUFFIX.PROOFING_RECORD_PLATE(id),
        request,
      );

      // Sử dụng safeParse để tránh throw error khi validation fail
      // Nếu API trả về 200, coi như thành công dù schema validation có thể fail
      const parseResult = ProofingOrderResponseSchema.safeParse(response.data);
      if (parseResult.success) {
        return parseResult.data;
      } else {
        // Log warning nhưng vẫn return response.data vì API đã trả về 200
        console.warn(
          "Schema validation failed for plate export response:",
          parseResult.error,
        );
        return response.data as ProofingOrderResponse;
      }
    },
    onSuccess: (_, { id }) => {
      queryClient.invalidateQueries({ queryKey: ["proofing-orders"] });
      queryClient.invalidateQueries({ queryKey: proofingKeys.detail(id) });
      toast.success("Ghi nhận xuất kẽm thành công", {
        description: "Thông tin xuất kẽm đã được lưu lại.",
      });
    },
    onError: (error: ApiError) => {
      toast.error("Ghi nhận xuất kẽm thất bại", {
        description: error.response?.data?.message || error.message,
      });
    },
  });
};

// ===== Update Plate Export =====
// PUT /api/plate-exports/:id
export const useUpdatePlateExport = () => {
  const queryClient = useQueryClient();

  const { data, loading, error, execute, reset } = useAsyncCallback<
    PlateExportResponse,
    [{ id: number; request: UpdatePlateExportRequest }]
  >(async ({ id, request }) => {
    const res = await apiRequest.put<PlateExportResponse>(
      API_SUFFIX.PLATE_EXPORT_UPDATE(id),
      request,
    );
    return res.data;
  });

  const mutate = async (id: number, request: UpdatePlateExportRequest) => {
    try {
      const result = await execute({ id, request });

      // Invalidate related queries
      queryClient.invalidateQueries({
        queryKey: ["proofing-orders"],
      });
      queryClient.invalidateQueries({
        queryKey: ["plate-exports"],
      });

      toast.success("Thành công", {
        description: "Đã cập nhật thông tin xuất kẽm",
      });

      return result;
    } catch (err: unknown) {
      const error = err as {
        response?: { data?: { message?: string } };
        message?: string;
      };
      const message =
        error?.response?.data?.message ||
        error?.message ||
        "Không thể cập nhật thông tin xuất kẽm";

      toast.error("Lỗi", {
        description: message,
      });

      throw err;
    }
  };

  return {
    data,
    loading,
    error,
    mutate,
    reset,
  };
};

// Record die export - API expects: dieIds (array), notes
export const useRecordDieExportWithFile = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      id,
      dieIds,
      notes,
      dieSizes,
    }: {
      id: number;
      dieIds: number[];
      notes?: string | null;
      dieSizes?: Record<string, string[]>;
    }) => {
      // Build request payload according to RecordDieExportRequest schema
      const requestPayload: RecordDieExportRequest = {
        dieIds,
        notes: notes || undefined,
        dieSizes: dieSizes || undefined,
      };

      // Validate request payload against schema
      const validationResult =
        RecordDieExportRequestSchema.safeParse(requestPayload);
      if (!validationResult.success) {
        throw new Error(
          `Invalid request payload: ${validationResult.error.message}`,
        );
      }

      const response = await apiRequest.post(
        API_SUFFIX.PROOFING_RECORD_DIE(id),
        validationResult.data,
      );

      // Validate response against schema
      const parseResult = ProofingOrderResponseSchema.safeParse(response.data);
      if (parseResult.success) {
        return parseResult.data;
      } else {
        // Log warning nhưng vẫn return response.data vì API đã trả về 200
        console.warn(
          "Schema validation failed for die export response:",
          parseResult.error,
        );
        return response.data as ProofingOrderResponse;
      }
    },
    onSuccess: (_, { id }) => {
      queryClient.invalidateQueries({ queryKey: ["proofing-orders"] });
      queryClient.invalidateQueries({ queryKey: proofingKeys.detail(id) });
      toast.success("Ghi nhận khuôn bế thành công", {
        description: "Thông tin khuôn bế đã được lưu lại.",
      });
    },
    onError: (error: ApiError) => {
      toast.error("Ghi nhận khuôn bế thất bại", {
        description: error.response?.data?.message || error.message,
      });
    },
  });
};
export const useHandToProduction = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: number) => {
      const response = await apiRequest.put(
        API_SUFFIX.PROOFING_HAND_TO_PRODUCTION(id),
      );

      // Sử dụng safeParse để tránh throw error khi validation fail
      const parseResult = ProofingOrderResponseSchema.safeParse(response.data);
      if (parseResult.success) {
        return parseResult.data;
      } else {
        // Log warning nhưng vẫn return response.data vì API đã trả về 200
        console.warn(
          "Schema validation failed for hand to production response:",
          parseResult.error,
        );
        return response.data as ProofingOrderResponse;
      }
    },
    onSuccess: (_, id) => {
      queryClient.invalidateQueries({ queryKey: ["proofing-orders"] });
      queryClient.invalidateQueries({ queryKey: ["proofing-order", id] });
      toast.success("Bàn giao sản xuất thành công", {
        description: "mã bài đã được chuyển sang bộ phận sản xuất.",
      });
    },
    onError: (error: ApiError) => {
      toast.error("Bàn giao sản xuất thất bại", {
        description: error.response?.data?.message || error.message,
      });
    },
  });
};

// ===== GET /proofing-orders/available-quantity/{designId} =====
// Lấy số lượng khả dụng của design cho bình bài

export const useAvailableQuantity = (
  designId: number | null,
  enabled: boolean = true,
) => {
  return useQuery({
    queryKey: [proofingKeys.all[0], "available-quantity", designId],
    enabled: enabled && !!designId,
    queryFn: async () => {
      const res = await apiRequest.get<unknown>(
        API_SUFFIX.PROOFING_AVAILABLE_QUANTITY(designId as number),
      );
      // API response could be a number or an object with quantity field
      // Log for debugging
      console.log(
        "Available quantity API response:",
        res.data,
        typeof res.data,
      );
      return res.data;
    },
    staleTime: 5 * 60 * 1000,
  });
};

// ===== PATCH /proofing-orders/designs/{designId}/available-quantity =====
export const useUpdateAvailableQuantity = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      designId,
      newAvailableQuantity,
    }: {
      designId: number;
      newAvailableQuantity: number;
    }) => {
      const response = await apiRequest.patch<any>(
        API_SUFFIX.PROOFING_UPDATE_AVAILABLE_QUANTITY(designId),
        { newAvailableQuantity },
      );
      return response.data;
    },
    onSuccess: (data) => {
      // Invalidate queries to refresh lists
      queryClient.invalidateQueries({
        queryKey: [proofingKeys.all[0], "available-order-details"],
      });
      queryClient.invalidateQueries({
        queryKey: [proofingKeys.all[0], "available-quantity"],
      });
      queryClient.invalidateQueries({
        queryKey: proofingKeys.all,
      });

      toast.success("Thành công", {
        description: data.message || "Đã cập nhật số lượng có thể bình bài",
      });
    },
    onError: (error: ApiError) => {
      toast.error("Lỗi", {
        description:
          error.response?.data?.message ||
          error.message ||
          "Không thể cập nhật số lượng có thể bình bài",
      });
    },
  });
};

// ================== ADD/REMOVE DESIGNS ==================
// POST /proofing-orders/{id}/designs
export const useAddDesignsToProofingOrder = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      id,
      request,
    }: {
      id: number;
      request: AddDesignsToProofingOrderRequest;
      suppressToast?: boolean;
    }) => {
      const response = await apiRequest.post<ProofingOrderResponse>(
        API_SUFFIX.PROOFING_ADD_DESIGNS(id),
        request,
      );

      const parseResult = ProofingOrderResponseSchema.safeParse(response.data);
      if (parseResult.success) {
        return parseResult.data;
      } else {
        console.warn(
          "Schema validation failed for add designs response:",
          parseResult.error,
        );
        return response.data as ProofingOrderResponse;
      }
    },
    onSuccess: (_, { id, request, suppressToast }) => {
      queryClient.invalidateQueries({ queryKey: proofingKeys.all });
      queryClient.invalidateQueries({ queryKey: proofingKeys.detail(id) });
      // Invalidate available-order-details query to refresh the list
      queryClient.invalidateQueries({
        queryKey: [
          proofingKeys.all[0],
          "available-order-details",
          request.materialTypeId ?? null,
        ],
      });
      if (!suppressToast) {
        toast.success("Thành công", {
          description: "Đã Thêm thiết kế vào Bình Bài",
        });
      }
    },
    onError: (error: ApiError) => {
      // Specific handling for HTTP 409 Conflict – another operator allocated the design
      if (error.response?.status === 409) {
        toast.error("Lỗi", {
          description: "Thiết kế vừa được phân bổ bởi người dùng khác. Vui lòng tải lại dữ liệu.",
        });
        // Refresh queries to get latest data
        queryClient.invalidateQueries({ queryKey: proofingKeys.all });
        queryClient.invalidateQueries({
          queryKey: [proofingKeys.all[0], "available-order-details", null],
        });
      } else {
        toast.error("Lỗi", {
          description: getErrorMessage(error, "Không thể thêm design"),
        });
      }
    },
  });
};

// DELETE /proofing-orders/{id}/designs/{designId}
export const useRemoveDesignFromProofingOrder = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      proofingOrderId,
      proofingOrderDesignId,
    }: {
      proofingOrderId: number;
      proofingOrderDesignId: number;
    }) => {
      const response = await apiRequest.delete<ProofingOrderResponse>(
        API_SUFFIX.PROOFING_REMOVE_DESIGN(
          proofingOrderId,
          proofingOrderDesignId,
        ),
      );

      const parseResult = ProofingOrderResponseSchema.safeParse(response.data);
      if (parseResult.success) {
        return parseResult.data;
      } else {
        console.warn(
          "Schema validation failed for remove design response:",
          parseResult.error,
        );
        return response.data as ProofingOrderResponse;
      }
    },
    onSuccess: (_, { proofingOrderId }) => {
      queryClient.invalidateQueries({ queryKey: proofingKeys.all });
      queryClient.invalidateQueries({
        queryKey: proofingKeys.detail(proofingOrderId),
      });
      toast.success("Thành công", {
        description: "Đã xóa design khỏi bình bài",
      });
    },
    onError: (error: ApiError) => {
      toast.error("Lỗi", {
        description: getErrorMessage(error, "Không thể xóa design"),
      });
    },
  });
};

// POST /api/proofing-orders/designs/reject
export const useRejectDesignFromProofingOrder = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      designId,
      reason,
    }: {
      designId: number;
      reason?: string | null;
    }) => {
      await apiRequest.post<void>(API_SUFFIX.PROOFING_REJECT_DESIGN, {
        designId,
        reason: reason ?? null,
      } as RejectDesignRequest);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: proofingKeys.all });
      queryClient.invalidateQueries({
        queryKey: [proofingKeys.all[0], "available-order-details"],
      });
      toast.success("Đã từ chối thiết kế", {
        description:
          "Thiết kế quay về hàng chờ sẵn sàng. Nếu muốn xóa khỏi đơn hàng, vui lòng thao tác tại trang chi tiết đơn.",
      });
    },
    onError: (error: ApiError) => {
      toast.error("Lỗi", {
        description: getErrorMessage(error, "Không thể từ chối thiết kế"),
      });
    },
  });
};

// ================== CANCEL PROOFING ORDER ==================
// PUT /proofing-orders/{id}/cancel
export const useCancelProofingOrder = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, reason }: { id: number; reason: string }) => {
      const response = await apiRequest.put<ProofingOrderResponse>(
        API_SUFFIX.PROOFING_CANCEL(id),
        { reason },
      );
      return response.data;
    },
    onSuccess: (_, { id }) => {
      queryClient.invalidateQueries({ queryKey: proofingKeys.all });
      queryClient.invalidateQueries({ queryKey: proofingKeys.detail(id) });
      toast.success("Hủy hình bài thành công");
    },
    onError: (error: ApiError) => {
      toast.error("Hủy hình bài thất bại", {
        description: getErrorMessage(error, "Không thể hủy lệnh bình bài"),
      });
    },
  });
};

// ================== GET AVAILABLE BINS ==================
// GET /proofing-orders/available-bins
export const useAvailableBins = (designTypeId?: number | null, enabled: boolean = true) => {
  return useQuery<AvailableBinResponse[]>({
    queryKey: [proofingKeys.all[0], "available-bins", designTypeId],
    enabled,
    queryFn: async () => {
      let finalDesignTypeId = designTypeId;
      if (designTypeId === 999001 || designTypeId === 999002) {
        // Fetch design types to resolve IDs
        const designTypesRes = await apiRequest.get<any>(API_SUFFIX.DESIGN_TYPES);
        const designTypes = Array.isArray(designTypesRes.data)
          ? designTypesRes.data
          : (designTypesRes.data.items ?? []);

        if (designTypeId === 999001) {
          const nhanGiayType = designTypes.find((dt: any) =>
            dt.name.toLowerCase().includes("nhãn") || dt.name.toLowerCase().includes("nhan")
          );
          finalDesignTypeId = nhanGiayType?.id || null;
        } else {
          const tuiType = designTypes.find((dt: any) =>
            dt.name.toLowerCase().includes("túi") || dt.name.toLowerCase().includes("tui")
          );
          finalDesignTypeId = tuiType?.id || null;
        }
      }

      const res = await apiRequest.get<AvailableBinResponse[]>(
        API_SUFFIX.PROOFING_AVAILABLE_BINS,
        {
          params: { designTypeId: finalDesignTypeId ?? undefined }
        }
      );
      return res.data;
    },
  });
};

// ================== GET COMPLETED PROOFING ORDERS ==================
// GET /proofing-orders/completed
export const useCompletedProofingOrders = (params?: CompletedProofingOrderListParams) => {
  return useQuery({
    queryKey: [proofingKeys.all[0], "completed-proofing-orders", params],
    queryFn: async () => {
      const normalizedParams = normalizeParams(params ?? {});
      const res = await apiRequest.get<ProofingOrderResponsePaginate>(
        API_SUFFIX.PROOFING_COMPLETED_LIST,
        { params: normalizedParams }
      );
      return res.data;
    },
  });
};

// ================== UPDATE PROOFING ORDER SCHEDULE STATUS ==================
// PUT /proofing-orders/{id}/schedule-status
export const useUpdateProofingOrderScheduleStatus = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      id,
      scheduleStatus,
    }: {
      id: number;
      scheduleStatus: string;
    }) => {
      const res = await apiRequest.put<ProofingOrderResponse>(
        API_SUFFIX.PROOFING_UPDATE_SCHEDULE_STATUS(id),
        { scheduleStatus }
      );
      return res.data;
    },
    onSuccess: (_, { id }) => {
      queryClient.invalidateQueries({ queryKey: proofingKeys.all });
      queryClient.invalidateQueries({ queryKey: proofingKeys.detail(id) });
      queryClient.invalidateQueries({ queryKey: [proofingKeys.all[0], "completed-proofing-orders"] });
      toast.success("Cập nhật trạng thái điều lệnh thành công");
    },
    onError: (error: ApiError) => {
      toast.error("Cập nhật trạng thái thất bại", {
        description: getErrorMessage(error, "Không thể cập nhật trạng thái"),
      });
    },
  });
};

// ================== UPDATE PROOFING DELIVERY VISIBILITY ==================
// PUT /api/proofing-orders/{id}/delivery-visibility
export const useUpdateProofingDeliveryVisibility = () => {
  const queryClient = useQueryClient();

  return useMutation<ProofingOrderResponse, Error, { id: number; isHiddenFromDelivery: boolean }>({
    mutationFn: async ({ id, isHiddenFromDelivery }) => {
      const res = await apiRequest.put<ProofingOrderResponse>(
        API_SUFFIX.PROOFING_DELIVERY_VISIBILITY(id),
        { isHiddenFromDelivery }
      );
      return res.data;
    },
    onSuccess: (updatedData, variables) => {
      const id = variables.id;
      queryClient.setQueryData(proofingKeys.detail(id), updatedData);
      queryClient.invalidateQueries({ queryKey: proofingKeys.all });
      queryClient.invalidateQueries({ queryKey: ["deliveryNotes"] });
      toast.success(
        variables.isHiddenFromDelivery
          ? "Đã ẩn bình bài khỏi màn hình tạo phiếu giao hàng"
          : "Đã hiện bình bài trên màn hình tạo phiếu giao hàng"
      );
    },
    onError: (error: any) => {
      const message = error.response?.data?.message || error.message || "Cập nhật trạng thái hiển thị thất bại";
      toast.error("Cập nhật thất bại", { description: message });
    },
  });
};

// ================== GET PROOFING ORDER HISTORY ==================
// GET /api/proofing-orders/{id}/history
export const useProofingOrderHistory = (
  id: number | null,
  params?: ProofingOrderHistoryParams,
  enabled: boolean = true
) => {
  return useQuery({
    queryKey: [proofingKeys.all[0], "history", id, params],
    queryFn: async () => {
      if (!id) return null;
      const res = await apiRequest.get<ProofingOrderHistoryResponsePaginate>(
        API_SUFFIX.PROOFING_HISTORY(id),
        {
          params: {
            pageNumber: params?.pageNumber ?? 1,
            pageSize: params?.pageSize ?? 20,
            sortColumn: params?.sortColumn ?? "createdAt",
            sortOrder: params?.sortOrder ?? "desc",
          },
        }
      );
      return res.data;
    },
    enabled: Boolean(enabled && id),
  });
};

