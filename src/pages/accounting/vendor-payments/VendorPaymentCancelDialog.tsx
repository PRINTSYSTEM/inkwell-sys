import { useState } from "react";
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
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useCancelVendorPayment } from "@/hooks/use-vendor-payment";
import type { VendorPaymentResponse } from "@/Schema/vendor-payment.schema";

interface VendorPaymentCancelDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  payment: VendorPaymentResponse | null;
}

export function VendorPaymentCancelDialog({
  open,
  onOpenChange,
  payment,
}: VendorPaymentCancelDialogProps) {
  const [cancelReason, setCancelReason] = useState("");
  const cancelPaymentMutation = useCancelVendorPayment();

  const handleCancel = async () => {
    if (!payment || !cancelReason.trim()) return;

    try {
      await cancelPaymentMutation.mutateAsync({
        id: payment.id,
        data: { cancelReason: cancelReason.trim() },
      });
      setCancelReason("");
      onOpenChange(false);
    } catch {
      // Handled in toast
    }
  };

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setCancelReason("");
    }
    onOpenChange(nextOpen);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-md rounded-xl">
        <DialogHeader>
          <DialogTitle className="text-red-600">
            Hủy phiếu chi ({payment?.code})
          </DialogTitle>
          <DialogDescription>
            Vui lòng nhập lý do hủy phiếu chi này. Thao tác không thể hoàn tác.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 py-2">
          <div className="space-y-1.5">
            <Label htmlFor="cancelReason">
              Lý do hủy <span className="text-red-500">*</span>
            </Label>
            <Textarea
              id="cancelReason"
              placeholder="Ví dụ: Lập trùng phiếu / NCC đổi hình thức thanh toán..."
              rows={3}
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
            />
          </div>
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => handleOpenChange(false)}
            disabled={cancelPaymentMutation.isPending}
          >
            Đóng
          </Button>
          <Button
            variant="destructive"
            onClick={handleCancel}
            disabled={!cancelReason.trim() || cancelPaymentMutation.isPending}
          >
            {cancelPaymentMutation.isPending && (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            )}
            Xác nhận Hủy phiếu
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
