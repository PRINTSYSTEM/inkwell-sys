import { useState, useEffect } from "react";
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
import {
  Building2,
  Phone,
  Mail,
  MapPin,
  FileText,
  AlertCircle,
  Loader2,
} from "lucide-react";
import { useCreateVendor } from "@/hooks/use-vendor";
import { useSupplierTypes } from "@/hooks/use-supplier-type";
import type { CreateVendorRequest, VendorResponse } from "@/Schema/vendor.schema";
import { toast } from "sonner";

interface CreateVendorDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: (createdVendor?: VendorResponse) => void;
}

const initialFormState: CreateVendorRequest & { supplierTypeId?: number } = {
  name: "",
  vendorType: "",
  supplierTypeId: undefined,
  phone: "",
  email: "",
  address: "",
  note: "",
};

export function CreateVendorDialog({
  open,
  onOpenChange,
  onSuccess,
}: CreateVendorDialogProps) {
  const { mutate: createVendor, isPending } = useCreateVendor();
  const { data: supplierTypesResp, isLoading: isLoadingTypes } = useSupplierTypes({
    page: 1,
    size: 1000,
  });

  const [formData, setFormData] = useState(initialFormState);
  const [errors, setErrors] = useState<
    Partial<Record<keyof CreateVendorRequest | "supplierTypeId", string>>
  >({});

  const supplierTypes = supplierTypesResp?.items || [];

  // Reset form when dialog opens/closes
  useEffect(() => {
    if (!open) {
      setFormData(initialFormState);
      setErrors({});
    }
  }, [open]);

  const validateField = (field: keyof CreateVendorRequest | "supplierTypeId", value: any) => {
    const newErrors = { ...errors };

    switch (field) {
      case "name":
        if (!value || !value.trim()) {
          newErrors.name = "Tên nhà cung cấp là bắt buộc";
        } else if (value.length > 255) {
          newErrors.name = "Tên nhà cung cấp không được vượt quá 255 ký tự";
        } else {
          delete newErrors.name;
        }
        break;
      case "supplierTypeId":
        if (!value) {
          newErrors.supplierTypeId = "Loại nhà cung cấp là bắt buộc";
        } else {
          delete newErrors.supplierTypeId;
        }
        break;
      case "phone":
        if (value && value.length > 20) {
          newErrors.phone = "Số điện thoại không được vượt quá 20 ký tự";
        } else {
          delete newErrors.phone;
        }
        break;
      case "email":
        if (value && value.length > 255) {
          newErrors.email = "Email không được vượt quá 255 ký tự";
        } else if (value && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
          newErrors.email = "Email không hợp lệ";
        } else {
          delete newErrors.email;
        }
        break;
      default:
        break;
    }

    setErrors(newErrors);
  };

  const handleInputChange = (
    field: keyof CreateVendorRequest | "supplierTypeId",
    value: any
  ) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    if (errors[field as keyof typeof errors]) {
      setErrors((prev) => {
        const newErrors = { ...prev };
        delete newErrors[field as keyof typeof errors];
        return newErrors;
      });
    }
  };

  const handleBlur = (field: keyof CreateVendorRequest | "supplierTypeId") => {
    validateField(field, formData[field as keyof typeof formData]);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    validateField("name", formData.name || "");
    validateField("supplierTypeId", formData.supplierTypeId);

    if (formData.phone) {
      validateField("phone", formData.phone);
    }
    if (formData.email) {
      validateField("email", formData.email);
    }

    const hasErrors = Object.keys(errors).length > 0;
    if (hasErrors || !formData.name?.trim() || !formData.supplierTypeId) {
      toast.error("Vui lòng điền đầy đủ thông tin bắt buộc", {
        description: "Kiểm tra lại các trường được đánh dấu *",
      });
      return;
    }

    const selectedType = supplierTypes.find((t) => t.id === formData.supplierTypeId);

    const payload: CreateVendorRequest = {
      name: formData.name.trim(),
      vendorType: selectedType?.code || "",
      supplierTypeId: formData.supplierTypeId,
      phone: formData.phone?.trim() || undefined,
      email: formData.email?.trim() || undefined,
      address: formData.address?.trim() || undefined,
      note: formData.note?.trim() || undefined,
    };

    createVendor(payload, {
      onSuccess: (res) => {
        onSuccess?.(res);
        onOpenChange(false);
      },
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
              <Building2 className="h-5 w-5 text-primary" />
            </div>
            <div>
              <DialogTitle className="text-xl">Thêm nhà cung cấp mới</DialogTitle>
              <DialogDescription className="text-sm mt-0.5">
                Nhập thông tin chi tiết để tạo hồ sơ nhà cung cấp
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 py-2">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="vendor-name">
                Tên nhà cung cấp <span className="text-red-500">*</span>
              </Label>
              <Input
                id="vendor-name"
                value={formData.name}
                onChange={(e) => handleInputChange("name", e.target.value)}
                onBlur={() => handleBlur("name")}
                placeholder="Nhập tên nhà cung cấp"
                className={errors.name ? "border-red-500" : ""}
                autoFocus
              />
              {errors.name && (
                <p className="text-sm text-red-500 flex items-center gap-1">
                  <AlertCircle className="h-4 w-4" />
                  {errors.name}
                </p>
              )}
            </div>

            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="vendor-supplierTypeId">
                Loại nhà cung cấp <span className="text-red-500">*</span>
              </Label>
              <Select
                value={formData.supplierTypeId?.toString() || undefined}
                onValueChange={(value) => {
                  const idNum = Number(value);
                  handleInputChange("supplierTypeId", idNum);
                  validateField("supplierTypeId", idNum);
                }}
                disabled={isLoadingTypes}
              >
                <SelectTrigger
                  id="vendor-supplierTypeId"
                  className={errors.supplierTypeId ? "border-red-500" : ""}
                >
                  <SelectValue
                    placeholder={
                      isLoadingTypes ? "Đang tải loại NCC..." : "Chọn loại nhà cung cấp"
                    }
                  />
                </SelectTrigger>
                <SelectContent>
                  {supplierTypes.map((type) => (
                    <SelectItem key={type.id} value={type.id.toString()}>
                      {type.description || type.name || type.code}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {errors.supplierTypeId && (
                <p className="text-sm text-red-500 flex items-center gap-1">
                  <AlertCircle className="h-4 w-4" />
                  {errors.supplierTypeId}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="vendor-phone">
                <Phone className="h-4 w-4 inline mr-1.5" />
                Số điện thoại
              </Label>
              <Input
                id="vendor-phone"
                type="tel"
                value={formData.phone || ""}
                onChange={(e) => handleInputChange("phone", e.target.value)}
                onBlur={() => handleBlur("phone")}
                placeholder="Nhập số điện thoại"
                className={errors.phone ? "border-red-500" : ""}
              />
              {errors.phone && (
                <p className="text-sm text-red-500 flex items-center gap-1">
                  <AlertCircle className="h-4 w-4" />
                  {errors.phone}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="vendor-email">
                <Mail className="h-4 w-4 inline mr-1.5" />
                Email
              </Label>
              <Input
                id="vendor-email"
                type="email"
                value={formData.email || ""}
                onChange={(e) => handleInputChange("email", e.target.value)}
                onBlur={() => handleBlur("email")}
                placeholder="Nhập email"
                className={errors.email ? "border-red-500" : ""}
              />
              {errors.email && (
                <p className="text-sm text-red-500 flex items-center gap-1">
                  <AlertCircle className="h-4 w-4" />
                  {errors.email}
                </p>
              )}
            </div>

            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="vendor-address">
                <MapPin className="h-4 w-4 inline mr-1.5" />
                Địa chỉ
              </Label>
              <Input
                id="vendor-address"
                value={formData.address || ""}
                onChange={(e) => handleInputChange("address", e.target.value)}
                placeholder="Nhập địa chỉ"
              />
            </div>

            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="vendor-note">
                <FileText className="h-4 w-4 inline mr-1.5" />
                Ghi chú
              </Label>
              <Textarea
                id="vendor-note"
                value={formData.note || ""}
                onChange={(e) => handleInputChange("note", e.target.value)}
                placeholder="Nhập ghi chú về nhà cung cấp..."
                rows={2}
                className="resize-none"
              />
            </div>
          </div>

          <DialogFooter className="pt-4 border-t gap-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isPending}
            >
              Hủy
            </Button>
            <Button type="submit" disabled={isPending} className="min-w-[140px]">
              {isPending ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Đang tạo...
                </>
              ) : (
                "Tạo nhà cung cấp"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
