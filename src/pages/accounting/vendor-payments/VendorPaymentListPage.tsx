import { useState } from "react";
import { Helmet } from "react-helmet-async";
import { format } from "date-fns";
import { vi } from "date-fns/locale";
import {
  Plus,
  Search,
  Filter,
  RefreshCw,
  CheckCircle,
  FileCheck,
  XCircle,
  Pencil,
  Trash2,
  AlertTriangle,
  Loader2,
  DollarSign,
  Building2,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { formatCurrency } from "@/lib/status-utils";
import { useVendors } from "@/hooks/use-vendor";
import {
  useVendorPayments,
  useApproveVendorPayment,
  usePostVendorPayment,
  useDeleteVendorPayment,
} from "@/hooks/use-vendor-payment";
import type { VendorPaymentResponse, VendorPaymentStatus } from "@/Schema/vendor-payment.schema";
import { VendorPaymentFormDialog } from "./VendorPaymentFormDialog";
import { VendorPaymentCancelDialog } from "./VendorPaymentCancelDialog";

const getStatusBadge = (status: VendorPaymentStatus) => {
  switch (status) {
    case "draft":
      return (
        <Badge variant="outline" className="bg-amber-50 text-amber-700 border-amber-300">
          Nháp
        </Badge>
      );
    case "approved":
      return (
        <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-300">
          Đã duyệt
        </Badge>
      );
    case "posted":
      return (
        <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-300">
          Đã ghi sổ
        </Badge>
      );
    case "cancelled":
      return (
        <Badge variant="outline" className="bg-rose-50 text-rose-700 border-rose-300">
          Đã hủy
        </Badge>
      );
    default:
      return <Badge variant="outline">{status}</Badge>;
  }
};

export default function VendorPaymentListPage() {
  const [pageNumber, setPageNumber] = useState(1);
  const [pageSize] = useState(20);
  const [selectedVendorId, setSelectedVendorId] = useState<number | undefined>(undefined);
  const [selectedStatus, setSelectedStatus] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");

  // Dialog States
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [isCancelOpen, setIsCancelOpen] = useState(false);
  const [editingPayment, setEditingPayment] = useState<VendorPaymentResponse | null>(null);
  const [cancelingPayment, setCancelingPayment] = useState<VendorPaymentResponse | null>(null);
  const [postConfirmPayment, setPostConfirmPayment] = useState<VendorPaymentResponse | null>(null);
  const [deleteConfirmPayment, setDeleteConfirmPayment] = useState<VendorPaymentResponse | null>(null);

  // Queries & Mutations
  const { data: vendorData } = useVendors({ pageNumber: 1, pageSize: 1000 });
  const vendors = vendorData?.items || [];

  const { data: paymentData, isLoading, refetch, isFetching } = useVendorPayments({
    pageNumber,
    pageSize,
    vendorId: selectedVendorId,
    status: selectedStatus !== "all" ? selectedStatus : undefined,
    search: searchQuery || undefined,
  });

  const payments = paymentData?.items || [];
  const totalCount = paymentData?.total || 0;
  const totalPages = paymentData?.totalPages || 1;

  const approveMutation = useApproveVendorPayment();
  const postMutation = usePostVendorPayment();
  const deleteMutation = useDeleteVendorPayment();

  // Handlers
  const handleOpenCreate = () => {
    setEditingPayment(null);
    setIsFormOpen(true);
  };

  const handleOpenEdit = (item: VendorPaymentResponse) => {
    setEditingPayment(item);
    setIsFormOpen(true);
  };

  const handleApprove = async (id: number) => {
    try {
      await approveMutation.mutateAsync(id);
    } catch {
      // toast in hook
    }
  };

  const handleConfirmPost = async () => {
    if (!postConfirmPayment) return;
    try {
      await postMutation.mutateAsync(postConfirmPayment.id);
      setPostConfirmPayment(null);
    } catch {
      // toast in hook
    }
  };

  const handleDelete = async () => {
    if (!deleteConfirmPayment) return;
    try {
      await deleteMutation.mutateAsync(deleteConfirmPayment.id);
      setDeleteConfirmPayment(null);
    } catch {
      // toast in hook
    }
  };

  const handleOpenCancel = (item: VendorPaymentResponse) => {
    setCancelingPayment(item);
    setIsCancelOpen(true);
  };

  // Stats
  const totalPostedAmount = payments
    .filter((p) => p.status === "posted")
    .reduce((sum, p) => sum + (p.amount || 0), 0);
  const totalDraftAmount = payments
    .filter((p) => p.status === "draft" || p.status === "approved")
    .reduce((sum, p) => sum + (p.amount || 0), 0);

  return (
    <>
      <Helmet>
        <title>Quản lý Phiếu chi Nhà cung cấp | ERP</title>
      </Helmet>

      <div className="space-y-6">
        {/* Title Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-800">
              Quản lý Phiếu chi Nhà cung cấp
            </h1>
            <p className="text-sm text-muted-foreground mt-0.5">
              Theo dõi và thực hiện quy trình phiếu chi 4 bước (Nháp → Duyệt → Ghi sổ → Hủy)
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => refetch()}
              disabled={isFetching}
            >
              <RefreshCw className={`h-4 w-4 mr-1.5 ${isFetching ? "animate-spin" : ""}`} />
              Làm mới
            </Button>
            <Button onClick={handleOpenCreate} className="bg-primary hover:bg-primary/90">
              <Plus className="h-4 w-4 mr-1.5" />
              Tạo phiếu chi mới
            </Button>
          </div>
        </div>

        {/* Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Card className="border-slate-200 shadow-sm">
            <CardContent className="p-4 flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-muted-foreground">Tổng số phiếu chi</p>
                <h3 className="text-2xl font-bold text-slate-800 mt-1">{totalCount}</h3>
              </div>
              <div className="h-10 w-10 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center">
                <DollarSign className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>

          <Card className="border-slate-200 shadow-sm">
            <CardContent className="p-4 flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-muted-foreground">
                  Đã ghi sổ (trang hiện tại)
                </p>
                <h3 className="text-2xl font-bold text-emerald-600 mt-1">
                  {formatCurrency(totalPostedAmount)}
                </h3>
              </div>
              <div className="h-10 w-10 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <CheckCircle className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>

          <Card className="border-slate-200 shadow-sm">
            <CardContent className="p-4 flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-muted-foreground">
                  Chờ xử lý (trang hiện tại)
                </p>
                <h3 className="text-2xl font-bold text-amber-600 mt-1">
                  {formatCurrency(totalDraftAmount)}
                </h3>
              </div>
              <div className="h-10 w-10 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center">
                <FileCheck className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Filters */}
        <Card className="border-slate-200 shadow-sm">
          <CardContent className="p-4 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
              {/* Search */}
              <div className="relative">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Mã phiếu, lý do chi..."
                  className="pl-8"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setPageNumber(1);
                  }}
                />
              </div>

              {/* NCC Select */}
              <div>
                <Select
                  value={selectedVendorId ? String(selectedVendorId) : "all"}
                  onValueChange={(val) => {
                    setSelectedVendorId(val === "all" ? undefined : Number(val));
                    setPageNumber(1);
                  }}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Tất cả Nhà cung cấp" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Tất cả Nhà cung cấp</SelectItem>
                    {vendors.map((v) => (
                      <SelectItem key={v.id} value={String(v.id)}>
                        {v.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Status Select */}
              <div>
                <Select
                  value={selectedStatus}
                  onValueChange={(val) => {
                    setSelectedStatus(val);
                    setPageNumber(1);
                  }}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Tất cả trạng thái" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Tất cả trạng thái</SelectItem>
                    <SelectItem value="draft">Nháp (Draft)</SelectItem>
                    <SelectItem value="approved">Đã duyệt (Approved)</SelectItem>
                    <SelectItem value="posted">Đã ghi sổ (Posted)</SelectItem>
                    <SelectItem value="cancelled">Đã hủy (Cancelled)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {/* Reset filter */}
              <div className="flex items-center">
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-xs text-muted-foreground"
                  onClick={() => {
                    setSelectedVendorId(undefined);
                    setSelectedStatus("all");
                    setSearchQuery("");
                    setPageNumber(1);
                  }}
                >
                  Xóa bộ lọc
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Table */}
        <Card className="border-slate-200 shadow-sm">
          <CardContent className="p-0">
            {isLoading ? (
              <div className="flex flex-col items-center justify-center py-16 text-muted-foreground gap-2">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
                <span>Đang tải danh sách phiếu chi...</span>
              </div>
            ) : payments.length === 0 ? (
              <div className="text-center py-16 text-muted-foreground">
                Chưa có phiếu chi nào phù hợp với điều kiện tìm kiếm.
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow className="bg-slate-50">
                    <TableHead className="w-[120px]">Mã phiếu</TableHead>
                    <TableHead>Nhà cung cấp</TableHead>
                    <TableHead className="text-right">Số tiền</TableHead>
                    <TableHead>Hình thức</TableHead>
                    <TableHead>Ngày chi</TableHead>
                    <TableHead>Trạng thái</TableHead>
                    <TableHead>Ghi chú</TableHead>
                    <TableHead className="text-right">Thao tác</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {payments.map((payment) => (
                    <TableRow key={payment.id} className="hover:bg-slate-50/80">
                      <TableCell className="font-semibold text-slate-900">
                        {payment.code || `VP#${payment.id}`}
                      </TableCell>

                      <TableCell className="font-medium text-slate-800">
                        {payment.vendorName || `NCC #${payment.vendorId}`}
                      </TableCell>

                      <TableCell className="text-right font-bold text-slate-900">
                        {formatCurrency(payment.amount)}
                      </TableCell>

                      <TableCell className="text-xs text-muted-foreground">
                        {payment.paymentMethodName || "—"}
                        {payment.bankAccountName && (
                          <span className="block text-[11px] text-slate-500">
                            {payment.bankAccountName}
                          </span>
                        )}
                      </TableCell>

                      <TableCell className="text-sm">
                        {payment.voucherDate
                          ? format(new Date(payment.voucherDate), "dd/MM/yyyy", { locale: vi })
                          : "—"}
                      </TableCell>

                      <TableCell>{getStatusBadge(payment.status)}</TableCell>

                      <TableCell className="max-w-[200px] truncate text-xs text-muted-foreground">
                        {payment.status === "cancelled" ? (
                          <span className="text-rose-600 italic">
                            Lý do hủy: {payment.cancelReason || payment.notes || "Không có"}
                          </span>
                        ) : (
                          payment.reason || payment.notes || "—"
                        )}
                      </TableCell>

                      <TableCell className="text-right space-x-1">
                        {/* Draft actions */}
                        {payment.status === "draft" && (
                          <>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-blue-600 hover:text-blue-700"
                              onClick={() => handleOpenEdit(payment)}
                              title="Sửa nháp"
                            >
                              <Pencil className="h-4 w-4" />
                            </Button>

                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-emerald-600 hover:text-emerald-700"
                              onClick={() => handleApprove(payment.id)}
                              disabled={approveMutation.isPending}
                              title="Duyệt phiếu chi"
                            >
                              <CheckCircle className="h-4 w-4" />
                            </Button>

                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-rose-600 hover:text-rose-700"
                              onClick={() => setDeleteConfirmPayment(payment)}
                              title="Xóa phiếu nháp"
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </>
                        )}

                        {/* Approved actions */}
                        {payment.status === "approved" && (
                          <Button
                            variant="default"
                            size="sm"
                            className="bg-emerald-600 hover:bg-emerald-700 text-white h-7 text-xs px-2.5"
                            onClick={() => setPostConfirmPayment(payment)}
                          >
                            <FileCheck className="h-3.5 w-3.5 mr-1" />
                            Ghi sổ
                          </Button>
                        )}

                        {/* Cancel action for non-posted, non-cancelled */}
                        {payment.status !== "posted" && payment.status !== "cancelled" && (
                          <Button
                            variant="outline"
                            size="sm"
                            className="text-rose-600 border-rose-200 hover:bg-rose-50 h-7 text-xs px-2"
                            onClick={() => handleOpenCancel(payment)}
                          >
                            <XCircle className="h-3.5 w-3.5 mr-1" />
                            Hủy
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}

            {/* Pagination */}
            {totalPages > 1 && (
              <div className="flex items-center justify-between px-4 py-3 border-t border-slate-200 text-xs text-muted-foreground">
                <span>
                  Trang <strong className="text-slate-800">{pageNumber}</strong> /{" "}
                  <strong className="text-slate-800">{totalPages}</strong> (Tổng{" "}
                  <strong className="text-slate-800">{totalCount}</strong> phiếu)
                </span>
                <div className="flex items-center gap-1.5">
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-7 px-2 text-xs"
                    disabled={pageNumber <= 1 || isFetching}
                    onClick={() => setPageNumber((p) => Math.max(1, p - 1))}
                  >
                    <ChevronLeft className="h-3.5 w-3.5 mr-1" />
                    Trước
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-7 px-2 text-xs"
                    disabled={pageNumber >= totalPages || isFetching}
                    onClick={() => setPageNumber((p) => Math.min(totalPages, p + 1))}
                  >
                    Sau
                    <ChevronRight className="h-3.5 w-3.5 ml-1" />
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Form Dialog */}
      <VendorPaymentFormDialog
        open={isFormOpen}
        onOpenChange={setIsFormOpen}
        payment={editingPayment}
      />

      {/* Cancel Dialog */}
      <VendorPaymentCancelDialog
        open={isCancelOpen}
        onOpenChange={setIsCancelOpen}
        payment={cancelingPayment}
      />

      {/* Post Confirm Alert */}
      <AlertDialog
        open={!!postConfirmPayment}
        onOpenChange={(open) => !open && setPostConfirmPayment(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-emerald-700">
              <AlertTriangle className="h-5 w-5 text-emerald-600" />
              Xác nhận Ghi sổ Phiếu chi ({postConfirmPayment?.code})
            </AlertDialogTitle>
            <AlertDialogDescription className="text-slate-600 pt-2">
              Khi bạn bấm <strong>Ghi sổ</strong>, số tiền{" "}
              <strong className="text-emerald-700">
                {formatCurrency(postConfirmPayment?.amount || 0)}
              </strong>{" "}
              sẽ được <strong>trừ chính thức vào Công nợ Nhà cung cấp</strong> và ghi nhận lịch sử vào hệ thống.
              Thao tác này không thể hoàn tác hay tự ý chỉnh sửa sau khi thực hiện.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={postMutation.isPending}>Hủy bỏ</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmPost}
              className="bg-emerald-600 hover:bg-emerald-700 text-white"
              disabled={postMutation.isPending}
            >
              {postMutation.isPending && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              Xác nhận Ghi sổ
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Delete Confirm Alert */}
      <AlertDialog
        open={!!deleteConfirmPayment}
        onOpenChange={(open) => !open && setDeleteConfirmPayment(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="text-rose-600">
              Xóa phiếu chi nháp ({deleteConfirmPayment?.code})
            </AlertDialogTitle>
            <AlertDialogDescription>
              Bạn có chắc chắn muốn xóa phiếu chi nháp này?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteMutation.isPending}>Hủy</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className="bg-rose-600 hover:bg-rose-700 text-white"
              disabled={deleteMutation.isPending}
            >
              {deleteMutation.isPending && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              Xóa phiếu
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
