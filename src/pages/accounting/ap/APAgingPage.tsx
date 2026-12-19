import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Search,
  RefreshCw,
  Download,
  Loader2,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { useExportAPAging } from "@/hooks/use-ar-ap";
import { useVendorDebtAging } from "@/hooks/use-vendor";
import { formatCurrency } from "@/lib/status-utils";

export default function APAgingPage() {
  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = useState("");
  const [asOfDate, setAsOfDate] = useState<string>(
    new Date().toISOString().split("T")[0]
  );
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 20;

  const {
    data: agingItems = [],
    isLoading,
    isError,
    error,
    refetch,
  } = useVendorDebtAging({
    asOfDate: asOfDate || undefined,
  });

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return agingItems;
    return agingItems.filter(
      (item) =>
        item.vendorCode?.toLowerCase().includes(q) ||
        item.vendorName?.toLowerCase().includes(q)
    );
  }, [agingItems, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / itemsPerPage));
  const pagedItems = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredItems.slice(start, start + itemsPerPage);
  }, [filteredItems, currentPage, itemsPerPage]);

  const totalNotDue = filteredItems.reduce((sum, item) => sum + (item.notDue || 0), 0);
  const totalDays30 = filteredItems.reduce((sum, item) => sum + (item.days30 || 0), 0);
  const totalDays60 = filteredItems.reduce((sum, item) => sum + (item.days60 || 0), 0);
  const totalDays90 = filteredItems.reduce((sum, item) => sum + (item.days90 || 0), 0);
  const totalOverdue = filteredItems.reduce((sum, item) => sum + (item.totalOverdue || 0), 0);
  const grandTotal = filteredItems.reduce((sum, item) => sum + (item.currentDebt || 0), 0);

  const { mutate: exportAging, loading: isExporting } = useExportAPAging();

  const handleExportExcel = async () => {
    await exportAging({
      asOfDate: asOfDate || undefined,
      searchTerm: searchQuery || undefined,
    });
  };

  const handleVendorClick = (vendorId: number | null | undefined) => {
    if (vendorId) {
      navigate(`/accounting/ap?tab=detail&vendorId=${vendorId}`);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-end gap-2">
        <Button variant="outline" onClick={() => refetch()}>
          <RefreshCw className="h-4 w-4 mr-2" />
          Làm mới
        </Button>
        <Button 
          variant="default" 
          size="sm" 
          onClick={handleExportExcel} 
          className="h-9" 
          disabled={isExporting}
        >
          {isExporting ? (
            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
          ) : (
            <Download className="h-4 w-4 mr-2" />
          )}
          Xuất Excel
        </Button>
      </div>

        {/* Error Alert */}
        {isError && (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>Lỗi kết nối</AlertTitle>
            <AlertDescription>
              {error instanceof Error
                ? error.message
                : "Không thể tải dữ liệu. Vui lòng thử lại."}
            </AlertDescription>
          </Alert>
        )}

        {/* Filters */}
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Tìm kiếm theo mã, tên nhà cung cấp..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              className="pl-9"
            />
          </div>
          <div className="flex items-center gap-2">
            <Label htmlFor="asOfDate" className="whitespace-nowrap">
              Tính đến ngày:
            </Label>
            <Input
              id="asOfDate"
              type="date"
              value={asOfDate}
              onChange={(e) => {
                setAsOfDate(e.target.value);
                setCurrentPage(1);
              }}
              className="w-[180px]"
            />
          </div>
        </div>

        {/* Summary Cards */}
        <div className="grid grid-cols-1 md:grid-cols-6 gap-4">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-xs font-medium text-muted-foreground">
                &lt; 30 ngày
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-xl font-bold">
                {formatCurrency(totalNotDue)}
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-xs font-medium text-muted-foreground">
                30 - 60 ngày
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-xl font-bold text-amber-600">
                {formatCurrency(totalDays30)}
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-xs font-medium text-muted-foreground">
                60 - 90 ngày
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-xl font-bold text-orange-600">
                {formatCurrency(totalDays60)}
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-xs font-medium text-muted-foreground">
                &gt; 90 ngày
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-xl font-bold text-red-600">
                {formatCurrency(totalDays90)}
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-xs font-medium text-muted-foreground">
                Tổng quá hạn
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-xl font-bold text-destructive">
                {formatCurrency(totalOverdue)}
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-xs font-medium text-muted-foreground">
                Nợ hiện tại
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-xl font-bold">
                {formatCurrency(grandTotal)}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Table */}
        <div className="rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/50">
                <TableHead className="w-[140px]">Mã NCC</TableHead>
                <TableHead>Tên nhà cung cấp</TableHead>
                <TableHead className="text-right">&lt; 30 ngày</TableHead>
                <TableHead className="text-right">30 - 60 ngày</TableHead>
                <TableHead className="text-right">60 - 90 ngày</TableHead>
                <TableHead className="text-right">&gt; 90 ngày</TableHead>
                <TableHead className="text-right">Tổng quá hạn</TableHead>
                <TableHead className="text-right">Nợ hiện tại</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <TableRow key={i}>
                    {Array.from({ length: 8 }).map((_, j) => (
                      <TableCell key={j}>
                        <Skeleton className="h-5 w-full" />
                      </TableCell>
                    ))}
                  </TableRow>
                ))
              ) : pagedItems.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={8}
                    className="h-24 text-center text-muted-foreground"
                  >
                    Không tìm thấy dữ liệu công nợ nào.
                  </TableCell>
                </TableRow>
              ) : (
                pagedItems.map((item) => (
                  <TableRow
                    key={item.vendorId}
                    className="cursor-pointer hover:bg-muted/50"
                    onClick={() => handleVendorClick(item.vendorId)}
                  >
                    <TableCell className="font-mono text-sm">
                      {item.vendorCode || "—"}
                    </TableCell>
                    <TableCell className="font-medium">
                      {item.vendorName || "—"}
                    </TableCell>
                    <TableCell className="text-right font-medium tabular-nums">
                      {item.notDue > 0 ? formatCurrency(item.notDue) : "—"}
                    </TableCell>
                    <TableCell className="text-right font-medium tabular-nums text-amber-600">
                      {item.days30 > 0 ? formatCurrency(item.days30) : "—"}
                    </TableCell>
                    <TableCell className="text-right font-medium tabular-nums text-orange-600">
                      {item.days60 > 0 ? formatCurrency(item.days60) : "—"}
                    </TableCell>
                    <TableCell className="text-right font-medium tabular-nums text-red-600">
                      {item.days90 > 0 ? formatCurrency(item.days90) : "—"}
                    </TableCell>
                    <TableCell className="text-right font-medium tabular-nums text-destructive">
                      {item.totalOverdue > 0 ? formatCurrency(item.totalOverdue) : "—"}
                    </TableCell>
                    <TableCell className="text-right font-bold tabular-nums">
                      {formatCurrency(item.currentDebt)}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between">
            <p className="text-sm text-muted-foreground">
              Trang {currentPage} / {totalPages} ({filteredItems.length} nhà cung cấp)
            </p>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={currentPage === 1 || isLoading}
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <span className="text-sm font-medium px-2">
                {currentPage} / {totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={currentPage === totalPages || isLoading}
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}
    </div>
  );
}

