import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { isAxiosError } from "axios";
import { toast } from "sonner";
import { useAuthContext } from "@/context/auth-context";
import { useNotification } from "@/hooks/use-notification";
import { apiRequest } from "@/lib/http";

export type InboxItem = {
  id: number; debt: boolean; type: string; title?: string; message?: string;
  createdAt: string; isRead: boolean; orderId?: number; data?: Record<string, unknown>;
};
type InboxPage = {
  page: number; total: number; totalPages: number; unread: number;
  types: Pick<InboxItem, "debt" | "type">[]; items: InboxItem[];
};
type Filters = { page: number; size: number; isRead?: boolean; search?: string; type?: string };
export type InboxAction =
  | { kind: "read" | "hide"; item: InboxItem }
  | { kind: "read-all" }
  | { kind: "cleanup"; days: 0 | 7 | 30 | 90 };

const base = "/notifications/inbox";
export const itemKey = (n: InboxItem) => (n.debt ? "debt/" : "system/") + n.id;
export const urgent = (n: InboxItem) => !n.debt && ["ProductionStepLate", "CustomerDebtWarning", "ProductionOrdersPaused", "ProofingOrderPaused"].includes(n.type);
const labels: Record<string, string> = {
  CustomerDebtWarning: "Vượt hạn mức công nợ", CustomerPendingOrdersWarning: "Đơn hàng tồn đọng",
  OrderStatusChanged: "Trạng thái đơn hàng", DesignStatusChanged: "Trạng thái thiết kế",
  ProofingOrderCreated: "Tạo bình bài", ProductionStarted: "Bắt đầu sản xuất",
  ProductionCompleted: "Hoàn thành sản xuất", SystemAlert: "Cảnh báo hệ thống",
  ProofingOrderCompleted: "Hoàn thành bình bài", ProofingOrderPaused: "Tạm dừng bình bài",
  ProductionOrdersPaused: "Tạm dừng sản xuất", DesignReverted: "Trả thiết kế",
  DesignAssigned: "Giao thiết kế", DesignApprovedForPrinting: "Chốt in",
  ProofingReturnedFromProduction: "Trả về bình bài", ProductionCompletedForAccounting: "Hoàn thành chờ kế toán",
  ProofingDesignRejected: "Bình bài trả thiết kế", ProofingDesignAddedToBinhBai: "Đã bình bài",
  PrintOrderReturnedToProofing: "Lệnh in trả bình bài", ProductionStepWarning: "Sắp trễ hạn sản xuất",
  ProductionStepLate: "Trễ hạn sản xuất", PrintOrderStatusChanged: "Trạng thái lệnh in",
  ProductionOrderStatusChanged: "Trạng thái sản xuất",
};
export const typeName = (n: Pick<InboxItem, "debt" | "type">) =>
  n.debt ? (n.type === "ar" ? "Công nợ phải thu" : n.type === "ap" ? "Công nợ phải trả" : "Công nợ " + n.type)
    : labels[n.type] || n.type;

function target(n: InboxItem) {
  if (n.debt) return "/notifications/" + n.id + "/preview";
  const data = n.data ?? {};
  const ids = [
    ["/production/", data.ProductionOrderId ?? data.productionOrderId],
    ["/design/detail/", data.DesignId ?? data.designId],
    ["/orders/", n.orderId ?? data.OrderId ?? data.orderId],
    ["/customers/", data.CustomerId ?? data.customerId],
  ] as const;
  for (const [path, id] of ids) {
    if (Number.isSafeInteger(Number(id)) && Number(id) > 0) return path + Number(id);
  }
  if (data.ProofingOrderId || data.proofingOrderId || n.type.startsWith("Proofing")) return "/proofing";
  if (n.type === "ProductionOrdersPaused") return "/production";
}

export function inboxError(error: unknown, action: string) {
  const res = isAxiosError(error) ? error.response : undefined;
  const prefix = "Không thể " + action + ". ";
  if (!res) return prefix + "Chưa nhận được phản hồi. Hãy kiểm tra mạng và tải lại danh sách.";
  if (res.status === 401 || res.status === 403) return prefix + "Hãy đăng nhập lại hoặc nhờ quản trị viên kiểm tra quyền.";
  if (res.status === 404) return prefix + "Không tìm thấy dữ liệu hoặc chức năng này. Hãy tải lại và báo kỹ thuật nếu vẫn gặp lỗi.";
  const code = String(res.data?.error ?? res.data?.Error ?? "").match(/ERR-\d{6}-[A-F0-9]{4}/i)?.[0];
  return prefix + "Máy chủ chưa xử lý được yêu cầu. Hãy chụp màn hình gửi kỹ thuật. " +
    (code ? "Mã tra cứu " + code : "Thời điểm " + new Date().toLocaleString("vi-VN"));
}

export function useInbox(filters: Filters) {
  const { user, isAuthenticated } = useAuthContext();
  const { isConnected } = useNotification();
  const client = useQueryClient();
  const navigate = useNavigate();
  const query = useQuery({
    queryKey: ["notifications", "inbox", user?.id, filters],
    queryFn: async ({ signal }) => (await apiRequest.get<InboxPage>(base, { params: filters, signal })).data,
    enabled: isAuthenticated, staleTime: 10000, retry: 1,
  });

  const change = useMutation({
    mutationFn: async (a: InboxAction) => {
      if (a.kind === "read-all") return (await apiRequest.put<{count:number}>(base + "/read-all")).data;
      if (a.kind === "cleanup") return (await apiRequest.post<{count:number}>(base +
        (a.days === 0 ? "/hide-read" : "/hide-older/" + a.days))).data;
      const url = base + "/" + itemKey(a.item);
      if (a.kind === "read") return (await apiRequest.put<{count:number}>(url + "/read")).data;
      return (await apiRequest.delete<{count:number}>(url)).data;
    },
    onSuccess: ({ count }, a) => {
      if (a.kind === "hide" || a.kind === "cleanup")
        toast.success(count ? "Đã xóa " + count + " thông báo khỏi hộp thư của bạn." : "Không còn thông báo phù hợp để xóa.");
      if (a.kind === "read-all") toast.success("Đã đánh dấu " + count + " thông báo là đã đọc.");
    },
    onError: (e, a) => toast.error(inboxError(e, a.kind === "hide" || a.kind === "cleanup" ? "xóa thông báo" : "đánh dấu đã đọc"), { duration: 12000 }),
    onSettled: (_data, _error, action) => {
      void client.invalidateQueries({ queryKey: ["notifications"] });
      if (action.kind === "read-all" || (action.kind === "read" && action.item.debt)) {
        void client.invalidateQueries({ queryKey: ["debt-notifications", "list"] });
      }
    },
  });
  function openItem(n: InboxItem, fallback: () => void) {
    const path = target(n);
    if (!n.isRead && !n.debt) change.mutate({ kind: "read", item: n });
    if (path) navigate(path);
    else fallback();
  }
  return { ...query, change, openItem, isConnected };
}
