import {
  ChevronLeft,
  ChevronRight,
  Check,
  ChevronsUpDown,
  Search,
  X,
  ArrowLeft,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { useState } from "react";
import { FilterSection } from "@/components/proofing/FilterSection";
import { DesignTable } from "@/components/proofing/DesignTable";
import { PrepressOrdersTable } from "./PrepressOrdersTable";
import { DateRangePicker } from "@/components/forms/DateRangePicker";
import { DateRange } from "react-day-picker";
import type { FilterOption, DesignItem } from "@/types/proofing";

interface PrepressOrdersHeaderProps {
  designCode: string;
  setDesignCode: (code: string) => void;
  selectedMaterialTypeId: number | null;
  setSelectedMaterialTypeId: (id: number | null) => void;
  materialTypeOptionsForOrders: { id: number; name: string }[];
  // FilterSection props
  designTypeOptions: FilterOption[];
  materialTypeOptions: FilterOption[];
  selectedDesignTypes: number[];
  selectedMaterialTypes: number[];
  currentMaterialTypeId: number | null;
  onDesignTypeChange: (ids: number[]) => void;
  onMaterialTypeChange: (ids: number[]) => void;
  onClearFilters: () => void;
  // DesignTable props for search results
  designs: DesignItem[];
  selectedIds: Set<number>;
  canSelect: (design: DesignItem) => boolean;
  onToggle: (design: DesignItem) => void;
  isLoadingDesigns?: boolean;
  designError: boolean;
  incompleteError: boolean;
  completedError: boolean;
  returnedError: boolean;

  // Actions for shared DesignTable
  onReject?: (design: DesignItem) => void;
  isRejecting?: boolean;
  onFindDie?: (design: DesignItem, dimensions: string) => void;

  // New props for split orders
  hasActiveFilters: boolean;
  incompleteOrders: any[];
  completedOrders: any[];
  productionReturnedOrders: any[];
  loadingIncomplete: boolean;
  loadingCompleted: boolean;
  loadingProductionReturned: boolean;
  completedPage: number;
  setCompletedPage: (page: number) => void;
  completedTotalPages: number;
  completedOrdersPageInput: string;
  setCompletedOrdersPageInput: (val: string) => void;
  handleCompletedPageInputBlur: () => void;
  incompleteTotalCount: number;
  completedTotalCount: number;
  productionReturnedTotalCount: number;
  itemsPerPage: number;
  searchTermLower: string;
  debouncedDesignCode: string;
  onNavigate: (id: number) => void;
  ordersTableRef: React.RefObject<HTMLDivElement>;

  designsTotalCount?: number;
  expandedOrderIds?: Set<number>;
  isConfiguring?: boolean;
  selectedDesigns?: any[];
  shouldShowExpand?: boolean;
  isSelectionEnabled?: boolean;
  selectedCount?: number;
  onAddToExistingClick?: () => void;
  completedDateRange?: DateRange;
  setCompletedDateRange: (range: DateRange | undefined) => void;
  onlyCompleted?: boolean;
}

export function PrepressOrdersHeader({
  designCode,
  setDesignCode,
  selectedMaterialTypeId,
  setSelectedMaterialTypeId,
  materialTypeOptionsForOrders,
  designTypeOptions,
  materialTypeOptions,
  selectedDesignTypes,
  selectedMaterialTypes,
  currentMaterialTypeId,
  onDesignTypeChange,
  onMaterialTypeChange,
  onClearFilters,
  onNavigate,
  ordersTableRef,
  designs,
  selectedIds,
  canSelect,
  onToggle,
  isLoadingDesigns,
  designError,
  incompleteError,
  completedError,
  returnedError,
  // New props
  hasActiveFilters,
  incompleteOrders,
  completedOrders,
  productionReturnedOrders,
  loadingIncomplete,
  loadingCompleted,
  loadingProductionReturned,
  completedPage,
  setCompletedPage,
  completedTotalPages,
  completedOrdersPageInput,
  setCompletedOrdersPageInput,
  handleCompletedPageInputBlur,
  incompleteTotalCount,
  completedTotalCount,
  productionReturnedTotalCount,
  itemsPerPage,
  searchTermLower,
  debouncedDesignCode,
  designsTotalCount = 0,
  // Actions
  onReject,
  isRejecting,
  onFindDie,
  shouldShowExpand = false,
  expandedOrderIds = new Set(),
  isSelectionEnabled = true,
  isConfiguring = false,
  selectedDesigns = [],
  selectedCount = 0,
  onAddToExistingClick,
  completedDateRange,
  setCompletedDateRange,
  onlyCompleted = false,
}: PrepressOrdersHeaderProps) {
  const [materialTypeSearchOpen, setMaterialTypeSearchOpen] = useState(false);

  const isSearchingByCode = debouncedDesignCode.trim().length > 0;
  const hasOrdersMatch =
    incompleteTotalCount > 0 ||
    completedTotalCount > 0 ||
    productionReturnedTotalCount > 0;

  return (
    <div className="relative shrink-0">
      {/* FilterSection */}
      {!onlyCompleted && (
        <FilterSection
          designTypeOptions={designTypeOptions}
          materialTypeOptions={materialTypeOptions}
          selectedDesignTypes={selectedDesignTypes}
          selectedMaterialTypes={selectedMaterialTypes}
          currentMaterialTypeId={currentMaterialTypeId}
          onDesignTypeChange={onDesignTypeChange}
          onMaterialTypeChange={onMaterialTypeChange}
          onClearFilters={onClearFilters}
          hasActiveFilters={hasActiveFilters}
          isConfiguring={isConfiguring}
          selectedCount={selectedCount}
          onAddToExistingClick={onAddToExistingClick}
        />
      )}

      {/* DesignTable - shown when category tab filters are active */}
      {hasActiveFilters && !designError && (
        <div className="mt-4 space-y-4">
          {isLoadingDesigns ? (
            <div className="text-center py-8 text-muted-foreground text-sm">
              Đang tải thiết kế...
            </div>
          ) : designs.length > 0 ? (
            <>
              <DesignTable
                designs={designs}
                selectedIds={selectedIds}
                selectedDesigns={selectedDesigns}
                canSelect={canSelect}
                onToggle={onToggle}
                onReject={onReject}
                isRejecting={isRejecting}
                onFindDie={onFindDie}
                isSelectionEnabled={isSelectionEnabled}
                searchTerm={designCode}
                isConfiguring={isConfiguring}
              />
            </>
          ) : (
            <div className="text-center py-8 text-muted-foreground text-sm">
              Không tìm thấy thiết kế nào khớp bộ lọc đã chọn.
            </div>
          )}
        </div>
      )}

      {/* Main split lists when category tab filters are NOT active */}
      {!hasActiveFilters && (
        <div className="mt-4 space-y-8">
          {/* Section 1 (TOP): Waiting Designs matching search code (shown first when searching by design code) */}
          {isSearchingByCode && !designError && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-extrabold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-500 inline-block animate-pulse"></span>
                  Thiết kế chờ bình bài khớp mã "{debouncedDesignCode}"
                  <span className="text-xs font-bold text-amber-700 bg-amber-100 dark:bg-amber-950 dark:text-amber-300 px-2.5 py-0.5 rounded-full border border-amber-300/60">
                    {designsTotalCount} mã khả dụng
                  </span>
                </h2>
              </div>

              {isLoadingDesigns ? (
                <div className="text-center py-8 text-muted-foreground text-sm">
                  Đang tải danh sách thiết kế chờ bình bài...
                </div>
              ) : designs.length > 0 ? (
                <>
                  <DesignTable
                    designs={designs}
                    selectedIds={selectedIds}
                    selectedDesigns={selectedDesigns}
                    canSelect={canSelect}
                    onToggle={onToggle}
                    onReject={onReject}
                    isRejecting={isRejecting}
                    onFindDie={onFindDie}
                    isSelectionEnabled={isSelectionEnabled}
                    searchTerm={designCode}
                    isConfiguring={isConfiguring}
                  />
                </>
              ) : (
                <div className="text-center py-6 text-muted-foreground text-xs bg-muted/20 rounded-lg border border-dashed p-4">
                  Không còn thiết kế chờ bình bài nào khớp mã hàng <strong>"{debouncedDesignCode}"</strong>.
                </div>
              )}
            </div>
          )}

          {/* Section 2 (BELOW): Notice when searching by code but no orders match */}
          {isSearchingByCode && !hasOrdersMatch && !incompleteError && !completedError && !returnedError && !loadingIncomplete && !loadingCompleted && !loadingProductionReturned && (
            <div className="rounded-lg border border-[#f5c2c2] bg-[#fdf2f2] p-3 text-xs text-red-800 dark:border-red-900/50 dark:bg-red-950/20 dark:text-red-300 font-medium">
              Không tìm thấy lệnh bình bài nào khớp mã hàng <strong>"{debouncedDesignCode}"</strong>.
            </div>
          )}

          {/* Production Returned Orders Section */}
          {!onlyCompleted && !returnedError && (productionReturnedTotalCount > 0 || !isSearchingByCode) && (
            <>
              {productionReturnedTotalCount > 0 && (
                <div className="space-y-4">
                  <PrepressOrdersTable
                    title="Bình bài sản xuất trả về"
                    count={productionReturnedTotalCount}
                    orders={productionReturnedOrders}
                    loading={loadingProductionReturned}
                    shouldShowExpand={false}
                    expandedOrderIds={new Set()}
                    searchTermLower={searchTermLower}
                    debouncedSearchTerm={debouncedDesignCode}
                    onNavigate={onNavigate}
                  />
                </div>
              )}
            </>
          )}

          {/* Incomplete Orders Section */}
          {!onlyCompleted && !incompleteError && (incompleteTotalCount > 0 || !isSearchingByCode) && (
            <div className="space-y-4">
              <PrepressOrdersTable
                title="Bình bài chờ xử lý"
                count={incompleteTotalCount}
                orders={incompleteOrders}
                loading={loadingIncomplete}
                shouldShowExpand={false}
                expandedOrderIds={new Set()}
                searchTermLower={searchTermLower}
                debouncedSearchTerm={debouncedDesignCode}
                onNavigate={onNavigate}
                compactPendingDesigns
              />
            </div>
          )}

          {/* Completed Orders Section */}
          {!completedError && (completedTotalCount > 0 || !!completedDateRange?.from || !isSearchingByCode) && (
            <div className="space-y-4">
              <PrepressOrdersTable
                title="Bình bài đã hoàn tất"
                count={completedTotalCount}
                orders={completedOrders}
                loading={loadingCompleted}
                shouldShowExpand={false}
                expandedOrderIds={new Set()}
                searchTermLower={searchTermLower}
                debouncedSearchTerm={debouncedDesignCode}
                onNavigate={onNavigate}
                headerActions={
                  <DateRangePicker
                    value={completedDateRange}
                    onValueChange={(range) => {
                      setCompletedDateRange(range);
                      setCompletedPage(1);
                    }}
                    placeholder="Lọc theo ngày hoàn thành"
                    showClear
                    className="h-8 text-xs w-[240px] bg-background border border-input"
                  />
                }
              />
              {completedTotalCount > itemsPerPage && (
                <div className="flex items-center justify-between gap-3 bg-background px-1 py-1 border rounded-lg shadow-sm">
                  <div className="text-xs text-muted-foreground ml-2">
                    Hiển thị{" "}
                    <span className="font-semibold text-foreground">
                      {(completedPage - 1) * itemsPerPage + 1}
                    </span>
                    {" - "}
                    <span className="font-semibold text-foreground">
                      {Math.min(
                        completedPage * itemsPerPage,
                        completedTotalCount,
                      )}
                    </span>{" "}
                    /{" "}
                    <span className="font-semibold text-foreground">
                      {completedTotalCount}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-8"
                      onClick={() =>
                        setCompletedPage(Math.max(1, completedPage - 1))
                      }
                      disabled={completedPage === 1 || loadingCompleted}
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </Button>
                    <div className="flex items-center gap-1">
                      <Input
                        type="number"
                        min={1}
                        max={completedTotalPages}
                        value={completedOrdersPageInput}
                        onChange={(e) =>
                          setCompletedOrdersPageInput(e.target.value)
                        }
                        onBlur={handleCompletedPageInputBlur}
                        className="h-8 w-12 text-center text-xs"
                        disabled={loadingCompleted}
                      />
                      <span className="text-xs text-muted-foreground">
                        / {completedTotalPages}
                      </span>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-8"
                      onClick={() =>
                        setCompletedPage(
                          Math.min(completedTotalPages, completedPage + 1),
                        )
                      }
                      disabled={
                        completedPage >= completedTotalPages || loadingCompleted
                      }
                    >
                      <ChevronRight className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
