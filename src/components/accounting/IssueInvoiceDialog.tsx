// src/components/accounting/IssueInvoiceDialog.tsx
import { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2, FileCheck, Building2 } from "lucide-react";
import { invoiceTimeInput, invoiceTimestamp } from "./invoice-values";
import { useCustomers } from "@/hooks/use-customer";
import { invoiceErrorMessage, useIssueInvoice } from "@/hooks/use-invoice";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ScrollArea } from "@/components/ui/scroll-area";

interface IssueInvoiceDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  invoiceId: number;
  currentInvoiceNumber?: string | null;
}

export function IssueInvoiceDialog({
  open,
  onOpenChange,
  invoiceId,
  currentInvoiceNumber,
}: IssueInvoiceDialogProps) {
  const [invoiceNumber, setInvoiceNumber] = useState<string>("");
  const [issuedAt, setIssuedAt] = useState<string>(
    invoiceTimeInput()
  );
  const [parentCompanyId, setParentCompanyId] = useState<string>("none");

  const issueInvoiceMutation = useIssueInvoice(() => handleOpenChange(false));
  const { data: customersData } = useCustomers({ pageSize: 100 });
  const customers = (customersData?.items || []).filter(c => c.companyName);

  // Reset form when dialog opens/closes
  useEffect(() => {
    if (open) {
      setInvoiceNumber(currentInvoiceNumber || "");
      setIssuedAt(invoiceTimeInput());
      setParentCompanyId("none");
    }
  }, [open, currentInvoiceNumber]);

  const handleSubmit = async () => {
    if (!invoiceNumber.trim()) {
      return;
    }

    try {
      await issueInvoiceMutation.mutateAsync({
        id: invoiceId,
        data: {
          invoiceNumber: invoiceNumber.trim(),
          issuedAt: issuedAt ? invoiceTimestamp(issuedAt) : undefined,
          parentCompanyId: parentCompanyId === "none" ? undefined : Number(parentCompanyId),
        },
      });
      onOpenChange(false);
    } catch (error) {
      // Error is handled by the hook
    }
  };

  const handleOpenChange = (newOpen: boolean) => {
    if (!newOpen) issueInvoiceMutation.reset();
    if (!newOpen && !issueInvoiceMutation.isPending) {
      setInvoiceNumber("");
      setIssuedAt(invoiceTimeInput());
      setParentCompanyId("none");
    }
    onOpenChange(newOpen);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileCheck className="w-5 h-5" />
            Phát hành hóa đơn
          </DialogTitle>
          <DialogDescription>
            Nhập số hóa đơn và ngày phát hành để phát hành hóa đơn này
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          <div className="space-y-2">
            <Label htmlFor="invoiceNumber">
              Số hóa đơn <span className="text-destructive">*</span>
            </Label>
            <Input
              id="invoiceNumber"
              value={invoiceNumber}
              onChange={(e) => setInvoiceNumber(e.target.value)}
              placeholder="VD: HD/2024/001"
              maxLength={50}
              required
            />
            <p className="text-xs text-muted-foreground">
              Tối đa 50 ký tự
            </p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="issuedAt">Ngày phát hành</Label>
            <Input
              id="issuedAt"
              type="datetime-local"
              value={issuedAt}
              onChange={(e) => setIssuedAt(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              Để trống sẽ sử dụng thời gian hiện tại
            </p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="parentCompany">Công ty mẹ (Nếu có)</Label>
            <Select
              value={parentCompanyId}
              onValueChange={setParentCompanyId}
            >
              <SelectTrigger id="parentCompany" className="w-full">
                <SelectValue placeholder="Chọn công ty mẹ" />
              </SelectTrigger>
              <SelectContent>
                <ScrollArea className="h-[200px]">
                  <SelectItem value="none">Không có</SelectItem>
                  {customers.map((customer) => (
                    <SelectItem
                      key={customer.id}
                      value={customer.id?.toString() || ""}
                    >
                      <div className="flex items-center gap-2">
                        <Building2 className="w-3.5 h-3.5 text-muted-foreground" />
                        <span>{customer.companyName || customer.name}</span>
                      </div>
                    </SelectItem>
                  ))}
                </ScrollArea>
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              Sử dụng khi hóa đơn cần được hạch toán cho công ty mẹ
            </p>
          </div>
        </div>

        {issueInvoiceMutation.error && (
          <div role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900">
            {invoiceErrorMessage(issueInvoiceMutation.error, "phát hành hóa đơn", true)}
          </div>
        )}
        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => handleOpenChange(false)}
            disabled={issueInvoiceMutation.isPending}
          >
            Hủy
          </Button>
          <Button
            onClick={handleSubmit}
            disabled={
              issueInvoiceMutation.isPending || !invoiceNumber.trim()
            }
          >
            {issueInvoiceMutation.isPending ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                Đang phát hành...
              </>
            ) : (
              "Phát hành"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

