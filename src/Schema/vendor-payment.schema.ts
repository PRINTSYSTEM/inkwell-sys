// src/Schema/vendor-payment.schema.ts
import { z } from "zod";
import { createPagedResponseSchema } from "./Common";

export type VendorPaymentStatus = "draft" | "approved" | "posted" | "cancelled";

export const VendorPaymentStatusEnum = z.enum([
  "draft",
  "approved",
  "posted",
  "cancelled",
]);

export const VendorPaymentResponseSchema = z
  .object({
    id: z.number(),
    code: z.string(),
    voucherDate: z.string(),
    postingDate: z.string(),
    vendorId: z.number(),
    vendorName: z.string(),
    payeeName: z.string(),
    paymentMethodId: z.number(),
    paymentMethodName: z.string(),
    amount: z.number(),
    reason: z.string().nullable().optional(),
    notes: z.string().nullable().optional(),
    status: VendorPaymentStatusEnum,
    bankAccountId: z.number().nullable().optional(),
    bankAccountName: z.string().nullable().optional(),
    financeAccountId: z.number().nullable().optional(),
    financeAccountName: z.string().nullable().optional(),
    createdById: z.number().optional(),
    createdByName: z.string().nullable().optional(),
    approvedById: z.number().nullable().optional(),
    approvedByName: z.string().nullable().optional(),
    approvedAt: z.string().nullable().optional(),
    postedById: z.number().nullable().optional(),
    postedByName: z.string().nullable().optional(),
    postedAt: z.string().nullable().optional(),
    cancelReason: z.string().nullable().optional(),
    createdAt: z.string().optional(),
    updatedAt: z.string().nullable().optional(),
  })
  .passthrough();

export type VendorPaymentResponse = z.infer<typeof VendorPaymentResponseSchema>;

export const VendorPaymentResponsePaginateSchema = createPagedResponseSchema(
  VendorPaymentResponseSchema
);
export type VendorPaymentResponsePaginate = z.infer<
  typeof VendorPaymentResponsePaginateSchema
>;

export const VendorPaymentListParamsSchema = z
  .object({
    pageNumber: z.number().optional(),
    pageSize: z.number().optional(),
    vendorId: z.number().optional(),
    status: z.string().optional(),
    fromDate: z.string().optional(),
    toDate: z.string().optional(),
    search: z.string().optional(),
    sortBy: z.string().optional(),
    sortDirection: z.string().optional(),
  })
  .passthrough();

export type VendorPaymentListParams = z.infer<typeof VendorPaymentListParamsSchema>;

// POST /api/vendor-payments
export const CreateVendorPaymentRequestSchema = z.object({
  vendorId: z.number({ required_error: "Vui lòng chọn nhà cung cấp" }),
  paymentMethodId: z.number({ required_error: "Vui lòng chọn hình thức thanh toán" }),
  amount: z
    .number({ required_error: "Vui lòng nhập số tiền", invalid_type_error: "Vui lòng nhập số tiền" })
    .min(1, "Số tiền phải lớn hơn 0"),
  voucherDate: z.string().optional(),
  postingDate: z.string().optional(),
  payeeName: z.string().optional(),
  reason: z.string().optional(),
  notes: z.string().optional(),
  bankAccountId: z.number().nullable().optional(),
  financeAccountId: z.number().nullable().optional(),
});

export type CreateVendorPaymentRequest = z.infer<
  typeof CreateVendorPaymentRequestSchema
>;

// PUT /api/vendor-payments/{id}
export const UpdateVendorPaymentRequestSchema = z.object({
  voucherDate: z.string().optional(),
  postingDate: z.string().optional(),
  payeeName: z.string().optional(),
  paymentMethodId: z.number().optional(),
  amount: z.number().min(1, "Số tiền phải lớn hơn 0").optional(),
  reason: z.string().optional(),
  notes: z.string().optional(),
  bankAccountId: z.number().nullable().optional(),
  financeAccountId: z.number().nullable().optional(),
});

export type UpdateVendorPaymentRequest = z.infer<
  typeof UpdateVendorPaymentRequestSchema
>;

// POST /api/vendor-payments/{id}/cancel
export const CancelVendorPaymentRequestSchema = z.object({
  cancelReason: z
    .string({ required_error: "Vui lòng nhập lý do hủy" })
    .min(1, "Lý do hủy không được để trống"),
});

export type CancelVendorPaymentRequest = z.infer<
  typeof CancelVendorPaymentRequestSchema
>;

// POST /api/vendors/{vendorId}/create-payment
export const QuickVendorPaymentRequestSchema = z.object({
  paymentMethodId: z.number({ required_error: "Vui lòng chọn hình thức thanh toán" }),
  amount: z.number().min(1, "Số tiền phải lớn hơn 0").nullable().optional(),
  voucherDate: z.string().optional(),
  postingDate: z.string().optional(),
  reason: z.string().optional(),
  notes: z.string().optional(),
  bankAccountId: z.number().nullable().optional(),
  financeAccountId: z.number().nullable().optional(),
});

export type QuickVendorPaymentRequest = z.infer<
  typeof QuickVendorPaymentRequestSchema
>;
