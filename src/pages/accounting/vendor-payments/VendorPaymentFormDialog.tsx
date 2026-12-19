import { useEffect, useMemo } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { format } from "date-fns";
import { Loader2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useVendors } from "@/hooks/use-vendor";
import { useBankAccounts } from "@/hooks/use-bank";
import { usePaymentMethods } from "@/hooks/use-expense";
import {
  useCreateVendorPayment,
  useUpdateVendorPayment,
} from "@/hooks/use-vendor-payment";
import {
  CreateVendorPaymentRequestSchema,
  type CreateVendorPaymentRequest,
  type VendorPaymentResponse,
} from "@/Schema/vendor-payment.schema";

interface VendorPaymentFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  payment?: VendorPaymentResponse | null;
  defaultVendorId?: number;
}

const isBankTransferMethod = (method?: {
  code?: string | null;
  name?: string | null;
  description?: string | null;
}) =>
  method?.code === "CK" ||
  method?.name?.toLowerCase().includes("chuyển khoản") ||
  method?.description?.toLowerCase().includes("chuyển khoản") ||
  false;

export function VendorPaymentFormDialog({
  open,
  onOpenChange,
  payment,
  defaultVendorId,
}: VendorPaymentFormDialogProps) {
  const isEdit = !!payment;

  const { data: vendorData, isLoading: loadingVendors } = useVendors({
    pageNumber: 1,
    pageSize: 1000,
  });
  const vendors = vendorData?.items || [];

  const { data: paymentMethodsData, isLoading: loadingPaymentMethods } =
    usePaymentMethods({
      isActive: true,
      pageNumber: 1,
      pageSize: 100,
    });
  const paymentMethods = useMemo(
    () => paymentMethodsData?.items ?? [],
    [paymentMethodsData?.items]
  );

  const { data: bankAccountsData } = useBankAccounts({
    isActive: true,
    pageNumber: 1,
    pageSize: 100,
  });
  const bankAccounts = bankAccountsData?.items || [];

  const createPaymentMutation = useCreateVendorPayment();
  const updatePaymentMutation = useUpdateVendorPayment();

  const isSubmitting =
    createPaymentMutation.isPending || updatePaymentMutation.isPending;

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    reset,
    formState: { errors },
  } = useForm<CreateVendorPaymentRequest>({
    resolver: zodResolver(CreateVendorPaymentRequestSchema),
    defaultValues: {
      vendorId: defaultVendorId || undefined,
      paymentMethodId: undefined,
      amount: undefined,
      voucherDate: format(new Date(), "yyyy-MM-dd"),
      payeeName: "",
      reason: "",
      notes: "",
      bankAccountId: null,
    },
  });

  const selectedMethodId = watch("paymentMethodId");
  const selectedMethod = paymentMethods.find((m) => m.id === selectedMethodId);
  const showBankAccount = isBankTransferMethod(selectedMethod);

  useEffect(() => {
    if (!open) return;

    if (payment) {
      reset({
        vendorId: payment.vendorId,
        paymentMethodId: payment.paymentMethodId,
        amount: payment.amount,
        voucherDate: payment.voucherDate
          ? payment.voucherDate.substring(0, 10)
          : format(new Date(), "yyyy-MM-dd"),
        payeeName: payment.payeeName || "",
        reason: payment.reason || "",
        notes: payment.notes || "",
        bankAccountId: payment.bankAccountId ?? null,
      });
    } else {
      reset({
        vendorId: defaultVendorId || undefined,
        paymentMethodId: undefined,
        amount: undefined,
        voucherDate: format(new Date(), "yyyy-MM-dd"),
        payeeName: "",
        reason: "",
        notes: "",
        bankAccountId: null,
      });
    }
  }, [open, payment, defaultVendorId, reset]);

  useEffect(() => {
    if (!open || payment || selectedMethodId || paymentMethods.length === 0) {
      return;
    }
    const cashMethod = paymentMethods.find(
      (m) => m.code === "TM" || m.name?.toLowerCase().includes("tiền mặt")
    );
    const defaultMethodId = cashMethod?.id ?? paymentMethods[0]?.id;
    if (defaultMethodId) {
      setValue("paymentMethodId", defaultMethodId);
    }
  }, [open, payment, selectedMethodId, paymentMethods, setValue]);

  const onSubmit = async (data: CreateVendorPaymentRequest) => {
    try {
      const dateStr = data.voucherDate || format(new Date(), "yyyy-MM-dd");
      const formattedDate = `${dateStr}T12:00:00`;
      const bankAccountId = showBankAccount ? data.bankAccountId ?? null : null;

      if (isEdit && payment) {
        await updatePaymentMutation.mutateAsync({
          id: payment.id,
          data: {
            paymentMethodId: data.paymentMethodId,
            amount: data.amount,
            voucherDate: formattedDate,
            postingDate: formattedDate,
            payeeName: data.payeeName?.trim() || undefined,
            reason: data.reason?.trim() || undefined,
            notes: data.notes?.trim() || undefined,
            bankAccountId,
          },
        });
      } else {
        await createPaymentMutation.mutateAsync({
          vendorId: data.vendorId,
          paymentMethodId: data.paymentMethodId,
          amount: data.amount,
          voucherDate: formattedDate,
          postingDate: formattedDate,
          payeeName: data.payeeName?.trim() || undefined,
          reason: data.reason?.trim() || undefined,
          notes: data.notes?.trim() || undefined,
          bankAccountId,
        });
      }
      onOpenChange(false);
    } catch {
      // Handled in hook toasts
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg rounded-xl">
        <DialogHeader>
          <DialogTitle>
            {isEdit
              ? `Sửa phiếu chi nháp (${payment?.code})`
              : "Tạo phiếu chi NCC mới"}
          </DialogTitle>
          <DialogDescription>
            {isEdit
              ? "Cập nhật thông tin phiếu chi ở trạng thái Nháp"
              : "Khởi tạo phiếu chi NCC ở trạng thái Nháp (chưa trừ công nợ)"}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 py-2">
          {/* Nhà cung cấp */}
          <div className="space-y-1.5">
            <Label htmlFor="vendorId">
              Nhà cung cấp <span className="text-red-500">*</span>
            </Label>
            <Select
              disabled={loadingVendors || isEdit}
              value={watch("vendorId") ? String(watch("vendorId")) : ""}
              onValueChange={(val) =>
                setValue("vendorId", Number(val), { shouldValidate: true })
              }
            >
              <SelectTrigger id="vendorId">
                <SelectValue placeholder="Chọn nhà cung cấp" />
              </SelectTrigger>
              <SelectContent>
                {vendors.map((v) => (
                  <SelectItem key={v.id} value={String(v.id)}>
                    {v.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {errors.vendorId && (
              <p className="text-xs text-red-500">{errors.vendorId.message}</p>
            )}
          </div>

          {/* Số tiền & Ngày chi */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="amount">
                Số tiền chi (VND) <span className="text-red-500">*</span>
              </Label>
              <Input
                id="amount"
                type="number"
                placeholder="0"
                {...register("amount", { valueAsNumber: true })}
              />
              {errors.amount && (
                <p className="text-xs text-red-500">{errors.amount.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="voucherDate">
                Ngày chứng từ <span className="text-red-500">*</span>
              </Label>
              <Input
                id="voucherDate"
                type="date"
                {...register("voucherDate")}
              />
              {errors.voucherDate && (
                <p className="text-xs text-red-500">
                  {errors.voucherDate.message}
                </p>
              )}
            </div>
          </div>

          {/* Hình thức thanh toán & Tài khoản ngân hàng */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="paymentMethodId">
                Hình thức thanh toán <span className="text-red-500">*</span>
              </Label>
              <Select
                disabled={loadingPaymentMethods}
                value={selectedMethodId ? String(selectedMethodId) : ""}
                onValueChange={(val) => {
                  const nextId = Number(val);
                  setValue("paymentMethodId", nextId, { shouldValidate: true });
                  const nextMethod = paymentMethods.find((m) => m.id === nextId);
                  if (!isBankTransferMethod(nextMethod)) {
                    setValue("bankAccountId", null);
                  }
                }}
              >
                <SelectTrigger id="paymentMethodId">
                  <SelectValue
                    placeholder={
                      loadingPaymentMethods
                        ? "Đang tải..."
                        : "Chọn hình thức"
                    }
                  />
                </SelectTrigger>
                <SelectContent>
                  {paymentMethods.map((m) => (
                    <SelectItem key={m.id} value={String(m.id)}>
                      {m.name || m.code}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {errors.paymentMethodId && (
                <p className="text-xs text-red-500">
                  {errors.paymentMethodId.message}
                </p>
              )}
            </div>

            {showBankAccount && (
              <div className="space-y-1.5">
                <Label htmlFor="bankAccountId">Tài khoản ngân hàng</Label>
                <Select
                  value={
                    watch("bankAccountId")
                      ? String(watch("bankAccountId"))
                      : ""
                  }
                  onValueChange={(val) =>
                    setValue("bankAccountId", val ? Number(val) : null)
                  }
                >
                  <SelectTrigger id="bankAccountId">
                    <SelectValue placeholder="Chọn tài khoản" />
                  </SelectTrigger>
                  <SelectContent>
                    {bankAccounts.map((acc) => (
                      <SelectItem key={acc.id} value={String(acc.id)}>
                        {acc.bankName} - {acc.accountNumber}
                        {acc.accountHolder ? ` (${acc.accountHolder})` : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>

          {/* Lý do chi */}
          <div className="space-y-1.5">
            <Label htmlFor="reason">Lý do chi</Label>
            <Input
              id="reason"
              placeholder="Ví dụ: Thanh toán công nợ mua vật tư..."
              {...register("reason")}
            />
          </div>

          {/* Ghi chú */}
          <div className="space-y-1.5">
            <Label htmlFor="notes">Ghi chú</Label>
            <Textarea
              id="notes"
              placeholder="Nhập ghi chú thêm cho phiếu chi..."
              rows={3}
              {...register("notes")}
            />
          </div>

          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isSubmitting}
            >
              Hủy
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {isEdit ? "Cập nhật phiếu nháp" : "Lưu phiếu nháp"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
