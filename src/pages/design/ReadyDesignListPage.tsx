import { useState, useMemo, useEffect, useRef, useLayoutEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useVirtualizer } from "@tanstack/react-virtual";
import { Check, ChevronsUpDown, Loader2, Package, Search, Plus, Trash2, Calendar, FileText, User, Image as ImageIcon, X, RefreshCw, XCircle, Flame, Pencil, RotateCcw, Crown } from "lucide-react";
import { toast } from "sonner";
import { useDebounce } from "use-debounce";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { matchingIds, usePoolAddresses, usePoolCustomers, useReadyPool, usePoolWindow, type PoolRow } from "./useReadyPool";
import { cn } from "@/lib/utils";
import { EditDesignNotesDialog } from "@/components/design/EditDesignNotesDialog";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Table,
  TableHeader,
  TableRow,
  TableHead,
  TableBody,
  TableCell,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { TableSkeleton } from "@/components/ui/skeleton-components";
import { ImageViewerDialog } from "@/components/design/image-viewer-dialog";
import { StatusBadge } from "@/components/ui/status-badge";
import { designStatusLabels, orderStatusLabels, orderDetailItemStatusLabels } from "@/lib/status-utils";
import {
  useCustomer,
  useCreateCustomerAddress,
  useCreateOrderFromReadyDesigns,
  useUpdateReadyDesign,
  useDeleteReadyDesign,
  useResetReadyDesignAvailableQuantity,
  useCancelDesignFromPool,
  useAuth,
} from "@/hooks";
import { ROLE } from "@/constants";
import type { ReadyDesignResponse } from "@/Schema";

// Component to render image thumbnail for each ready design
function DesignImageThumbnail({
  thumbnailUrl,
  largeImageUrl,
  designName,
}: {
  thumbnailUrl?: string | null;
  largeImageUrl?: string | null;
  designName?: string | null;
}) {
  const [hasError, setHasError] = useState(false);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);

  const displayUrl = thumbnailUrl || largeImageUrl;

  if (displayUrl && !hasError) {
    return (
      <>
        <div
          onClick={(e) => {
            e.stopPropagation();
            setIsPreviewOpen(true);
          }}
          className="relative group w-10 h-10 rounded-lg overflow-hidden border border-border/80 shadow-sm transition-all hover:scale-110 hover:shadow-md cursor-zoom-in bg-white dark:bg-zinc-900 flex items-center justify-center"
        >
          <img
            src={displayUrl}
            alt={designName || ""}
            className="w-full h-full object-cover"
            onError={() => setHasError(true)}
          />
          <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-200">
            <Search className="w-3.5 h-3.5 text-white" />
          </div>
        </div>

        <ImageViewerDialog
          open={isPreviewOpen}
          onOpenChange={setIsPreviewOpen}
          imageUrl={largeImageUrl || displayUrl}
          title={designName || ""}
        />
      </>
    );
  }

  return (
    <div className="w-10 h-10 rounded-lg bg-muted/60 flex items-center justify-center border border-border/40">
      <ImageIcon className="w-4 h-4 text-muted-foreground/50" />
    </div>
  );
}

// Render a status badge for design statuses (keeps label mapping consistent)
function renderStatusBadge(status: string | null | undefined) {
  if (!status) return <StatusBadge status="unknown" label="—" />;
  const label = designStatusLabels[status] || status;
  return <StatusBadge status={status} label={label} />;
}

export default function ReadyDesignListPage() {
  const navigate = useNavigate();
  const { user } = useAuth();

  // Filter & Search states
  const [customerSearch, setCustomerSearch] = useState("");
  const [debouncedCustomerSearch] = useDebounce(customerSearch, 300);
  const [selectedCustomer, setSelectedCustomer] = useState<{ id: number; name: string } | null>(null);
  const [customerComboOpen, setCustomerComboOpen] = useState(false);

  const [searchQuery, setSearchQuery] = useState(() => {
    const searchParam = new URLSearchParams(window.location.search).get("search");
    return searchParam || "";
  });
  const [debouncedSearchQuery] = useDebounce(searchQuery, 300);

  // New filters (mirrored from SaleDesignSearch)
  const [selectedTypeId, setSelectedTypeId] = useState<number | null>(null);
  const [materialFilter, setMaterialFilter] = useState<string | null>(null);
  const [dimensionsFilter, setDimensionsFilter] = useState("");
  const [debouncedDimensions] = useDebounce(dimensionsFilter, 300);
  const [binhBaiFilter, setBinhBaiFilter] = useState<string>("all");

  // Selected designs
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [selectedDesignForNotes, setSelectedDesignForNotes] = useState<any | null>(null);

  // Order dialog state
  const [orderDialogOpen, setOrderDialogOpen] = useState(false);
  const [deliveryDate, setDeliveryDate] = useState("");
  const [selectedAddressId, setSelectedAddressId] = useState<string>("");
  const [notes, setNotes] = useState("");

  // Quick address form state
  const [isAddingNewAddress, setIsAddingNewAddress] = useState(false);
  const [newAddressLabel, setNewAddressLabel] = useState("");
  const [newAddressString, setNewAddressString] = useState("");
  const [newAddressRecipient, setNewAddressRecipient] = useState("");
  const [newAddressPhone, setNewAddressPhone] = useState("");

  const resetNewAddressForm = () => {
    setNewAddressLabel("");
    setNewAddressString("");
    setNewAddressRecipient("");
    setNewAddressPhone("");
  };

  const handleSaveQuickAddress = async () => {
    if (!targetCustomerIdForAddresses || !newAddressLabel.trim() || !newAddressString.trim()) return;
    try {
      const newAddr = await createAddressMutation.mutateAsync({
        label: newAddressLabel.trim(),
        address: newAddressString.trim(),
        recipientName: newAddressRecipient.trim() || undefined,
        recipientPhone: newAddressPhone.trim() || undefined,
        isDefault: addresses.length === 0,
      });
      if (newAddr && newAddr.id) {
        setSelectedAddressId(newAddr.id.toString());
      }
      setIsAddingNewAddress(false);
      resetNewAddressForm();
    } catch (err) {
      // Error handled by mutation hook toast
    }
  };

  const [owner, setOwner] = useState<{ id: number; name: string } | null>(null);
  const [reviewing, setReviewing] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkError, setBulkError] = useState(false);
  const selectionOwner = selectedIds.length ? owner : null;
  const targetCustomerIdForAddresses = selectionOwner?.id ?? null;
  const filters = useMemo(() => ({
    customerId: selectedCustomer?.id,
    designTypeId: selectedTypeId ?? undefined,
    materialTypeId: Number(materialFilter) || undefined,
    search: debouncedSearchQuery.trim() || undefined,
    dimensions: debouncedDimensions.trim() || undefined,
    inBinhBai: binhBaiFilter === "all" ? undefined : binhBaiFilter === "in-binh-bai",
  }), [selectedCustomer, selectedTypeId, materialFilter, debouncedSearchQuery, debouncedDimensions, binhBaiFilter]);
  const { pool, types, materials } = useReadyPool(filters, reviewing);
  const designTypes = types.data ?? [];
  const materialOptions = materials.data ?? [];
  const customerQuery = usePoolCustomers(debouncedCustomerSearch, customerComboOpen);
  const loadingCustomers = customerQuery.isLoading;
  const customers = customerQuery.data?.pages.flatMap(page => page.items) ?? [];
  const selected = useMemo(() => new Set(selectedIds), [selectedIds]);
  const totalCount = pool.data?.total ?? 0;
  const rowCount = reviewing ? selectedIds.length : totalCount;
  const loadingDesigns = !reviewing && pool.isLoading;
  const first = pool.data?.items[0];
  const mixed = pool.data?.items.some(row => row.customerId !== first?.customerId);
  const bulkCustomer = selectionOwner ?? selectedCustomer ?? (first && !mixed
    ? { id: first.customerId, name: first.customerName ?? "" } : null);
  const otherCustomer = !reviewing && selectedCustomer && selectionOwner && selectedCustomer.id !== selectionOwner.id;

  const scrollRef = useRef<HTMLDivElement>(null);
  const virtualizer = useVirtualizer({
    count: rowCount,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => 64,
    overscan: 10,
  });
  const virtualRows = virtualizer.getVirtualItems();
  const viewport = usePoolWindow(filters, virtualRows, pool.data, reviewing && selectionOwner
    ? { ids: selectedIds, customerId: selectionOwner.id } : undefined);
  const top = virtualRows[0]?.start ?? 0;
  const bottom = virtualizer.getTotalSize() - (virtualRows.at(-1)?.end ?? 0);
  useLayoutEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
    virtualizer.measure();
  }, [filters, reviewing, virtualizer]);
  useEffect(() => {
    if (!selectedIds.length) setReviewing(false);
  }, [selectedIds.length]);

  const membership = useQuery({
    queryKey: ["ready-designs", "selection", targetCustomerIdForAddresses],
    enabled: !!targetCustomerIdForAddresses,
    gcTime: 0,
    staleTime: 15000,
    retry: false,
    queryFn: ({ signal }) => matchingIds({ customerId: targetCustomerIdForAddresses! }, signal),
  });
  const narrowed = !!(filters.search || filters.designTypeId || filters.materialTypeId ||
    filters.dimensions || filters.inBinhBai !== undefined);
  const scoped = useQuery({
    queryKey: ["ready-designs", "matches", filters, targetCustomerIdForAddresses],
    enabled: !!selectionOwner && narrowed && !otherCustomer && !reviewing,
    gcTime: 0,
    staleTime: 15000,
    retry: false,
    queryFn: ({ signal }) => matchingIds({ ...filters, customerId: targetCustomerIdForAddresses! }, signal),
  });
  const staleSelection = useMemo(() => {
    if (!membership.data) return false;
    const active = new Set(membership.data);
    return selectedIds.some(id => !active.has(id));
  }, [membership.data, selectedIds]);
  const eligible = reviewing ? selectedIds : otherCustomer ? [] : narrowed ? scoped.data : membership.data;
  const matchedCount = useMemo(() => eligible?.reduce((sum, id) => sum + Number(selected.has(id)), 0) ?? 0,
    [eligible, selected]);
  const hiddenCount = eligible ? selectedIds.length - matchedCount : 0;
  const allChecked = matchedCount > 0 && matchedCount === eligible?.length;
  const someChecked = matchedCount > 0;
  const failed = [pool, types, materials, membership, scoped].filter(query => query.isError && query.isEnabled);
  const blocked = !!failed.length || viewport.failed || bulkBusy || bulkError || staleSelection ||
    loadingDesigns || types.isLoading || materials.isLoading ||
    searchQuery !== debouncedSearchQuery || dimensionsFilter !== debouncedDimensions;
  const bulkToken = useRef<AbortController | null>(null);
  useLayoutEffect(() => {
    setBulkError(false);
    setBulkBusy(false);
    return () => bulkToken.current?.abort();
  }, [filters, searchQuery, dimensionsFilter, reviewing]);
  const queryClient = useQueryClient();
  const toggleAll = async (checked: boolean) => {
    if (blocked || !bulkCustomer || otherCustomer) return;
    if (reviewing) { setSelectedIds([]); return; }
    const controller = new AbortController();
    bulkToken.current = controller;
    setBulkBusy(true);
    setBulkError(false);
    try {
      const ids = await matchingIds({ ...filters, customerId: bulkCustomer.id }, controller.signal);
      if (controller.signal.aborted) return;
      // A first page with one customer does not imply every later page has the same owner.
      if (!selectionOwner && !selectedCustomer && ids.length !== totalCount) {
        toast.error("Hãy chọn khách hàng hoặc một thiết kế trước khi chọn hàng loạt.");
        return;
      }
      if (selectedCustomer && ids.length !== totalCount) {
        setBulkError(true);
        return;
      }
      if (!ids.length) {
        toast.error("Không có thiết kế phù hợp của khách hàng đã chọn.");
        return;
      }
      const next = new Set(selected);
      for (const id of ids) {
        if (checked) next.add(id);
        else next.delete(id);
      }
      setOwner(bulkCustomer);
      setSelectedIds([...next]);
      if (selectionOwner && next.size) {
        queryClient.setQueryData(narrowed ? ["ready-designs", "matches", filters, bulkCustomer.id]
          : ["ready-designs", "selection", bulkCustomer.id], ids);
      }
    } catch {
      if (!controller.signal.aborted) setBulkError(true);
    } finally {
      if (!controller.signal.aborted) setBulkBusy(false);
    }
  };
  const refreshPool = () => {
    setBulkError(false);
    void queryClient.invalidateQueries({ queryKey: ["ready-designs"] });
    void types.refetch();
    void materials.refetch();
  };

  // Order Creation Mutation
  const { mutate: createOrderFromReadyDesigns, loading: isCreatingOrder } =
    useCreateOrderFromReadyDesigns();

  const addressQuery = usePoolAddresses(targetCustomerIdForAddresses);
  const { data: addresses = [], isLoading: loadingAddresses } = addressQuery;
  const [summaryReady, setSummaryReady] = useState(false);
  const canSubmit = summaryReady && !membership.isFetching && !blocked && !isCreatingOrder && selectedIds.length > 0 &&
    !addressQuery.isError && !addressQuery.isFetching &&
    addresses.some(a => String(a.id) === selectedAddressId);

  const { data: customerDetail } = useCustomer(
    targetCustomerIdForAddresses,
    !!targetCustomerIdForAddresses
  );

  const createAddressMutation = useCreateCustomerAddress(
    targetCustomerIdForAddresses || 0
  );

  const handleCreateAddressFromProfile = async () => {
    if (!targetCustomerIdForAddresses || !customerDetail?.address) return;
    try {
      await createAddressMutation.mutateAsync({
        label: "Địa chỉ hồ sơ",
        address: customerDetail.address,
        isDefault: true,
        recipientName: customerDetail.representativeName || customerDetail.name || "Khách hàng",
        recipientPhone: customerDetail.phone || undefined,
      });
    } catch (err) {
      // Error handled by mutation hook toast
    }
  };

  const isRowSelectionDisabled = (row: ReadyDesignResponse) =>
    blocked || (targetCustomerIdForAddresses != null && row.customerId !== targetCustomerIdForAddresses);

  const handleSelectRow = (id: number, row: PoolRow) => {
    if (isRowSelectionDisabled(row)) return;
    if (!selectionOwner) setOwner({ id: row.customerId!, name: row.customerName ?? "" });
    setSelectedIds(prev => prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]);
  };

  // Update Ready Design Mutation (for isUrgent flag)
  const { mutate: updateReadyDesign } = useUpdateReadyDesign();
  const { mutate: deleteReadyDesign } = useDeleteReadyDesign();
  const { mutate: resetAvailableQuantity } = useResetReadyDesignAvailableQuantity();
  const { mutate: cancelDesignFromPool } = useCancelDesignFromPool();
  const [updatingUrgentId, setUpdatingUrgentId] = useState<number | null>(null);
  const [updatingReprintId, setUpdatingReprintId] = useState<number | null>(null);
  const [resettingId, setResettingId] = useState<number | null>(null);
  const [designToDelete, setDesignToDelete] = useState<ReadyDesignResponse | null>(null);
  const [designToCancelFromPool, setDesignToCancelFromPool] = useState<ReadyDesignResponse | null>(null);
  const canCancelFromPool = user?.role === ROLE.ADMIN || user?.role === ROLE.SALE;

  const handleResetQuantity = async (designId: number) => {
    setResettingId(designId);
    try {
      await resetAvailableQuantity(designId);
    } catch (err) {
      // Error handled in hook
    } finally {
      setResettingId(null);
    }
  };

  const handleToggleUrgent = async (design: ReadyDesignResponse) => {
    if (!design.id) return;
    setUpdatingUrgentId(design.id);
    try {
      await updateReadyDesign({
        id: design.id,
        data: {
          isUrgent: !design.isUrgent,
        },
      });
    } catch (err) {
      // Error handled by mutation hook
    } finally {
      setUpdatingUrgentId(null);
    }
  };

  const handleToggleReprint = async (design: ReadyDesignResponse) => {
    if (!design.id) return;
    setUpdatingReprintId(design.id);
    try {
      await updateReadyDesign({
        id: design.id,
        data: {
          isReprint: !Boolean((design as any).isReprint),
        },
      });
    } catch (err) {
      // Error handled by mutation hook
    } finally {
      setUpdatingReprintId(null);
    }
  };

  const handleOpenOrderDialog = () => {
    if (selectedIds.length === 0) {
      toast.error("Vui lòng chọn ít nhất một thiết kế");
      return;
    }
    // Set default values (Default to 1 week in the future)
    const nextWeek = new Date();
    nextWeek.setDate(nextWeek.getDate() + 7);
    const yyyy = nextWeek.getFullYear();
    const mm = String(nextWeek.getMonth() + 1).padStart(2, '0');
    const dd = String(nextWeek.getDate()).padStart(2, '0');
    const defaultDateString = `${yyyy}-${mm}-${dd}`;
    setDeliveryDate(defaultDateString);
    setSelectedAddressId("");
    setNotes("");
    setIsAddingNewAddress(false);
    resetNewAddressForm();

    // Try to auto-select default address if available
    const defaultAddr = addresses.find((a) => a.isDefault);
    if (defaultAddr?.id) {
      setSelectedAddressId(defaultAddr.id.toString());
    } else if (addresses.length > 0 && addresses[0].id) {
      setSelectedAddressId(addresses[0].id.toString());
    }

    void membership.refetch();
    setOrderDialogOpen(true);
  };

  // Auto-select address when list becomes available or changes while the dialog is open
  useEffect(() => {
    if (orderDialogOpen && addresses.length > 0) {
      const isValid = addresses.some((a) => a.id?.toString() === selectedAddressId);
      if (!selectedAddressId || !isValid) {
        const defaultAddr = addresses.find((a) => a.isDefault);
        if (defaultAddr?.id) {
          setSelectedAddressId(defaultAddr.id.toString());
        } else if (addresses[0]?.id) {
          setSelectedAddressId(addresses[0].id.toString());
        }
      }
    }
  }, [addresses, orderDialogOpen, selectedAddressId]);

  const handleCreateOrder = async () => {
    if (!canSubmit) return;

    const payload = {
      readyDesignIds: selectedIds,
      customerAddressId: selectedAddressId ? Number(selectedAddressId) : undefined,
      deliveryDate: deliveryDate ? new Date(deliveryDate).toISOString() : undefined,
      note: notes.trim() || undefined,
    };

    try {
      const result = await createOrderFromReadyDesigns(payload);
      setOrderDialogOpen(false);
      setSelectedIds([]);
      if (result?.id) {
        navigate(`/accounting/orders/${result.id}?tab=payment`);
      } else {
        navigate("/accounting/orders");
      }
    } catch (err) {
      // Error handled by mutation hook
    }
  };

  return (
    <div className="h-full flex flex-col overflow-hidden bg-background">
      {/* Header */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between mb-4 shrink-0">
        <div>
          <h1 className="text-2xl font-bold text-foreground">
            Kho thiết kế chờ lên đơn hàng
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="icon"
            onClick={refreshPool}
            disabled={pool.isFetching}
            className="h-9 w-9 border-stone-200 dark:border-zinc-850 rounded-lg animate-none shrink-0 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            title="Làm mới dữ liệu"
          >
            <RefreshCw className={`h-4 w-4 ${pool.isFetching ? "animate-spin" : ""}`} />
          </Button>

          {!bulkCustomer && rowCount > 0 && (
            <span className="text-xs text-muted-foreground">Chọn một thiết kế để chọn hàng loạt cùng khách.</span>
          )}
          {selectedIds.length > 0 && (
            <Button
              disabled={blocked || membership.isFetching}
              onClick={handleOpenOrderDialog}
              className="bg-primary hover:bg-primary/90 text-primary-foreground font-semibold shadow-lg hover:shadow-primary/20 animate-in fade-in duration-300"
            >
              Lên đơn hàng ({selectedIds.length})
            </Button>
          )}
        </div>
      </div>

      {/* Filters */}
      <Card className="p-3 mb-3 shrink-0 border-border/40">
        <CardContent className="p-0">
          <div className="flex flex-wrap gap-3 items-center">
            {/* Search */}
            <div className="relative flex-1 min-w-[200px] max-w-[280px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                placeholder="Tìm theo mã, tên thiết kế..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                }}
                className="pl-9 h-9 text-sm"
              />
            </div>

            {/* Customer filter combo */}
            <Popover open={customerComboOpen} onOpenChange={setCustomerComboOpen}>
              <PopoverTrigger asChild>
                <Button
                  variant="outline"
                  role="combobox"
                  className="justify-between bg-background border-border/80 h-9 px-3 text-sm font-normal w-[200px]"
                >
                  <span className="truncate">
                    {selectedCustomer
                      ? `KH: ${selectedCustomer.name}`
                      : "Lọc theo khách hàng..."}
                  </span>
                  <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-[300px] p-0 bg-popover border border-border" align="start">
                <Command shouldFilter={false} className="w-full">
                  <CommandInput
                    placeholder="Tìm khách hàng..."
                    className="h-9 text-sm w-full"
                    value={customerSearch}
                    onValueChange={setCustomerSearch}
                  />
                  <CommandList>
                    <CommandEmpty>
                      {customerQuery.isError ? "Chưa tải được khách hàng" : loadingCustomers ? "Đang tải..." : "Không tìm thấy khách hàng"}
                    </CommandEmpty>
                    <CommandGroup>
                      {selectedCustomer && (
                        <CommandItem
                          onSelect={() => {
                            setSelectedCustomer(null);
                            setCustomerComboOpen(false);
                          }}
                          className="py-2 text-sm text-destructive cursor-pointer hover:bg-destructive/10"
                        >
                          <Trash2 className="mr-2 h-3.5 w-3.5" />
                          Xóa bộ lọc khách hàng
                        </CommandItem>
                      )}
                      {customers.map((customer) => (
                        <CommandItem
                          key={customer.id}
                          value={customer.id.toString()}
                          onSelect={() => {
                            setSelectedCustomer({ id: customer.id!, name: customer.name! });
                            setCustomerComboOpen(false);
                          }}
                          className="py-2 text-sm cursor-pointer hover:bg-accent"
                        >
                          <Check
                            className={`mr-2 h-4 w-4 shrink-0 ${selectedCustomer?.id === customer.id ? "opacity-100" : "opacity-0"
                              }`}
                          />
                          <div className="flex flex-col">
                            <span className="font-medium">{customer.name}</span>
                            <span className="text-xs text-muted-foreground">Mã: {customer.code}</span>
                          </div>
                        </CommandItem>
                      ))}
                      {customerQuery.isError ? (
                        <CommandItem value="retry" onSelect={() => void customerQuery.refetch()}>Lỗi tải khách hàng. Tải lại</CommandItem>
                      ) : customerQuery.hasNextPage && (
                        <CommandItem value="more" disabled={customerQuery.isFetchingNextPage}
                          onSelect={() => void customerQuery.fetchNextPage()}>Xem thêm khách hàng</CommandItem>
                      )}
                    </CommandGroup>
                  </CommandList>
                </Command>
              </PopoverContent>
            </Popover>

            {/* Design Type */}
            <div className="w-[140px]">
              <Select
                value={String(selectedTypeId ?? 0)}
                onValueChange={(v) => {
                  setSelectedTypeId(Number(v) || null);
                  setMaterialFilter(null);
                }}
              >
                <SelectTrigger className="h-9 text-sm">
                  <SelectValue placeholder="Loại" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="0">Tất cả loại</SelectItem>
                  {designTypes.map((t) => (
                    <SelectItem key={t.id} value={String(t.id)}>{t.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Material */}
            <div className="w-[155px]">
              <Select
                value={materialFilter ?? "0"}
                onValueChange={(v) => { setMaterialFilter(v && v !== "0" ? v : null); }}
              >
                <SelectTrigger className="h-9 text-sm">
                  <SelectValue placeholder="Chất liệu" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="0">Tất cả chất liệu</SelectItem>
                  {materialOptions.map((m) => (
                    <SelectItem key={m.id} value={String(m.id)}>{m.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Dimensions */}
            <Input
              placeholder="Kích thước"
              value={dimensionsFilter}
              onChange={(e) => { setDimensionsFilter(e.target.value); }}
              className="h-9 text-sm w-[110px]"
            />

            {/* Binh Bai Filter */}
            <div className="w-[150px]">
              <Select
                value={binhBaiFilter}
                onValueChange={(v) => {
                  setBinhBaiFilter(v);
                }}
              >
                <SelectTrigger className="h-9 text-sm">
                  <SelectValue placeholder="Bình bài" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tất cả bình bài</SelectItem>
                  <SelectItem value="in-binh-bai">Đang bình bài</SelectItem>
                  <SelectItem value="not-in-binh-bai">Chưa bình bài</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Clear Filters */}
            <Button
              variant="secondary"
              size="sm"
              className="h-9"
              onClick={() => {
                setSelectedCustomer(null);
                setSearchQuery("");
                setSelectedTypeId(null);
                setMaterialFilter(null);
                setDimensionsFilter("");
                setBinhBaiFilter("all");
              }}
            >
              Làm sạch bộ lọc
            </Button>
          </div>
        </CardContent>
      </Card>

      {(failed.length > 0 || viewport.failed || bulkError) && (
        <div role="alert" className="mb-2 rounded border border-red-300 p-2 text-sm text-red-800">
          Chưa tải đủ kho thiết kế hoặc danh mục. Vui lòng tải lại trước khi lên đơn.
          <button className="ml-2 underline" onClick={refreshPool}>Tải lại</button>
        </div>
      )}
      {staleSelection && (
        <div role="alert" className="p-2 text-sm text-red-700">
          Thiết kế đã chọn không còn khả dụng hoặc thay đổi khách hàng. Vui lòng kiểm tra và chọn lại.
          <button className="ml-2 underline" disabled={bulkBusy} onClick={() => setSelectedIds([])}>Bỏ chọn hết</button>
        </div>
      )}
      {reviewing && <div className="pb-2 text-sm font-semibold">Đang xem tất cả thiết kế đã chọn, kể cả ngoài bộ lọc.</div>}
      {(pool.isFetching || bulkBusy) && <p role="status" className="pb-2 text-sm">
        {bulkBusy ? "Đang lấy toàn bộ mã thiết kế khớp bộ lọc…" : "Đang tải thiết kế…"}
      </p>}
      <Card className="flex-1 flex flex-col min-h-0 overflow-hidden border-border/40">
        <CardContent className="p-0 flex-1 flex flex-col min-h-0 overflow-hidden">
          <div ref={scrollRef} data-testid="ready-scroll" className="overflow-auto flex-1 relative">
            <table className="w-full caption-bottom text-sm min-w-[1350px]">
              <TableHeader className="sticky top-0 bg-background z-10 border-b">
                <TableRow>
                  <TableHead className="w-[45px] text-center">
                    <Checkbox
                      aria-label="Chọn tất cả thiết kế cùng khách hàng trong danh sách"
                      title={bulkCustomer ? `Chọn tất cả thiết kế phù hợp của ${bulkCustomer.name}` : "Chọn khách hàng hoặc một thiết kế trước"}
                      disabled={blocked || !!otherCustomer || !bulkCustomer || !rowCount || pool.isFetching || membership.isFetching || scoped.isFetching}
                      checked={allChecked ? true : someChecked ? "indeterminate" : false}
                      onCheckedChange={checked => void toggleAll(checked === true)}
                    />
                  </TableHead>
                  <TableHead className="h-9 text-sm font-bold w-[70px] text-center">Hình ảnh</TableHead>
                  <TableHead className="h-9 text-sm font-bold w-[95px] leading-tight">Mã thiết kế</TableHead>
                  <TableHead className="h-9 text-sm font-bold min-w-[220px]">Tên thiết kế</TableHead>
                  <TableHead className="h-9 text-sm font-bold w-[80px] leading-tight">Người thiết kế</TableHead>
                  <TableHead className="h-9 text-sm font-bold min-w-[180px]">Khách hàng</TableHead>
                  <TableHead className="h-9 text-sm font-bold text-right w-[70px] leading-tight">SL chốt in</TableHead>
                  <TableHead className="h-9 text-sm font-bold text-center w-[110px]">Trạng thái</TableHead>
                  <TableHead className="h-9 text-sm font-bold w-[80px] leading-tight">Kích thước</TableHead>
                  <TableHead className="h-9 text-sm font-bold w-[80px] leading-tight">Chất liệu</TableHead>
                  <TableHead className="h-9 text-sm font-bold min-w-[220px]">Ghi chú</TableHead>
                  <TableHead className="h-9 text-sm font-bold text-right pr-4 w-[95px] leading-tight">Ngày cập nhật</TableHead>
                  <TableHead className="h-9 text-sm font-bold text-center px-1 w-[80px]">Thao tác</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loadingDesigns ? (
                  <TableSkeleton cols={13} rows={8} rowHeight="h-12" />
                ) : !reviewing && !pool.data ? (
                  <TableRow><TableCell colSpan={13}>Chưa tải được kho thiết kế.</TableCell></TableRow>
                ) : rowCount > 0 ? (
                  <>
                  {top > 0 && <tr aria-hidden><td colSpan={13} style={{ height: top, padding: 0 }} /></tr>}
                  {virtualRows.map(({ index }) => {
                    const design = viewport.row(index);
                    if (!design) return (
                      <tr key={`loading-${index}`} style={{ height: 64 }}>
                        <td colSpan={13} className="text-center text-muted-foreground">
                          {viewport.failed ? "Tải không thành công" : "Đang tải…"}
                        </td>
                      </tr>
                    );
                    const isSelected = selected.has(design.id);
                    const isDisabled = isRowSelectionDisabled(design);
                    const isPendingUpdate = !!(design as any).isPendingOrderUpdate || !!(design as any).is_pending_order_update;
                    const isReprint = Boolean((design as any).isReprint);
                    const isCustomerVip = Boolean((design as any).customerIsVip);
                    return (
                      <TableRow
                        key={index + "-" + design.id}
                        data-index={index}
                        ref={virtualizer.measureElement}
                        className={cn(
                          "h-12 transition-all duration-150 relative",
                          isPendingUpdate && "bg-amber-50/70 hover:bg-amber-100/70 dark:bg-amber-950/30 dark:hover:bg-amber-900/30 text-amber-900 dark:text-amber-200 border-l-4 border-l-amber-500",
                          !isPendingUpdate && isReprint && "bg-fuchsia-50/85 hover:bg-fuchsia-100/80 dark:bg-fuchsia-950/35 dark:hover:bg-fuchsia-900/35 text-fuchsia-950 dark:text-fuchsia-100 border-l-4 border-l-fuchsia-600",
                          !isPendingUpdate && !isReprint && (design.isUrgent || isCustomerVip) && (isSelected ? "bg-red-200/90 hover:bg-red-200 dark:bg-red-900/50 dark:hover:bg-red-900/60 text-red-950 dark:text-red-100 border-l-4 border-l-red-600 shadow-sm" : "bg-red-100/80 hover:bg-red-150/90 dark:bg-red-950/50 dark:hover:bg-red-900/40 text-red-900 dark:text-red-200 border-l-4 border-l-red-600"),
                          !isPendingUpdate && !isReprint && !design.isUrgent && !isCustomerVip && isSelected && "bg-primary/5 hover:bg-primary/10",
                          !isPendingUpdate && !isReprint && !design.isUrgent && !isCustomerVip && !isSelected && "hover:bg-muted/50",
                          isDisabled && "opacity-45"
                        )}
                      >
                        <TableCell className="text-center py-2 w-[45px]">
                          <Checkbox
                            checked={isSelected}
                            aria-label={`Chọn ${design.designCode} #${design.id}`}
                            onCheckedChange={() => handleSelectRow(design.id!, design)}
                            disabled={isDisabled}
                          />
                        </TableCell>
                        <TableCell className="py-1 w-[70px]">
                          <div className="flex items-center justify-center w-full">
                            <DesignImageThumbnail
                              thumbnailUrl={design.designThumbnailUrl}
                              largeImageUrl={design.designImageUrl}
                              designName={design.designName}
                            />
                          </div>
                        </TableCell>
                        <TableCell className={cn("py-2 font-mono font-semibold text-sm w-[95px] break-words", isCustomerVip && "text-red-700 dark:text-red-400 font-bold")}>
                          {design.designCode}
                        </TableCell>
                        <TableCell className="py-2 text-sm font-semibold break-words min-w-[220px]" title={design.designName || ""}>
                          {design.designName}
                        </TableCell>
                        <TableCell
                          className="py-2 text-xs font-medium break-words w-[80px] leading-snug"
                          title={design.designerName || "—"}
                        >
                          {design.designerName || "—"}
                        </TableCell>
                        <TableCell className={cn("py-2 text-sm font-medium break-words min-w-[180px]", isCustomerVip && "text-red-700 dark:text-red-300 font-bold")}>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span>{design.customerName}</span>
                            {isCustomerVip && (
                              <Badge className="bg-red-600 hover:bg-red-600 text-white text-[10px] px-1.5 py-0 h-4 gap-0.5 font-bold shrink-0">
                                <Crown className="h-2.5 w-2.5 text-amber-300 fill-amber-300" />
                                VIP
                              </Badge>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="py-2 text-sm font-medium text-right whitespace-nowrap font-mono w-[70px]">
                          {(() => {
                            const qty = (design as any).requestedQuantity ?? design.quantity ?? 0;
                            const typeName = (design as any).designTypeName || (design as any).designType?.name || "";
                            const matName = design.materialTypeName || (design as any).materialType?.name || "";
                            const isDecal = typeName.toLowerCase().includes("decal") || matName.toLowerCase().includes("decal");
                            const isBo = isDecal && (
                              design.sidesClassification === "two_side" ||
                              (design as any).sidesClassificationOption === "two_side" ||
                              (design as any).sidesClassification === "two_side" ||
                              (design as any).unitName?.toLowerCase()?.includes("bộ")
                            );
                            return `${Number(qty).toLocaleString("vi-VN")}${isBo ? " bộ" : ""}`;
                          })()}
                        </TableCell>
                        <TableCell className="py-2 text-center w-[100px]">
                          <div className="flex flex-col items-center gap-1 justify-center">
                            <StatusBadge
                              status={design.status || ""}
                              label={
                                orderDetailItemStatusLabels[design.status || ""] ||
                                orderStatusLabels[design.status || ""] ||
                                designStatusLabels[design.status || ""] ||
                                design.status ||
                                "N/A"
                              }
                            />
                            {isReprint && (
                              <Badge className="bg-fuchsia-600 hover:bg-fuchsia-700 text-white font-bold text-[10px] px-1.5 py-0.5 whitespace-nowrap shadow-sm gap-0.5">
                                <RotateCcw className="h-2.5 w-2.5" />
                                Đơn in lại
                              </Badge>
                            )}
                            {design.isUrgent && (
                              <Badge className="bg-red-600 hover:bg-red-700 text-white font-bold text-[10px] animate-pulse px-1.5 py-0.5 whitespace-nowrap shadow-sm">
                                Giao gấp
                              </Badge>
                            )}
                            {isPendingUpdate && (
                              <Badge className="bg-amber-500 hover:bg-amber-600 text-white font-bold text-[10px] animate-pulse px-1.5 py-0.5 whitespace-nowrap">
                                Cần cập nhật đơn hàng
                              </Badge>
                            )}
                            {design.isInBinhBai && (
                              <TooltipProvider>
                                <Tooltip delayDuration={200}>
                                  <TooltipTrigger asChild>
                                    <Badge className="bg-blue-600 hover:bg-blue-700 text-white font-semibold text-[10px] px-1 py-0.5 whitespace-nowrap flex items-center gap-0.5 cursor-pointer select-none">
                                      <span>Đang BB: {design.binhBaiQuantity ?? 0}</span>
                                    </Badge>
                                  </TooltipTrigger>
                                  <TooltipContent side="top" className="bg-zinc-950 text-white border border-zinc-800 p-2.5 rounded-lg shadow-xl max-w-xs z-50">
                                    <p className="font-semibold text-xs mb-1 text-zinc-300">Mã các bài đang chứa thiết kế:</p>
                                    <ul className="list-disc list-inside text-xs font-mono text-zinc-400">
                                      {design.activeBinhBaiCodes && design.activeBinhBaiCodes.length > 0 ? (
                                        design.activeBinhBaiCodes.map((code) => <li key={code}>{code}</li>)
                                      ) : (
                                        <li>Không rõ</li>
                                      )}
                                    </ul>
                                  </TooltipContent>
                                </Tooltip>
                              </TooltipProvider>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className={cn("py-2 font-mono text-xs w-[80px] whitespace-nowrap", design.isUrgent ? "text-red-650/80 dark:text-red-400/80" : "text-muted-foreground")}>
                          {design.dimensions || "—"}
                        </TableCell>
                        <TableCell className={cn("py-2 text-xs font-medium break-words w-[80px]", design.isUrgent ? "text-red-650/80 dark:text-red-400/80" : "text-muted-foreground")} title={design.materialTypeName || ""}>
                          {design.materialTypeName}
                          {(() => {
                            const typeName = (design as any).designTypeName || (design as any).designType?.name || "";
                            const matName = design.materialTypeName || (design as any).materialType?.name || "";
                            const isDecalDesign = typeName.toLowerCase().includes("decal");
                            const isPaperMaterial = matName.toLowerCase().includes("giấy") || matName.toLowerCase().includes("giay");
                            const isDecalPaper = isDecalDesign && isPaperMaterial;
                            return (design as any).basisWeight && !isDecalPaper ? ` (${(design as any).basisWeight} gsm)` : "";
                          })()}
                        </TableCell>
                        <TableCell className={cn("py-2 text-xs break-words min-w-[220px] whitespace-pre-wrap font-mono", design.isUrgent ? "text-red-800 dark:text-red-200 font-medium" : "text-muted-foreground")} title={design.notes || ""}>
                          {design.notes || "—"}
                        </TableCell>
                        <TableCell className={cn("py-2 text-xs text-right pr-4 w-[95px]", design.isUrgent ? "text-red-650/80 dark:text-red-355/80" : "text-muted-foreground")}>
                          <TooltipProvider>
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    if (design.designId) {
                                      navigate(`/design/detail/${design.designId}`);
                                    }
                                  }}
                                  className="text-right items-end hover:text-primary hover:underline transition-colors focus:outline-none flex flex-col font-mono ml-auto"
                                >
                                  {design.updatedAt ? (
                                    (() => {
                                      const date = new Date(design.updatedAt);
                                      if (isNaN(date.getTime())) return "—";
                                      const day = String(date.getDate()).padStart(2, "0");
                                      const month = String(date.getMonth() + 1).padStart(2, "0");
                                      const year = date.getFullYear();
                                      const hours = String(date.getHours()).padStart(2, "0");
                                      const minutes = String(date.getMinutes()).padStart(2, "0");
                                      const seconds = String(date.getSeconds()).padStart(2, "0");
                                      return (
                                        <>
                                          <span>{day}/{month}/{year}</span>
                                          <span className="text-[10px] opacity-85 text-muted-foreground/80">{hours}:{minutes}:{seconds}</span>
                                        </>
                                      );
                                    })()
                                  ) : (
                                    "—"
                                  )}
                                </button>
                              </TooltipTrigger>
                              <TooltipContent className="p-3 max-w-[280px] bg-popover text-popover-foreground border shadow-md rounded-md space-y-1.5 text-xs">
                                <div className="font-semibold border-b pb-1 text-[11px] uppercase tracking-wider text-muted-foreground">
                                  Thời gian thiết kế
                                </div>
                                <div className="space-y-1.5 text-xs text-left">
                                  <div className="flex justify-between gap-6">
                                    <span className="text-muted-foreground whitespace-nowrap">Ngày tạo:</span>
                                    <span className="font-medium text-foreground">
                                      {design.createdAt
                                        ? new Date(design.createdAt).toLocaleString("vi-VN", {
                                          day: "2-digit",
                                          month: "2-digit",
                                          year: "numeric",
                                          hour: "2-digit",
                                          minute: "2-digit",
                                          second: "2-digit",
                                        })
                                        : "—"}
                                    </span>
                                  </div>
                                  <div className="flex justify-between gap-6">
                                    <span className="text-muted-foreground whitespace-nowrap">Cập nhật cuối:</span>
                                    <span className="font-medium text-foreground">
                                      {design.updatedAt
                                        ? new Date(design.updatedAt).toLocaleString("vi-VN", {
                                          day: "2-digit",
                                          month: "2-digit",
                                          year: "numeric",
                                          hour: "2-digit",
                                          minute: "2-digit",
                                          second: "2-digit",
                                        })
                                        : "—"}
                                    </span>
                                  </div>
                                </div>
                              </TooltipContent>
                            </Tooltip>
                          </TooltipProvider>
                        </TableCell>
                        <TableCell className="py-2 text-center px-1 w-[80px]" onClick={(e) => e.stopPropagation()}>
                          <div className="grid grid-cols-2 gap-0.5 place-items-center w-fit mx-auto">
                            <Button
                              variant="ghost"
                              size="icon"
                              disabled={updatingReprintId === design.id}
                              className={cn(
                                "h-7 w-7 rounded-lg transition-all",
                                isReprint
                                  ? "text-fuchsia-700 bg-fuchsia-100/90 hover:bg-fuchsia-200 dark:bg-fuchsia-950/60 dark:text-fuchsia-300"
                                  : "text-muted-foreground hover:bg-fuchsia-50 hover:text-fuchsia-700 dark:hover:bg-fuchsia-950/30 dark:hover:text-fuchsia-300"
                              )}
                              onClick={() => handleToggleReprint(design)}
                              title={isReprint ? "Tắt nhãn Đơn in lại" : "Đánh dấu Đơn in lại"}
                            >
                              {updatingReprintId === design.id ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <RotateCcw className={cn("h-3.5 w-3.5", isReprint ? "text-fuchsia-700" : "")} />
                              )}
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              disabled={updatingUrgentId === design.id}
                              className={cn(
                                "h-7 w-7 rounded-lg transition-all",
                                design.isUrgent
                                  ? "text-red-600 bg-red-100/90 hover:bg-red-200 dark:bg-red-950/60 dark:text-red-400"
                                  : "text-muted-foreground hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/30 dark:hover:text-red-400"
                              )}
                              onClick={() => handleToggleUrgent(design)}
                              title={design.isUrgent ? "Hủy giao gấp" : "Đánh dấu giao gấp"}
                            >
                              {updatingUrgentId === design.id ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Flame className={cn("h-3.5 w-3.5", design.isUrgent ? "fill-red-600 text-red-600 animate-pulse" : "")} />
                              )}
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 text-amber-600 hover:bg-amber-50 hover:text-amber-700 dark:text-amber-400 dark:hover:bg-amber-950/30 rounded-lg"
                              onClick={() => setSelectedDesignForNotes({
                                id: design.designId || design.id,
                                code: design.designCode || (design as any).code,
                                designName: design.designName,
                                notes: design.notes,
                              })}
                              title="Sửa / thêm ghi chú thiết kế"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                            {isPendingUpdate && (
                              <Button
                                variant="outline"
                                size="sm"
                                disabled={resettingId === design.id}
                                className="col-span-2 h-6 px-1.5 text-[10px] font-bold border-amber-400 bg-amber-50 text-amber-800 hover:bg-amber-100 shadow-sm shrink-0 my-0.5"
                                onClick={() => handleResetQuantity(design.id!)}
                                title="Đồng bộ số lượng khả dụng và hoàn tất cập nhật đơn hàng"
                              >
                                {resettingId === design.id ? (
                                  <Loader2 className="h-3 w-3 animate-spin mr-1" />
                                ) : (
                                  <RefreshCw className="h-3 w-3 mr-1 text-amber-600" />
                                )}
                                Cập nhật SL
                              </Button>
                            )}
                            {canCancelFromPool && (
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 text-amber-650 hover:bg-amber-50 hover:text-amber-700 dark:text-amber-550 dark:hover:bg-amber-950/30 rounded-lg"
                                onClick={() => setDesignToCancelFromPool(design)}
                                title="Hủy thiết kế và xóa khỏi kho"
                              >
                                <XCircle className="h-3.5 w-3.5" />
                              </Button>
                            )}
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 text-destructive hover:bg-destructive/10 hover:text-destructive rounded-lg"
                              onClick={() => setDesignToDelete(design)}
                              title="Xóa thiết kế khỏi kho"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                  {bottom > 0 && <tr aria-hidden><td colSpan={13} style={{ height: bottom, padding: 0 }} /></tr>}
                  </>
                ) : (
                  <TableRow>
                    <TableCell colSpan={13} className="text-center py-12">
                      <div className="flex flex-col items-center justify-center text-muted-foreground">
                        <Package className="h-10 w-10 mb-2 opacity-50" />
                        <p className="text-sm">Không có thiết kế nào sẵn sàng trong kho</p>
                      </div>
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </table>
          </div>

          <div className="flex flex-wrap items-center gap-3 border-t px-4 py-2 text-sm">
            <span>{totalCount.toLocaleString("vi-VN")} thiết kế khớp bộ lọc</span>
            {viewport.loading && <span role="status" className="text-muted-foreground">Đang tải thêm…</span>}
            {selectedIds.length > 0 && (
              <>
                <span className="font-medium text-primary">
                  Đã chọn {selectedIds.length} · {selectionOwner?.name}
                  {hiddenCount > 0 && ` (${hiddenCount} ngoài bộ lọc)`}
                </span>
                <Button variant="outline" size="sm" onClick={() => setReviewing(v => !v)}>
                  {reviewing ? "Quay lại danh sách" : "Xem đã chọn"}
                </Button>
                <Button variant="ghost" size="sm" disabled={bulkBusy} onClick={() => setSelectedIds([])}>Bỏ chọn hết</Button>
              </>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Order Creation Dialog */}
      <Dialog open={orderDialogOpen} onOpenChange={setOrderDialogOpen}>
        <DialogContent className="max-w-lg bg-background border border-border shadow-2xl rounded-2xl p-6">
          <DialogHeader className="pb-3 border-b border-border/40">
            <DialogTitle className="text-lg font-bold text-foreground">
              Lên đơn hàng từ kho thiết kế
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground mt-1">
              Bạn đang tạo đơn hàng cho khách hàng: <span className="font-bold text-foreground">{selectionOwner?.name}</span>
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4 text-sm max-h-[60vh] overflow-y-auto pr-1">
            {/* Selected designs summary */}
            <div className="space-y-2">
              <Label className="font-semibold text-foreground">Các thiết kế đã chọn ({selectedIds.length})</Label>
              {orderDialogOpen && selectionOwner && (
                <SelectedSummary ids={selectedIds} customerId={selectionOwner.id} onReady={setSummaryReady} />
              )}
            </div>

            {/* Delivery address */}
            <div className="space-y-2">
              <div className="flex justify-between items-center">
                <Label className="font-semibold text-foreground flex items-center gap-1">
                  Địa chỉ giao hàng
                </Label>
                <div className="flex items-center gap-2.5">
                  {addresses.length > 0 && customerDetail?.address && !addresses.some(a => a.address === customerDetail.address) && (
                    <Button
                      type="button"
                      variant="link"
                      size="sm"
                      className="h-auto p-0 text-xs text-indigo-600 dark:text-indigo-400 hover:text-indigo-500 font-semibold"
                      disabled={createAddressMutation.isPending}
                      onClick={handleCreateAddressFromProfile}
                    >
                      {createAddressMutation.isPending ? (
                        <Loader2 className="h-3 w-3 animate-spin mr-1" />
                      ) : (
                        <Plus className="h-3 w-3 mr-1" />
                      )}
                      Thêm từ hồ sơ
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="link"
                    size="sm"
                    className="h-auto p-0 text-xs text-indigo-600 dark:text-indigo-400 hover:text-indigo-500 font-semibold flex items-center gap-1"
                    onClick={() => setIsAddingNewAddress(!isAddingNewAddress)}
                  >
                    <Plus className="h-3 w-3" />
                    {isAddingNewAddress ? "Hủy" : "Tạo mới"}
                  </Button>
                </div>
              </div>
              {!isAddingNewAddress ? (
                <>
                  {addressQuery.isError ? (
                    <button type="button" className="text-red-700 underline" onClick={() => void addressQuery.refetch()}>
                      Chưa tải đủ địa chỉ. Tải lại
                    </button>
                  ) : loadingAddresses ? (
                    <div className="flex items-center text-xs text-muted-foreground gap-1.5">
                      <Loader2 className="h-3 w-3 animate-spin" /> Đang tải sổ địa chỉ...
                    </div>
                  ) : addresses.length === 0 ? (
                    <div className="space-y-2">
                      <div className="text-xs text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/20 border border-amber-200/50 p-2.5 rounded-lg">
                        Khách hàng chưa đăng ký địa chỉ giao hàng nào. Vui lòng tạo nhanh địa chỉ ở nút trên.
                      </div>
                      {customerDetail?.address ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="w-full text-xs gap-1.5 py-2.5 h-auto border-indigo-200 dark:border-indigo-900 bg-indigo-50/30 dark:bg-indigo-950/10 hover:bg-indigo-50/50 hover:text-indigo-600 dark:hover:text-indigo-400 text-indigo-600 dark:text-indigo-400 font-semibold transition-all shadow-sm"
                          disabled={createAddressMutation.isPending}
                          onClick={handleCreateAddressFromProfile}
                        >
                          {createAddressMutation.isPending ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Plus className="h-3.5 w-3.5" />
                          )}
                          Sử dụng địa chỉ hồ sơ: <span className="underline truncate max-w-[200px]" title={customerDetail.address}>{customerDetail.address}</span>
                        </Button>
                      ) : (
                        <div className="text-xs text-muted-foreground italic pl-1">
                          (Hồ sơ khách hàng cũng chưa đăng ký địa chỉ liên hệ)
                        </div>
                      )}
                    </div>
                  ) : (
                    <Select value={selectedAddressId} onValueChange={setSelectedAddressId}>
                      <SelectTrigger className="h-auto min-h-11 py-1.5 bg-background border-border/80 [&>span]:line-clamp-none [&>span]:w-full [&>span]:flex [&>span]:flex-col [&>span]:items-start [&>span]:justify-center">
                        <SelectValue placeholder="Chọn địa chỉ giao hàng..." />
                      </SelectTrigger>
                      <SelectContent>
                        {addresses.map((addr) => (
                          <SelectItem key={addr.id} value={addr.id!.toString()} className="text-sm">
                            <div className="flex flex-col text-left min-w-0">
                              <span className="font-medium">
                                {addr.label} {addr.isDefault && <Badge className="ml-1 py-0 scale-90">Mặc định</Badge>}
                              </span>
                              {addr.address && (
                                <span className="text-xs text-muted-foreground truncate max-w-[280px] sm:max-w-[360px] md:max-w-[420px]">{addr.address}</span>
                              )}
                            </div>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </>
              ) : (
                <div className="p-3 bg-muted/40 border rounded-lg space-y-3 mt-2 animate-in slide-in-from-top-1 duration-150">
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <Label className="text-[11px] font-semibold">Tên gợi nhớ *</Label>
                      <Input
                        placeholder="VD: Văn phòng, Kho..."
                        value={newAddressLabel}
                        onChange={(e) => setNewAddressLabel(e.target.value)}
                        className="h-9 text-xs bg-background border-border/80"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11px] font-semibold">Số điện thoại</Label>
                      <Input
                        placeholder="Số điện thoại nhận"
                        value={newAddressPhone}
                        onChange={(e) => setNewAddressPhone(e.target.value)}
                        className="h-9 text-xs bg-background border-border/80"
                      />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[11px] font-semibold">Người nhận</Label>
                    <Input
                      placeholder="Tên người nhận hàng"
                      value={newAddressRecipient}
                      onChange={(e) => setNewAddressRecipient(e.target.value)}
                      className="h-9 text-xs bg-background border-border/80"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[11px] font-semibold">Địa chỉ chi tiết *</Label>
                    <Input
                      placeholder="Nhập địa chỉ giao hàng..."
                      value={newAddressString}
                      onChange={(e) => setNewAddressString(e.target.value)}
                      className="h-9 text-xs bg-background border-border/80"
                    />
                  </div>
                  <div className="flex justify-end gap-1.5 pt-1 border-t border-border/40">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 text-xs px-2.5"
                      onClick={() => {
                        setIsAddingNewAddress(false);
                        resetNewAddressForm();
                      }}
                    >
                      Hủy
                    </Button>
                    <Button
                      type="button"
                      variant="default"
                      size="sm"
                      className="h-7 text-xs px-3 font-semibold"
                      disabled={createAddressMutation.isPending || !newAddressLabel.trim() || !newAddressString.trim()}
                      onClick={handleSaveQuickAddress}
                    >
                      {createAddressMutation.isPending ? (
                        <Loader2 className="h-3 w-3 animate-spin mr-1" />
                      ) : (
                        <Check className="h-3 w-3 mr-1" />
                      )}
                      Lưu địa chỉ
                    </Button>
                  </div>
                </div>
              )}
            </div>

            {/* Delivery Date */}
            <div className="space-y-2">
              <Label className="font-semibold text-foreground flex items-center gap-1.5">
                <Calendar className="h-4 w-4 text-muted-foreground" />
                Ngày giao hàng
              </Label>
              <Input
                type="date"
                value={deliveryDate}
                onChange={(e) => setDeliveryDate(e.target.value)}
                className="h-11 bg-background"
              />
            </div>

            {/* Note */}
            <div className="space-y-2">
              <Label className="font-semibold text-foreground flex items-center gap-1.5">
                <FileText className="h-4 w-4 text-muted-foreground" />
                Ghi chú đơn hàng
              </Label>
              <Textarea
                placeholder="Ghi chú yêu cầu giao nhận, tiến độ..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="min-h-[80px] bg-background resize-none border-border/80"
              />
            </div>
          </div>

          {(staleSelection || failed.length > 0) && (
            <p role="alert" className="text-sm text-red-700">Dữ liệu kho đã thay đổi hoặc tải chưa đủ. Đóng hộp thoại và kiểm tra lại trước khi tạo đơn.</p>
          )}
          <DialogFooter className="pt-3 border-t border-border/40 gap-2 shrink-0">
            <Button
              variant="outline"
              onClick={() => setOrderDialogOpen(false)}
              disabled={isCreatingOrder}
            >
              Hủy bỏ
            </Button>
            <Button
              onClick={handleCreateOrder}
              disabled={!canSubmit}
              className="bg-primary hover:bg-primary/90 text-primary-foreground font-semibold"
            >
              {isCreatingOrder ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Đang tạo đơn...
                </>
              ) : (
                "Xác nhận tạo đơn"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog open={!!designToDelete} onOpenChange={(open) => !open && setDesignToDelete(null)}>
        <DialogContent className="max-w-md bg-background border border-border shadow-2xl rounded-2xl p-6">
          <DialogHeader className="pb-3 border-b border-border/40">
            <DialogTitle className="text-lg font-bold text-foreground flex items-center gap-2">
              <Trash2 className="h-5 w-5 text-destructive" />
              Xác nhận xóa thiết kế
            </DialogTitle>
            <DialogDescription className="text-sm text-muted-foreground mt-1">
              Bạn có chắc chắn muốn xóa thiết kế <span className="font-bold text-foreground">{designToDelete?.designCode}</span> ({designToDelete?.designName}) khỏi kho thiết kế sẵn sàng không?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="pt-3 border-t border-border/40 gap-2 shrink-0">
            <Button
              variant="outline"
              onClick={() => setDesignToDelete(null)}
            >
              Hủy bỏ
            </Button>
            <Button
              variant="destructive"
              onClick={async () => {
                if (designToDelete?.id) {
                  await deleteReadyDesign(designToDelete.id);
                  setDesignToDelete(null);
                }
              }}
            >
              Xác nhận xóa
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Cancel from Pool Confirmation Dialog */}
      <Dialog open={!!designToCancelFromPool} onOpenChange={(open) => !open && setDesignToCancelFromPool(null)}>
        <DialogContent className="max-w-md bg-background border border-border shadow-2xl rounded-2xl p-6">
          <DialogHeader className="pb-3 border-b border-border/40">
            <DialogTitle className="text-lg font-bold text-foreground flex items-center gap-2">
              <XCircle className="h-5 w-5 text-amber-600" />
              Xác nhận hủy và xóa thiết kế khỏi kho
            </DialogTitle>
            <DialogDescription className="text-sm text-muted-foreground mt-1">
              Bạn có chắc chắn muốn xóa thiết kế <span className="font-bold text-foreground">{designToCancelFromPool?.designCode}</span> khỏi kho và chuyển trạng thái thiết kế <span className="font-bold text-foreground">{designToCancelFromPool?.designName}</span> thành <span className="font-bold text-destructive">"Hủy"</span> không?
              <p className="mt-2 text-xs font-semibold text-amber-600">Hành động này không thể hoàn tác sau khi xác nhận.</p>
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="pt-3 border-t border-border/40 gap-2 shrink-0">
            <Button
              variant="outline"
              onClick={() => setDesignToCancelFromPool(null)}
            >
              Hủy bỏ
            </Button>
            <Button
              className="bg-amber-600 hover:bg-amber-700 text-white font-semibold"
              onClick={async () => {
                if (designToCancelFromPool?.designId) {
                  await cancelDesignFromPool(designToCancelFromPool.designId);
                  setDesignToCancelFromPool(null);
                }
              }}
            >
              Xác nhận
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {selectedDesignForNotes && (
        <EditDesignNotesDialog
          open={!!selectedDesignForNotes}
          onOpenChange={(open) => {
            if (!open) setSelectedDesignForNotes(null);
          }}
          designId={selectedDesignForNotes.id}
          designCode={selectedDesignForNotes.code}
          designName={selectedDesignForNotes.designName}
          currentNotes={selectedDesignForNotes.notes}
        />
      )}
    </div>
  );
}

function SelectedSummary({ ids, customerId, onReady }: {
  ids: number[]; customerId: number; onReady: (ready: boolean) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const list = useVirtualizer({
    count: ids.length,
    getScrollElement: () => ref.current,
    getItemKey: index => ids[index],
    estimateSize: () => 64,
    overscan: 4,
  });
  const range = list.getVirtualItems();
  const viewport = usePoolWindow({}, range, undefined, { ids, customerId });
  const ready = range.length > 0 && !viewport.loading && !viewport.failed;
  useLayoutEffect(() => {
    onReady(ready);
    return () => onReady(false);
  }, [ready, onReady]);
  if (viewport.failed) return <button type="button" className="text-red-700" onClick={viewport.retry}>
    Không tải được thiết kế đã chọn. Tải lại
  </button>;
  return (
    <div ref={ref} className="bg-muted/40 border rounded-lg px-2.5 max-h-[200px] overflow-y-auto">
      <div className="relative" style={{ height: list.getTotalSize() }}>
        {range.map(({ index, start }) => {
          const item = viewport.row(index);
          if (!item) return <div key={ids[index]} style={{ position: "absolute", top: start }}>Đang tải…</div>;
          return (
            <div key={item.id} ref={list.measureElement} data-index={index}
              className="flex flex-col absolute top-0 left-0 w-full text-xs border-b py-2 gap-1.5"
              style={{ transform: `translateY(${start}px)` }}>
              {/* Top row: Code and Quantity */}
              <div className="flex justify-between items-center">
                <span className="font-mono font-bold text-muted-foreground">{item.designCode}</span>
                <span className="font-semibold text-indigo-600 dark:text-indigo-400">
                  SL đặt: {((item as any).availableQuantityForOrdering ?? item.quantity ?? 0).toLocaleString("vi-VN")}
                </span>
              </div>
              {/* Bottom row: Name and Urgent Checkbox */}
              <div className="flex justify-between items-start gap-3">
                <div className="flex flex-col min-w-0 flex-1">
                  <span className="font-medium break-words text-foreground/80" title={item.designName || ""}>
                    {item.designName}
                  </span>
                  {item.notes && (
                    <span className="text-[10px] text-amber-600 dark:text-amber-400 font-semibold break-words mt-0.5" title={item.notes}>
                      Ghi chú: {item.notes}
                    </span>
                  )}
                </div>

                {item.isUrgent && (
                  <div className="inline-flex items-center gap-1.5 shrink-0 bg-red-50 dark:bg-red-950/20 border border-red-200 dark:border-red-900/40 px-2 py-1 rounded-md">
                    <span className="relative flex h-2 w-2">
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-500 opacity-75" />
                      <span className="relative inline-flex h-2 w-2 rounded-full bg-red-600" />
                    </span>

                    <span className="text-xs font-medium text-red-700 dark:text-red-300">
                      Giao gấp
                    </span>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
