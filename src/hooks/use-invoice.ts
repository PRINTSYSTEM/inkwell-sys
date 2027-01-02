// src/hooks/use-invoice.ts
import { isAxiosError } from "axios";
import { allPages } from "@/lib/all-pages";
import { type QueryClient, useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/http";
import { API_SUFFIX } from "@/apis";
import { normalizeParams } from "@/apis/util.api";
import { toast } from "sonner";
import type {
  InvoiceResponse,
  InvoiceResponsePaginate,
  CreateInvoiceRequest,
  UpdateInvoiceRequest,
  BillableItemResponse,
  CreateInvoiceFromLinesRequest,
  IssueInvoiceRequest,
  UpdateEInvoiceInfoRequest,
} from "@/Schema/invoice.schema";
import type {
  InvoicListParams,
  InvoicByOrderParams,
  InvoicBillableItemsParams,
  InvoicesVoidParams,
} from "@/Schema";

// The controller returns camelCase, while the exception middleware uses PascalCase.
type InvoiceErrorBody = {
  error?: string;
  Error?: string;
  message?: string;
  errors?: Record<string, string[]>;
  traceId?: string;
};

export function invoiceErrorMessage(error: unknown, action: string, writing = false) {
  const title = `Không thể ${action}.`;
  const check = writing ? " Hãy kiểm tra danh sách hóa đơn trước khi gửi lại để tránh trùng." : "";
  const response = isAxiosError<InvoiceErrorBody>(error) ? error.response : undefined;
  const status = response?.status;
  const data = response?.data;
  const raw = data?.error || data?.Error || data?.message;
  const message = typeof raw === "string" ? raw.trim() : "";
  const code = message.match(/ERR-\d{6}-[A-F0-9]{4}/i)?.[0] || data?.traceId;
  const report = `Hãy chụp thông báo này gửi kỹ thuật. ${code ? "Mã tra cứu " + code : "Thời điểm " + new Date().toLocaleString("vi-VN")}`;

  if (isAxiosError(error) && !response) {
    const reason = error.code === "ECONNABORTED" || error.code === "ETIMEDOUT"
      ? "Máy chủ chưa phản hồi kịp."
      : "Không nhận được phản hồi từ máy chủ. Hãy kiểm tra kết nối mạng.";
    return `Chưa nhận được kết quả khi ${action}. ${reason}${check} Nếu vẫn gặp lỗi, hãy chụp màn hình gửi kỹ thuật.`;
  }
  if (status === 401) return `${title} Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.`;
  if (status === 403) return `${title} Tài khoản chưa có quyền thực hiện thao tác này. Hãy liên hệ quản trị viên.`;
  if (status === 404) return `${title} Không tìm thấy dữ liệu yêu cầu. Hãy tải lại danh sách và kiểm tra mã đã chọn.`;
  if (status === 429) return `${title} Có quá nhiều yêu cầu cùng lúc. Hãy đợi một lát rồi thử lại.`;
  if (status === 400 || status === 409 || status === 422) {
    if (message && /[À-ỹ]/u.test(message) && !/stack trace|exception|SQL|<html|có (một |1 )?lỗi (đã )?(đang )?xảy ra/i.test(message)) {
      return `${title} ${message}`;
    }
    if (status === 409) return `${title} Dữ liệu hóa đơn đã thay đổi. Hãy kiểm tra lại danh sách trước khi tiếp tục.`;
    if (data?.errors) {
      const fields = Object.keys(data.errors).join(" ");
      if (/InvoiceNumber/i.test(fields)) return `${title} Hãy kiểm tra lại số hóa đơn đã nhập.`;
      if (/IssuedAt/i.test(fields)) return `${title} Ngày phát hành không hợp lệ. Hãy chọn lại ngày.`;
      if (/InvoiceQty|Lines/i.test(fields)) return `${title} Hãy chọn dòng giao hàng và nhập số lượng xuất là số nguyên lớn hơn 0.`;
      return `${title} Thông tin gửi lên không hợp lệ. Hãy kiểm tra số hóa đơn, ngày và số lượng đã nhập. ${report}`;
    }
  }
  const reason = status === 502 || status === 503 || status === 504
    ? "Máy chủ tạm thời không phản hồi."
    : status && status >= 500 ? "Máy chủ gặp lỗi khi xử lý yêu cầu." : "Ứng dụng chưa xác nhận được kết quả.";
  return `Chưa xác nhận được kết quả khi ${action}. ${reason}${check} ${report}`;
}

function showInvoiceError(error: unknown, action: string, writing = true) {
  toast.error(invoiceErrorMessage(error, action, writing), { duration: 15000, closeButton: true });
}

// ================== GET INVOICES ==================
// GET /invoices
export const useInvoices = (
  params?: InvoicListParams,
  enabled: boolean = true
) => {
  return useQuery({
    queryKey: ["invoices", params],
    enabled,
    queryFn: async () => {
      const normalizedParams = normalizeParams(
        (params ?? {}) as Record<string, unknown>
      );
      // API returns InvoiceResponsePaginate
      const res = await apiRequest.get<InvoiceResponsePaginate>(
        API_SUFFIX.INVOICES,
        {
          params: normalizedParams,
        }
      );
      return res.data;
    },
  });
};

// ================== GET INVOICE BY ID ==================
// GET /invoices/{id}
export const useInvoice = (id: number | null, enabled: boolean = true) => {
  return useQuery({
    queryKey: ["invoice", id],
    enabled: enabled && !!id,
    queryFn: async () => {
      const res = await apiRequest.get<InvoiceResponse>(
        API_SUFFIX.INVOICE_BY_ID(id as number)
      );
      return res.data;
    },
  });
};

// ================== GET INVOICES BY ORDER ==================
// GET /invoices/by-order/{orderId}
export const useInvoicesByOrder = (
  orderId: number | null,
  params?: InvoicByOrderParams,
  enabled: boolean = true
) => {
  return useQuery({
    queryKey: ["invoices", "by-order", orderId, params],
    enabled: enabled && !!orderId,
    queryFn: async ({ signal }) => {
      if (!params) {
        const items = await allPages<InvoiceResponse>(
          API_SUFFIX.INVOICES_BY_ORDER(orderId as number), {}, signal, invoice => invoice.id
        );
        return { items, total: items.length, page: 1, size: items.length, totalPages: 1 };
      }
      const normalizedParams = normalizeParams(
        (params ?? {}) as Record<string, unknown>
      );
      // API returns InvoiceResponsePaginate
      const res = await apiRequest.get<InvoiceResponsePaginate>(
        API_SUFFIX.INVOICES_BY_ORDER(orderId as number),
        {
          params: normalizedParams,
        }
      );
      return res.data;
    },
  });
};

// ================== CREATE INVOICE ==================
// POST /invoices
export const useCreateInvoice = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (data: CreateInvoiceRequest) => {
      const res = await apiRequest.post<InvoiceResponse>(
        API_SUFFIX.INVOICES,
        data
      );
      return res.data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["invoices"] });
      queryClient.invalidateQueries({ queryKey: ["orders"] }); // Refresh orders to update not_issued count
      if (data.orders?.[0]?.orderId) {
        queryClient.invalidateQueries({
          queryKey: ["invoices", "by-order", data.orders[0].orderId],
        });
      }
      toast.success("Tạo hóa đơn thành công");
    },
    onError: (error: Error) => {
      showInvoiceError(error, "tạo hóa đơn");
    },
  });
};

// ================== UPDATE INVOICE ==================
// PUT /invoices/{id}
export const useUpdateInvoice = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      id,
      data,
    }: {
      id: number;
      data: UpdateInvoiceRequest;
    }) => {
      const res = await apiRequest.put<InvoiceResponse>(
        API_SUFFIX.INVOICE_BY_ID(id),
        data
      );
      return res.data;
    },
    onSuccess: (data, variables) => {
      queryClient.invalidateQueries({ queryKey: ["invoice", variables.id] });
      queryClient.invalidateQueries({ queryKey: ["invoices"] });
      if (data.orders?.[0]?.orderId) {
        queryClient.invalidateQueries({
          queryKey: ["invoices", "by-order", data.orders[0].orderId],
        });
      }
      toast.success("Cập nhật hóa đơn thành công");
    },
    onError: (error: Error) => {
      showInvoiceError(error, "cập nhật hóa đơn");
    },
  });
};

// ================== EXPORT INVOICE ==================
// GET /invoices/{id}/export-sinvoice
export const useExportInvoice = () => {
  return useMutation({
    mutationFn: async (id: number) => {
      const res = await apiRequest.get<Blob>(API_SUFFIX.INVOICE_EXPORT(id), {
        responseType: "blob",
      });
      return res.data;
    },
    onSuccess: (blob, id) => {
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `invoice-${id}.xlsx`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
      toast.success("Xuất hóa đơn thành công");
    },
    onError: (error: Error) => {
      showInvoiceError(error, "tải tệp Excel hóa đơn", false);
    },
  });
};

// ================== GET INVOICE BY ORDER (Legacy) ==================
// GET /invoices/order/{orderId}
// Returns: string (invoice file URL)
export const useInvoiceByOrder = (
  orderId: number | null,
  enabled: boolean = true
) => {
  return useQuery({
    queryKey: ["invoice", "by-order", orderId],
    enabled: enabled && !!orderId,
    queryFn: async () => {
      const res = await apiRequest.get<string>(
        API_SUFFIX.INVOICE_BY_ORDER(orderId as number)
      );
      return res.data;
    },
  });
};

// ================== CREATE INVOICE FROM ORDER (Legacy) ==================
// POST /invoices/order/{orderId}
// Returns: string (invoice file URL)
export const useCreateInvoiceFromOrder = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (orderId: number) => {
      const res = await apiRequest.post<string>(
        API_SUFFIX.INVOICE_BY_ORDER(orderId)
      );
      return res.data;
    },
    onSuccess: (_, orderId) => {
      queryClient.invalidateQueries({
        queryKey: ["invoice", "by-order", orderId],
      });
      queryClient.invalidateQueries({ queryKey: ["invoices"] });
      queryClient.invalidateQueries({
        queryKey: ["invoices", "by-order", orderId],
      });
      toast.success("Tạo hóa đơn từ đơn hàng thành công");
    },
    onError: (error: Error) => {
      showInvoiceError(error, "tạo hóa đơn từ đơn hàng");
    },
  });
};

// ================== GET BILLABLE ITEMS ==================
// GET /invoices/billable-items
export const useBillableItems = (params?: InvoicBillableItemsParams) => {
  return useQuery({
    queryKey: ["billable-items", params],
    queryFn: async () => {
      const normalizedParams = normalizeParams(
        (params ?? {}) as Record<string, unknown>
      );
      const res = await apiRequest.get<BillableItemResponse[]>(
        API_SUFFIX.INVOICES_BILLABLE_ITEMS,
        {
          params: normalizedParams,
        }
      );
      return res.data;
    },
  });
};

// ================== CREATE INVOICE FROM LINES ==================
// POST /invoices/from-lines
function handleInvoiceConflict(error: Error, client: QueryClient, onConflict: () => void, id?: number) {
  if (!isAxiosError(error) || error.response?.status !== 409) return;
  onConflict();
  refreshLinkedOrders(client);
  void client.invalidateQueries({ queryKey: ["invoices"] });
  if (id != null) void client.invalidateQueries({ queryKey: ["invoice", id] });
}

export const useCreateInvoiceFromLines = (onConflict: () => void) => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (data: CreateInvoiceFromLinesRequest) => {
      const res = await apiRequest.post<InvoiceResponse>(
        API_SUFFIX.INVOICES_FROM_LINES,
        data
      );
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["invoices"] });
      queryClient.invalidateQueries({ queryKey: ["billable-items"] });
      toast.success("Tạo hóa đơn từ dòng hàng thành công");
    },
    onError: (error: Error) => {
      handleInvoiceConflict(error, queryClient, onConflict);
    },
  });
};

// ================== ISSUE INVOICE ==================
// PUT /invoices/{id}/issue
function refreshLinkedOrders(queryClient: QueryClient) {
  for (const key of ["orders", "customerOrders", "billable-items"]) {
    void queryClient.invalidateQueries({ queryKey: [key] });
  }
}

export const useIssueInvoice = (onConflict: () => void) => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      id,
      data,
    }: {
      id: number;
      data: IssueInvoiceRequest;
    }) => {
      const res = await apiRequest.put<InvoiceResponse>(
        API_SUFFIX.INVOICE_ISSUE(id),
        data
      );
      return res.data;
    },
    onSuccess: (data, variables) => {
      refreshLinkedOrders(queryClient);
      queryClient.invalidateQueries({ queryKey: ["invoice", variables.id] });
      queryClient.invalidateQueries({ queryKey: ["invoices"] });
      toast.success("Phát hành hóa đơn thành công");
    },
    onError: (error: Error, variables) => {
      handleInvoiceConflict(error, queryClient, onConflict, variables.id);
      if (isAxiosError(error) && error.response?.status === 409) showInvoiceError(error, "phát hành hóa đơn");
    },
  });
};

// ================== UPDATE E-INVOICE INFO ==================
// PUT /invoices/{id}/e-invoice
export const useUpdateEInvoiceInfo = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      id,
      data,
    }: {
      id: number;
      data: UpdateEInvoiceInfoRequest;
    }) => {
      const res = await apiRequest.put<InvoiceResponse>(
        API_SUFFIX.INVOICE_E_INVOICE(id),
        data
      );
      return res.data;
    },
    onSuccess: (data, variables) => {
      queryClient.invalidateQueries({ queryKey: ["invoice", variables.id] });
      queryClient.invalidateQueries({ queryKey: ["invoices"] });
      toast.success("Cập nhật thông tin hóa đơn điện tử thành công");
    },
    onError: (error: Error) => {
      showInvoiceError(error, "cập nhật thông tin hóa đơn điện tử");
    },
  });
};

// ================== VOID INVOICE ==================
// PUT /invoices/{id}/void
export const useVoidInvoice = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      id,
      ...params
    }: { id: number } & InvoicesVoidParams) => {
      const queryParams = params.reason ? { params } : {};
      const res = await apiRequest.put<InvoiceResponse>(
        API_SUFFIX.INVOICE_VOID(id),
        {},
        queryParams
      );
      return res.data;
    },
    onSuccess: (data, variables) => {
      refreshLinkedOrders(queryClient);
      queryClient.invalidateQueries({ queryKey: ["invoice", variables.id] });
      queryClient.invalidateQueries({ queryKey: ["invoices"] });
      toast.success("Hủy hóa đơn thành công");
    },
    onError: (error: Error) => {
      showInvoiceError(error, "hủy hóa đơn");
    },
  });
};

// ================== DELETE INVOICE ==================
// DELETE /invoices/{id}
export const useDeleteInvoice = () => {
  const queryClient = useQueryClient();

  return useMutation<void, Error, number>({
    mutationFn: async (id: number) => {
      await apiRequest.delete(API_SUFFIX.INVOICE_BY_ID(id));
    },
    onSuccess: () => {
      refreshLinkedOrders(queryClient);
      queryClient.invalidateQueries({ queryKey: ["invoices"] });
      toast.success("Xóa hóa đơn thành công");
    },
    onError: (error: Error) => {
      showInvoiceError(error, "xóa hóa đơn");
    },
  });
};

// ================== GET INVOICE SUMMARY STATS ==================
// GET /invoices/summary-stats
export const useInvoiceSummaryStats = () => {
  return useQuery({
    queryKey: ["invoiceSummaryStats"],
    queryFn: async () => {
      const res = await apiRequest.get<{ pendingInvoiceCount: number; issuedTodayCount: number }>(
        API_SUFFIX.INVOICE_SUMMARY_STATS
      );
      return res.data;
    },
  });
};

// ================== ALIASES FOR COMPATIBILITY ==================
// These are aliases for backward compatibility with existing UI components
export const useOrderInvoice = useInvoiceByOrder;
export const useGenerateOrderInvoice = useCreateInvoiceFromOrder;
