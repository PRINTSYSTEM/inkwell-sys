import { useState, useMemo, useEffect, useRef } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { DateRange } from "react-day-picker";
import {
  Plus,
  Search,
  Filter,
  Building2,
  User,
  ChevronLeft,
  ChevronRight,
  AlertCircle,
  AlertTriangle,
  Calendar,
  Loader2,
  Image as ImageIcon,
  FileText,
  Crown,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { DateRangePicker } from "@/components/forms/DateRangePicker";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { TableSkeleton } from "@/components/ui/skeleton-components";
import { StatusBadge } from "@/components/ui/status-badge";
import { TruncatedText } from "@/components/ui/truncated-text";
import { ImageViewerDialog } from "@/components/design/image-viewer-dialog";
import {
  orderStatusLabels,
  designStatusLabels,
  orderDetailItemStatusLabels,
  orderDetailDerivedStatusLabels,
  formatCurrency,
  formatDate,
} from "@/lib/status-utils";
import type {
  OrderListParams,
  UserRole,
  OrderListResponse,
  OrderDetailListResponse,
} from "@/Schema";
import { useAuth } from "@/hooks";
import { useOrdersByRole } from "@/hooks/use-order";
import { ROLE, ROUTE_PATHS } from "@/constants";
import { SortControls, type SortOrder } from "@/components/ui/sort-controls";

import { useListState } from "@/hooks/use-list-state";

export default function OrderList() {
  const { user } = useAuth();
  const role = user?.role as UserRole;
  const navigate = useNavigate();
  const location = useLocation();
  const isSalePath = location.pathname === ROUTE_PATHS.ORDERS.SALE_ORDERS;

  const {
    currentPage,
    setCurrentPage,
    searchTerm,
    setSearchTerm,
    debouncedSearchTerm,
    statusFilter,
    setStatusFilter,
    sortColumn,
    setSortColumn,
    sortOrder,
    setSortOrder,
    resetPage,
  } = useListState({ defaultStatus: "all" });

  const [dateRange, setDateRange] = useState<DateRange | undefined>();
  const [pageSize, setPageSize] = useState(8);
  const [pageInput, setPageInput] = useState<string>(currentPage.toString());
  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);
  const tableContainerRef = useRef<HTMLDivElement>(null);

  // Filters reset page via useListState setters automatically

  // Build params for API
  const listParams: OrderListParams = useMemo(() => {
    const searchValue = debouncedSearchTerm.trim();

    const params: OrderListParams = {
      pageNumber: currentPage,
      pageSize: pageSize,
      status: statusFilter === "all" ? "" : statusFilter || "",
      // Search term for all relevant fields
      search: searchValue || "",
      customerId: undefined,
      startDate: "",
      endDate: "",
      sortColumn: "",
      sortOrder: "",
    };

    // Add date range if selected
    if (dateRange && dateRange.from) {
      // Set time to start of day
      const startDate = new Date(dateRange.from);
      startDate.setHours(0, 0, 0, 0);
      params.startDate = startDate.toISOString();
    }

    if (dateRange && dateRange.to) {
      // Set time to end of day
      const endDate = new Date(dateRange.to);
      endDate.setHours(23, 59, 59, 999);
      params.endDate = endDate.toISOString();
    }

    if (sortColumn.trim()) {
      params.sortColumn = sortColumn.trim();
      params.sortOrder = sortOrder || "";
    }

    return params;
  }, [
    statusFilter,
    dateRange,
    currentPage,
    pageSize,
    sortColumn,
    sortOrder,
    debouncedSearchTerm,
  ]);

  // Call API
  const { data, isLoading, isError, error } = useOrdersByRole(role, listParams);

  const orders = useMemo(() => data?.items ?? [], [data?.items]);
  const totalOrders = data?.total ?? 0;
  const totalPages = data?.totalPages ?? 1;

  // Sync pageInput with currentPage
  useEffect(() => {
    setPageInput(currentPage.toString());
  }, [currentPage]);

  // Scroll to top of table when page changes
  useEffect(() => {
    if (tableContainerRef.current) {
      tableContainerRef.current.scrollTop = 0;
    }
  }, [currentPage]);

  // Removed auto-adjust currentPage to prevent aggressive resetting on back navigation

  // Orders are already filtered by API, no need for client-side filtering
  // Use orders directly from API response

  // Calculate stats from orders
  const stats = useMemo(() => {
    const allOrders = orders; // Use all orders from API for stats
    return {
      total: totalOrders,
      pending: allOrders.filter((o) => o.status === "pending").length,
      inProgress: allOrders.filter((o) =>
        ["designing", "production", "in_progress"].includes(o.status || ""),
      ).length,
      completed: allOrders.filter((o) => o.status === "completed").length,
      totalRevenue: allOrders.reduce((sum, o) => {
        const order = o as OrderListResponse;
        return sum + (order.totalAmount ?? 0);
      }, 0),
    };
  }, [orders, totalOrders]);

  // Pagination handlers
  const handlePageChange = (newPage: number) => {
    if (newPage >= 1 && newPage <= totalPages) {
      setCurrentPage(newPage);
    }
  };

  const handlePreviousPage = () => {
    if (currentPage > 1) {
      setCurrentPage((prev) => prev - 1);
    }
  };

  const handleNextPage = () => {
    if (currentPage < totalPages) {
      setCurrentPage((prev) => prev + 1);
    }
  };

  const handlePageInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    if (value === "") {
      setPageInput("");
      return;
    }
    const page = parseInt(value, 10);
    if (!isNaN(page)) {
      setPageInput(page.toString());
    }
  };

  const handlePageInputBlur = () => {
    const page = parseInt(pageInput, 10);
    if (!isNaN(page) && page >= 1 && page <= totalPages) {
      setCurrentPage(page);
    } else {
      setPageInput(currentPage.toString());
    }
  };

  const handleOrderClick = (orderId: number) => {
    // Nếu là role SALE, hoặc Admin/Manager đang ở route /orders/sale
    const isSaleView =
      role === ROLE.SALE ||
      ((role === ROLE.ADMIN || role === ROLE.MANAGER) && isSalePath);

    if (isSaleView) {
      navigate(`/accounting/orders/${orderId}?tab=payment`);
    } else {
      navigate(`/orders/${orderId}`);
    }
  };

  const handleDesignClick = (
    designId: number | null | undefined,
    e: React.MouseEvent,
  ) => {
    e.stopPropagation();
    if (designId) {
      navigate(`/design/detail/${designId}`);
    }
  };

  const handleImageClick = (
    imageUrl: string | null | undefined,
    e: React.MouseEvent,
  ) => {
    e.stopPropagation();
    if (imageUrl) {
      setPreviewImageUrl(imageUrl);
    }
  };

  // Permissions
  const isAccounting = role === ROLE.ACCOUNTING;
  const canCreateOrder = !isAccounting;
  const canViewPrice = role !== ROLE.DESIGN && role !== ROLE.DESIGN_LEAD;

  return (
    <div className="h-full flex flex-col overflow-hidden bg-background">
      <div className="flex-1 flex flex-col min-h-0 overflow-hidden px-4 py-4">
        {/* Header */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between mb-4 shrink-0">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Đơn hàng</h1>
          </div>
          <div className="flex items-center gap-3">
            {canCreateOrder && (
              <Link to="/orders/new">
                <Button size="sm" className="gap-2">
                  <Plus className="h-4 w-4" />
                  Tạo đơn mới
                </Button>
              </Link>
            )}
          </div>
        </div>

        {/* Filter Bar */}
        <Card className="border-0 shadow-sm mb-4 shrink-0">
          <CardContent className="p-4">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Tìm theo mã đơn, tên khách hàng..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-9 h-10 sm:h-9 text-sm bg-muted/50 border-0 focus-visible:ring-1"
                />
              </div>
              <div className="flex items-center gap-3">
                <Select
                  value={statusFilter}
                  onValueChange={setStatusFilter}
                >
                  <SelectTrigger className="w-full sm:w-[180px] h-10 sm:h-9 text-sm bg-muted/50 border-0">
                    <Filter className="h-4 w-4 mr-2 text-muted-foreground" />
                    <SelectValue placeholder="Trạng thái" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Tất cả trạng thái</SelectItem>
                    {Object.entries(orderStatusLabels).map(([value, label]) => (
                      <SelectItem key={value} value={value}>
                        {label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <DateRangePicker
                  value={dateRange}
                  onValueChange={(range) => {
                    setDateRange(range);
                    resetPage();
                  }}
                  placeholder="Chọn khoảng thời gian"
                  showClear
                  className="w-full sm:w-[240px] h-10 sm:h-9"
                />
                <div className="w-full lg:w-[360px] min-w-0">
                  <SortControls
                    sortColumn={sortColumn}
                    sortOrder={sortOrder}
                    onSortColumnChange={setSortColumn}
                    onSortOrderChange={setSortOrder}
                    onClear={() => {
                      setSortColumn("");
                      setSortOrder("desc");
                    }}
                    options={[
                      { value: "createdAt", label: "Ngày tạo" },
                      { value: "deliveryDate", label: "Ngày giao" },
                      { value: "code", label: "Mã đơn" },
                      { value: "status", label: "Trạng thái" },
                      { value: "totalAmount", label: "Tổng tiền" },
                    ]}
                    placeholder="Sắp xếp theo"
                  />
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Table */}
        <Card className="flex-1 flex flex-col min-h-0 overflow-hidden border-0 shadow-sm">
          <div ref={tableContainerRef} className="flex-1 overflow-auto">
            <Table>
              <TableHeader className="sticky top-0 bg-background z-10">
                <TableRow className="bg-muted/50 hover:bg-muted/50">
                  <TableHead className="h-10 font-bold text-sm">
                    Mã đơn
                  </TableHead>
                  <TableHead className="h-10 font-bold text-sm">
                    Khách hàng
                  </TableHead>
                  <TableHead className="h-10 font-bold text-sm">
                    Trạng thái
                  </TableHead>
                  <TableHead className="h-10 font-bold text-sm text-center">
                    Thiết kế
                  </TableHead>
                  <TableHead className="h-10 font-bold text-sm">
                    Ngày giao
                  </TableHead>
                  {canViewPrice && (
                    <>
                      <TableHead className="h-10 font-bold text-sm text-right">
                        Tổng tiền
                      </TableHead>
                      <TableHead className="h-10 font-bold text-sm text-right">
                        Tiền cọc
                      </TableHead>
                      <TableHead className="h-10 font-bold text-sm text-right">
                        Còn lại
                      </TableHead>
                    </>
                  )}
                </TableRow>
              </TableHeader>
              <TableBody>
                {/* Loading */}
                {isLoading && !data && (
                  <TableSkeleton
                    cols={canViewPrice ? 8 : 5}
                    rows={8}
                    rowHeight="h-14"
                  />
                )}

                {/* Error */}
                {isError && !isLoading && (
                  <TableRow>
                    <TableCell
                      colSpan={canViewPrice ? 8 : 5}
                      className="h-32 text-center"
                    >
                      <div className="flex flex-col items-center gap-2">
                        <AlertCircle className="h-6 w-6 text-destructive" />
                        <p className="text-destructive">
                          Lỗi khi tải đơn hàng:{" "}
                          {error instanceof Error
                            ? error.message
                            : "Vui lòng thử lại sau."}
                        </p>
                      </div>
                    </TableCell>
                  </TableRow>
                )}

                {/* Data */}
                {(!isLoading || data) &&
                  !isError &&
                  orders.map((order) => {
                    const orderResponse = order as any;

                    const customerName = orderResponse.customerName || null;
                    const customerCompanyName = orderResponse.customerCompanyName || null;
                    const isCompany = !!customerCompanyName;
                    const isCustomerVip = Boolean(orderResponse.customerIsVip || orderResponse.customer?.isVip);
                    const totalAmount = orderResponse.totalAmount ?? 0;
                    const depositAmount = orderResponse.depositAmount ?? 0;
                    const remaining = orderResponse.remainingAmount ?? (totalAmount - depositAmount);
                    const orderDetails = orderResponse.orderDetails ?? [];

                    return (
                      <>
                        <TableRow
                          key={order.id}
                          className={`h-11 cursor-pointer border-x-2 border-t-2 border-border border-l-4 shadow-sm ${
                            isCustomerVip
                              ? "bg-red-50/50 hover:bg-red-100/50 dark:bg-red-950/20 border-l-red-600"
                              : "bg-card hover:bg-muted/40 border-l-primary"
                          }`}
                          onClick={() => handleOrderClick(order.id ?? 0)}
                        >
                          <TableCell className="py-1.5 align-middle">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-bold text-sm text-primary">
                                {order.code || `ORD-${order.id}`}
                              </span>
                              {order.invoiceNumber && (
                                <Badge variant="secondary" className="font-mono text-[10px] py-0 px-1 bg-indigo-50 text-indigo-700 border-indigo-200/60 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-800/40">
                                  HĐ: {order.invoiceNumber}
                                </Badge>
                              )}
                            </div>
                            {order.createdAt && (
                              <p className="text-[10px] font-medium text-muted-foreground mt-0.5">
                                {formatDate(order.createdAt)}
                              </p>
                            )}
                          </TableCell>
                          <TableCell className="py-1.5 align-middle">
                            <div className="flex items-center gap-2">
                              <div className="flex h-7 w-7 items-center justify-center rounded-full bg-muted shrink-0">
                                {isCompany ? (
                                  <Building2 className="h-3.5 w-3.5 text-muted-foreground" />
                                ) : (
                                  <User className="h-3.5 w-3.5 text-muted-foreground" />
                                )}
                              </div>
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <TruncatedText
                                    text={customerName || "-"}
                                    className={`font-semibold text-sm ${isCustomerVip ? "text-red-700 dark:text-red-400 font-bold" : ""}`}
                                  />
                                  {isCustomerVip && (
                                    <Badge className="h-4 px-1.5 text-[9px] font-black bg-red-600 text-white border-none inline-flex items-center gap-0.5 shrink-0">
                                      <Crown className="h-2.5 w-2.5 text-amber-300 fill-amber-300" /> VIP
                                    </Badge>
                                  )}
                                </div>
                                {customerCompanyName && (
                                  <TruncatedText
                                    text={customerCompanyName}
                                    className="text-xs font-medium text-muted-foreground"
                                  />
                                )}
                              </div>
                            </div>
                          </TableCell>
                          <TableCell className="py-1.5 align-middle">
                            <StatusBadge
                              status={order.status}
                              label={
                                orderStatusLabels[order.status || ""] || "N/A"
                              }
                            />
                          </TableCell>
                          <TableCell className="text-center py-1.5 align-middle">
                            <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-muted text-xs font-bold">
                              {order.orderDetails?.length || 0}
                            </span>
                          </TableCell>
                          <TableCell className="py-1.5 align-middle">
                            {order.deliveryDate ? (
                              <div className="flex items-center gap-1.5 text-sm font-semibold">
                                <Calendar className="h-3.5 w-3.5 text-muted-foreground" />
                                {formatDate(order.deliveryDate)}
                              </div>
                            ) : (
                              <span className="text-sm font-medium text-muted-foreground">
                                -
                              </span>
                            )}
                          </TableCell>
                          {canViewPrice && (
                            <>
                              <TableCell className="text-right py-1.5 align-middle font-bold text-sm">
                                {formatCurrency(totalAmount)}
                              </TableCell>
                              <TableCell className="text-right py-1.5 align-middle">
                                <span
                                  className={`text-sm font-bold ${depositAmount > 0
                                      ? "text-green-600"
                                      : "text-muted-foreground"
                                    }`}
                                >
                                  {formatCurrency(depositAmount)}
                                </span>
                              </TableCell>
                              <TableCell className="text-right py-1.5 align-middle">
                                <span
                                  className={`text-sm font-bold ${remaining > 0
                                      ? "text-red-600"
                                      : "text-muted-foreground"
                                    }`}
                                >
                                  {formatCurrency(remaining)}
                                </span>
                              </TableCell>
                            </>
                          )}
                        </TableRow>
                        {/* Expanded Design Rows - Always shown */}
                        {orderDetails.length > 0 && (
                          <TableRow key={`designs-${order.id}`}>
                            <TableCell
                              colSpan={canViewPrice ? 8 : 5}
                              className="p-0 bg-muted/20 border-x-2 border-b-2 border-border border-l-4 border-l-primary"
                            >
                              <div className="px-3 py-1.5 pl-6 bg-muted/10">
                                <div className="overflow-hidden rounded border border-border/70 bg-background">
                                  <Table className="mb-0">
                                    <TableBody>
                                      {orderDetails.map((orderDetail) => {
                                        const detail = orderDetail as any;

                                        const designId = detail.design?.id ?? detail.designId;
                                        const designThumbnailUrl =
                                          detail.design?.designThumbnailUrl ||
                                          detail.designThumbnailUrl ||
                                          detail.design?.thumbnailUrl ||
                                          detail.thumbnailUrl ||
                                          detail.design?.designImageUrl ||
                                          detail.designImageUrl;
                                        const fullImageUrl =
                                          detail.design?.designImageUrl ||
                                          detail.designImageUrl ||
                                          detail.design?.imageUrl ||
                                          detail.imageUrl ||
                                          designThumbnailUrl;
                                        const designCode = detail.design?.code ?? detail.designCode;
                                        const designName = detail.design?.designName ?? detail.designName;
                                        const status = detail.design?.status ?? detail.status;
                                        const quantity = detail.quantity ?? 0;

                                        return (
                                          <TableRow
                                            key={detail.id}
                                            className="hover:bg-muted/40 transition-colors border-b last:border-b-0 border-border/60 cursor-pointer"
                                            onClick={(e) =>
                                              handleDesignClick(designId, e)
                                            }
                                          >
                                            {/* Ảnh */}
                                            <TableCell className="w-[50px] py-1 align-middle">
                                              <div className="relative h-8 w-8 shrink-0 overflow-hidden rounded bg-muted/60 flex items-center justify-center">
                                                {designThumbnailUrl ? (
                                                  <img
                                                    src={designThumbnailUrl}
                                                    alt={
                                                      designCode || "Thiết kế"
                                                    }
                                                    loading="lazy"
                                                    decoding="async"
                                                    className="h-full w-full object-cover cursor-zoom-in"
                                                    onClick={(e) =>
                                                      handleImageClick(
                                                        fullImageUrl || designThumbnailUrl,
                                                        e,
                                                      )
                                                    }
                                                  />
                                                ) : (
                                                  <ImageIcon className="h-4 w-4 text-muted-foreground" />
                                                )}
                                              </div>
                                            </TableCell>

                                            {/* Mã + tên thiết kế */}
                                            <TableCell className="min-w-[200px] py-1 align-middle">
                                              <div className="min-w-0 space-y-0.5">
                                                <div className="flex items-center justify-between gap-2">
                                                  <span className="truncate text-xs font-semibold uppercase tracking-wide text-primary">
                                                    {designCode ||
                                                      `DES-${designId}`}
                                                  </span>
                                                </div>
                                                {designName && (
                                                  <p className="truncate text-[11px] text-muted-foreground">
                                                    {designName}
                                                  </p>
                                                )}
                                              </div>
                                            </TableCell>

                                            {/* Trạng thái */}
                                            <TableCell className="w-[160px] py-1 align-middle">
                                              <StatusBadge
                                                status={status}
                                                label={
                                                  orderDetailItemStatusLabels[status || ""] ||
                                                  orderDetailDerivedStatusLabels[status || ""] ||
                                                  designStatusLabels[status || ""] ||
                                                  status ||
                                                  "N/A"
                                                }
                                              />
                                            </TableCell>

                                            {/* Số lượng */}
                                            <TableCell className="w-[110px] text-right py-1 align-middle">
                                              <span className="inline-flex min-w-[50px] h-5 items-center justify-center rounded bg-muted px-1.5 text-[11px] font-semibold">
                                                x{quantity}
                                              </span>
                                            </TableCell>
                                          </TableRow>
                                        );
                                      })}
                                    </TableBody>
                                  </Table>
                                </div>
                              </div>
                            </TableCell>
                          </TableRow>
                        )}
                      </>
                    );
                  })}

                {/* Empty */}
                {!isLoading && !isError && orders.length === 0 && (
                  <TableRow>
                    <TableCell
                      colSpan={canViewPrice ? 8 : 5}
                      className="h-32 text-center"
                    >
                      <div className="flex flex-col items-center gap-2">
                        <AlertCircle className="h-8 w-8 text-muted-foreground/50" />
                        <p className="text-muted-foreground">
                          {debouncedSearchTerm.trim()
                            ? "Không tìm thấy đơn hàng phù hợp với từ khóa tìm kiếm"
                            : "Không có đơn hàng nào"}
                        </p>
                      </div>
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>

          {/* Pagination */}
          {!isLoading && !isError && totalOrders > 0 && (
            <div className="flex items-center justify-between border-t px-4 py-3 shrink-0 bg-background">
              <div className="text-sm font-medium text-muted-foreground">
                {debouncedSearchTerm.trim() ? (
                  <>
                    Hiển thị {orders.length} / {totalOrders} đơn hàng
                    {orders.length < totalOrders && " (đã lọc theo từ khóa)"}
                  </>
                ) : (
                  <>
                    Hiển thị{" "}
                    <span className="font-bold text-foreground">
                      {orders.length > 0 ? (currentPage - 1) * pageSize + 1 : 0}
                    </span>
                    {" - "}
                    <span className="font-bold text-foreground">
                      {Math.min(currentPage * pageSize, totalOrders)}
                    </span>{" "}
                    trong tổng số{" "}
                    <span className="font-bold text-foreground">
                      {totalOrders}
                    </span>{" "}
                    đơn hàng
                  </>
                )}
              </div>
              <div className="flex items-center space-x-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8"
                  onClick={handlePreviousPage}
                  disabled={currentPage === 1 || isLoading}
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Trang trước</span>
                </Button>
                <div className="flex items-center space-x-1">
                  <span className="text-sm font-medium text-muted-foreground">
                    Trang
                  </span>
                  <Input
                    type="number"
                    min="1"
                    max={totalPages}
                    value={pageInput}
                    onChange={handlePageInputChange}
                    onBlur={handlePageInputBlur}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.currentTarget.blur();
                      }
                    }}
                    className="w-14 h-8 text-center text-sm font-semibold"
                    disabled={isLoading}
                  />
                  <span className="text-sm font-medium text-muted-foreground">
                    / {totalPages}
                  </span>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8"
                  onClick={handleNextPage}
                  disabled={currentPage === totalPages || isLoading}
                >
                  <span className="hidden sm:inline">Trang sau</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          )}
        </Card>
      </div>

      {/* Image Preview Dialog */}
      {previewImageUrl && (
        <ImageViewerDialog
          open={!!previewImageUrl}
          onOpenChange={(open) => !open && setPreviewImageUrl(null)}
          imageUrl={previewImageUrl}
          title="Xem ảnh thiết kế"
        />
      )}
    </div>
  );
}
