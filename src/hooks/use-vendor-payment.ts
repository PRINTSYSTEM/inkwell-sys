import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { apiRequest } from "@/lib/http";
import { API_SUFFIX } from "@/apis";
import { normalizeParams } from "@/apis/util.api";
import type {
  VendorPaymentResponse,
  VendorPaymentResponsePaginate,
  VendorPaymentListParams,
  CreateVendorPaymentRequest,
  UpdateVendorPaymentRequest,
  CancelVendorPaymentRequest,
  QuickVendorPaymentRequest,
} from "@/Schema/vendor-payment.schema";

type ApiError = {
  response?: { data?: { message?: string } };
  message?: string;
};

export const vendorPaymentKeys = {
  all: ["vendor-payments"] as const,
  lists: () => [...vendorPaymentKeys.all, "list"] as const,
  list: (params?: VendorPaymentListParams) =>
    [...vendorPaymentKeys.lists(), normalizeParams(params || {})] as const,
  details: () => [...vendorPaymentKeys.all, "detail"] as const,
  detail: (id: number) => [...vendorPaymentKeys.details(), id] as const,
};

// GET /api/vendor-payments
export const useVendorPayments = (params?: VendorPaymentListParams) => {
  return useQuery({
    queryKey: vendorPaymentKeys.list(params),
    queryFn: async () => {
      const res = await apiRequest.get<VendorPaymentResponsePaginate>(
        API_SUFFIX.VENDOR_PAYMENTS,
        { params: normalizeParams(params || {}) }
      );
      return res.data;
    },
  });
};

// GET /api/vendor-payments/{id}
export const useVendorPayment = (id: number | null, enabled: boolean = true) => {
  return useQuery({
    queryKey: vendorPaymentKeys.detail(id!),
    enabled: enabled && id !== null && id > 0,
    queryFn: async () => {
      const res = await apiRequest.get<VendorPaymentResponse>(
        API_SUFFIX.VENDOR_PAYMENT_BY_ID(id!)
      );
      return res.data;
    },
  });
};

// POST /api/vendor-payments (Draft)
export const useCreateVendorPayment = () => {
  const queryClient = useQueryClient();

  return useMutation<VendorPaymentResponse, ApiError, CreateVendorPaymentRequest>({
    mutationFn: async (data) => {
      const res = await apiRequest.post<VendorPaymentResponse>(
        API_SUFFIX.VENDOR_PAYMENTS,
        data
      );
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: vendorPaymentKeys.all });
      queryClient.invalidateQueries({ queryKey: ["vendors"] });
      queryClient.invalidateQueries({ queryKey: ["ap-summary"] });
      queryClient.invalidateQueries({ queryKey: ["ap-detail"] });
      toast.success("Tạo phiếu chi nháp thành công");
    },
    onError: (error) => {
      toast.error("Tạo phiếu chi thất bại", {
        description: error.response?.data?.message || error.message,
      });
    },
  });
};

// PUT /api/vendor-payments/{id} (Update Draft)
export const useUpdateVendorPayment = () => {
  const queryClient = useQueryClient();

  return useMutation<
    VendorPaymentResponse,
    ApiError,
    { id: number; data: UpdateVendorPaymentRequest }
  >({
    mutationFn: async ({ id, data }) => {
      const res = await apiRequest.put<VendorPaymentResponse>(
        API_SUFFIX.VENDOR_PAYMENT_BY_ID(id),
        data
      );
      return res.data;
    },
    onSuccess: (_, { id }) => {
      queryClient.invalidateQueries({ queryKey: vendorPaymentKeys.all });
      queryClient.invalidateQueries({ queryKey: vendorPaymentKeys.detail(id) });
      toast.success("Cập nhật phiếu chi thành công");
    },
    onError: (error) => {
      toast.error("Cập nhật phiếu chi thất bại", {
        description: error.response?.data?.message || error.message,
      });
    },
  });
};

// POST /api/vendor-payments/{id}/approve
export const useApproveVendorPayment = () => {
  const queryClient = useQueryClient();

  return useMutation<VendorPaymentResponse, ApiError, number>({
    mutationFn: async (id) => {
      const res = await apiRequest.post<VendorPaymentResponse>(
        API_SUFFIX.VENDOR_PAYMENT_APPROVE(id)
      );
      return res.data;
    },
    onSuccess: (_, id) => {
      queryClient.invalidateQueries({ queryKey: vendorPaymentKeys.all });
      queryClient.invalidateQueries({ queryKey: vendorPaymentKeys.detail(id) });
      toast.success("Duyệt phiếu chi thành công");
    },
    onError: (error) => {
      toast.error("Duyệt phiếu chi thất bại", {
        description: error.response?.data?.message || error.message,
      });
    },
  });
};

// POST /api/vendor-payments/{id}/post (Ghi sổ - Trừ công nợ)
export const usePostVendorPayment = () => {
  const queryClient = useQueryClient();

  return useMutation<VendorPaymentResponse, ApiError, number>({
    mutationFn: async (id) => {
      const res = await apiRequest.post<VendorPaymentResponse>(
        API_SUFFIX.VENDOR_PAYMENT_POST(id)
      );
      return res.data;
    },
    onSuccess: (data, id) => {
      queryClient.invalidateQueries({ queryKey: vendorPaymentKeys.all });
      queryClient.invalidateQueries({ queryKey: vendorPaymentKeys.detail(id) });
      queryClient.invalidateQueries({ queryKey: ["vendors"] });
      if (data.vendorId) {
        queryClient.invalidateQueries({ queryKey: ["vendors", data.vendorId] });
        queryClient.invalidateQueries({ queryKey: ["vendor-settlements", data.vendorId] });
        queryClient.invalidateQueries({ queryKey: ["vendor-debt-summary", data.vendorId] });
        queryClient.invalidateQueries({ queryKey: ["vendor-debt-detail", data.vendorId] });
      }
      queryClient.invalidateQueries({ queryKey: ["vendor-debt-aging"] });
      queryClient.invalidateQueries({ queryKey: ["ap-summary"] });
      queryClient.invalidateQueries({ queryKey: ["ap-detail"] });
      queryClient.invalidateQueries({ queryKey: ["ap-detail-ledger"] });
      toast.success("Ghi sổ phiếu chi thành công (Đã trừ công nợ NCC)");
    },
    onError: (error) => {
      toast.error("Ghi sổ phiếu chi thất bại", {
        description: error.response?.data?.message || error.message,
      });
    },
  });
};

// POST /api/vendor-payments/{id}/cancel
export const useCancelVendorPayment = () => {
  const queryClient = useQueryClient();

  return useMutation<
    VendorPaymentResponse,
    ApiError,
    { id: number; data: CancelVendorPaymentRequest }
  >({
    mutationFn: async ({ id, data }) => {
      const res = await apiRequest.post<VendorPaymentResponse>(
        API_SUFFIX.VENDOR_PAYMENT_CANCEL(id),
        data
      );
      return res.data;
    },
    onSuccess: (_, { id }) => {
      queryClient.invalidateQueries({ queryKey: vendorPaymentKeys.all });
      queryClient.invalidateQueries({ queryKey: vendorPaymentKeys.detail(id) });
      queryClient.invalidateQueries({ queryKey: ["vendors"] });
      queryClient.invalidateQueries({ queryKey: ["ap-summary"] });
      queryClient.invalidateQueries({ queryKey: ["ap-detail"] });
      toast.success("Hủy phiếu chi thành công");
    },
    onError: (error) => {
      toast.error("Hủy phiếu chi thất bại", {
        description: error.response?.data?.message || error.message,
      });
    },
  });
};

// DELETE /api/vendor-payments/{id} (Delete draft)
export const useDeleteVendorPayment = () => {
  const queryClient = useQueryClient();

  return useMutation<void, ApiError, number>({
    mutationFn: async (id) => {
      await apiRequest.delete(API_SUFFIX.VENDOR_PAYMENT_BY_ID(id));
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: vendorPaymentKeys.all });
      toast.success("Xóa phiếu chi nháp thành công");
    },
    onError: (error) => {
      toast.error("Xóa phiếu chi thất bại", {
        description: error.response?.data?.message || error.message,
      });
    },
  });
};

// POST /api/vendors/{vendorId}/create-payment (Quick Payment from Vendor Debt screen)
export const useCreateQuickVendorPayment = () => {
  const queryClient = useQueryClient();

  return useMutation<
    VendorPaymentResponse,
    ApiError,
    { vendorId: number; data: QuickVendorPaymentRequest }
  >({
    mutationFn: async ({ vendorId, data }) => {
      const res = await apiRequest.post<VendorPaymentResponse>(
        API_SUFFIX.VENDOR_CREATE_PAYMENT(vendorId),
        data
      );
      return res.data;
    },
    onSuccess: (data, { vendorId }) => {
      queryClient.invalidateQueries({ queryKey: vendorPaymentKeys.all });
      queryClient.invalidateQueries({ queryKey: ["vendors"] });
      queryClient.invalidateQueries({ queryKey: ["vendors", vendorId] });
      queryClient.invalidateQueries({ queryKey: ["vendor-settlements", vendorId] });
      queryClient.invalidateQueries({ queryKey: ["vendor-debt-summary", vendorId] });
      queryClient.invalidateQueries({ queryKey: ["vendor-debt-detail", vendorId] });
      queryClient.invalidateQueries({ queryKey: ["vendor-debt-aging"] });
      queryClient.invalidateQueries({ queryKey: ["ap-summary"] });
      queryClient.invalidateQueries({ queryKey: ["ap-detail"] });
      queryClient.invalidateQueries({ queryKey: ["ap-detail-ledger"] });
      toast.success("Tạo phiếu chi nhanh thành công");
    },
    onError: (error) => {
      toast.error("Tạo phiếu chi nhanh thất bại", {
        description: error.response?.data?.message || error.message,
      });
    },
  });
};
