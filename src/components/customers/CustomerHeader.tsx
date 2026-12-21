import { ArrowLeft, Pencil, Download, Plus, RefreshCw, Loader2, Crown } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import type { CustomerResponse } from "@/Schema";
import {
  CustomerTypeBadge,
  DebtStatusBadge,
} from "@/components/accounting/StatusBadges";
import { StatusBadge } from "../ui/status-badge";
import { debtStatusLabels } from "@/lib/status-utils";

interface CustomerHeaderProps {
  customer: CustomerResponse;
  onEdit: () => void;
  onExportDebt: () => void;
  onCreateCashReceipt?: () => void;
  onRecalculateDebt?: () => void;
  isRecalculatingDebt?: boolean;
  canViewFinancialInfo?: boolean;
  onToggleVip?: () => void;
  isTogglingVip?: boolean;
}

export function CustomerHeader({
  customer,
  onEdit,
  onExportDebt,
  onCreateCashReceipt,
  onRecalculateDebt,
  isRecalculatingDebt = false,
  canViewFinancialInfo = true,
  onToggleVip,
  isTogglingVip = false,
}: CustomerHeaderProps) {
  const navigate = useNavigate();
  const isVip = Boolean((customer as any).isVip);

  return (
    <div className="sticky top-0 z-10 bg-background border-b shrink-0">
      <div className="px-6 py-1.5">
        {/* Breadcrumb */}
        {/* Header Row */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => navigate(-1)}
              className="h-8 w-8"
            >
              <ArrowLeft className="h-4 w-4" />
            </Button>
            <div>
              <div className="flex items-center gap-2">
                <h1
                  className={`text-base font-semibold ${
                    isVip ? "text-red-700 dark:text-red-400 font-bold" : ""
                  }`}
                >
                  {customer.name ?? customer.companyName ?? "Chưa có tên"}
                </h1>
                {isVip && (
                  <Badge className="bg-red-600 hover:bg-red-600 text-white border-amber-300 text-[10px] px-1.5 py-0 h-5 gap-1 font-bold shadow-sm">
                    <Crown className="h-3 w-3 text-amber-300 fill-amber-300" />
                    VIP
                  </Badge>
                )}
                {customer.code && (
                  <span className="text-xs text-muted-foreground">
                    ({customer.code})
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 mt-1">
                <CustomerTypeBadge type={customer.type ?? undefined} />
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {onToggleVip && (
              <Button
                variant={isVip ? "destructive" : "outline"}
                size="sm"
                onClick={onToggleVip}
                disabled={isTogglingVip}
                className={
                  isVip
                    ? "bg-red-600 hover:bg-red-700 text-white"
                    : "border-red-200 text-red-700 hover:bg-red-50 hover:text-red-800"
                }
                title={isVip ? "Bỏ đánh dấu Khách VIP" : "Đánh dấu là Khách VIP"}
              >
                {isTogglingVip ? (
                  <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                ) : (
                  <Crown
                    className={`h-4 w-4 mr-1.5 ${
                      isVip ? "text-amber-300 fill-amber-300" : "text-red-500"
                    }`}
                  />
                )}
                {isVip ? "Bỏ VIP" : "Đánh dấu VIP"}
              </Button>
            )}
            <Button variant="outline" size="sm" onClick={onEdit}>
              <Pencil className="h-4 w-4 mr-1.5" />
              Cập nhật thông tin
            </Button>
            {canViewFinancialInfo && (
              <>
                {onRecalculateDebt && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={onRecalculateDebt}
                    disabled={isRecalculatingDebt}
                    title="Đồng bộ lại công nợ chính xác từ sổ chi tiết"
                  >
                    {isRecalculatingDebt ? (
                      <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                    ) : (
                      <RefreshCw className="h-4 w-4 mr-1.5" />
                    )}
                    Đồng bộ công nợ
                  </Button>
                )}
                <Button variant="outline" size="sm" onClick={onExportDebt}>
                  <Download className="h-4 w-4 mr-1.5" />
                  Xuất công nợ
                </Button>
                {onCreateCashReceipt && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={onCreateCashReceipt}
                  >
                    <Plus className="h-4 w-4 mr-1.5" />
                    Tạo phiếu thu
                  </Button>
                )}
              </>
            )}
            <Button
              size="sm"
              onClick={() => navigate("/orders/new?customerId=" + customer.id)}
            >
              <Plus className="h-4 w-4 mr-1.5" />
              Tạo đơn hàng
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
