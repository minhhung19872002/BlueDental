import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { readableBlobError } from "@/lib/apiError";
import { api } from "@/lib/axios";
import { ALWAYS_FRESH } from "@/lib/queryFreshness";
import type { LedgerMethod } from "./paymentLedgerApi";

/** Matches BlueDental.Billing.PatientPaymentStatus (P2610). */
export const RECEIPT_STATUS = { Pending: 1, Completed: 2, Issued: 3, Cancelled: 4 } as const;
export type ReceiptStatus = (typeof RECEIPT_STATUS)[keyof typeof RECEIPT_STATUS];

/** Matches BlueDental.Billing.PaymentCancelReason — the cancel page's four reasons. */
export const RECEIPT_CANCEL_REASON = { WrongPayer: 1, WrongAmountOrService: 2, Duplicate: 3, Other: 4 } as const;
export type ReceiptCancelReason = (typeof RECEIPT_CANCEL_REASON)[keyof typeof RECEIPT_CANCEL_REASON];

/**
 * Matches BlueDental.Billing.ReceiptSignMode — the accountant's choice on
 * export (P2910_02): Ký tay trực tiếp, Token điện tử, Ký điện tử.
 */
export const RECEIPT_SIGN_MODE = { Unsigned: 1, Digital: 2, Electronic: 3 } as const;
export type ReceiptSignMode = (typeof RECEIPT_SIGN_MODE)[keyof typeof RECEIPT_SIGN_MODE];

/**
 * Matches PaymentReceiptContentLineDto: one service the receipt pays, with its
 * share — under the cashier's "Tên trên phiếu" — and what it let off (P2910).
 */
export interface ReceiptContentLineDto {
  name: string;
  amount: number;
  /** Giảm giá thu ngân on the line; 0 on a sheet frozen before P2910. */
  cashierDiscount: number;
  /** The line's part of the receipt's voucher. */
  voucherShare: number;
  /** "Trong đó VAT": the VAT inside `amount`. */
  taxAmount: number;
}

/** Matches PaymentReceiptDiscountDto: a TN giảm with the cashier's reason, for the accountant only. */
export interface ReceiptCashierDiscountDto {
  name: string;
  amount: number;
  reason: string | null;
}

/**
 * Matches PaymentReceiptContentDto — what the PHIẾU THU says, frozen when the
 * receipt was written, so a renamed service or patient never rewrites it.
 */
export interface ReceiptContentDto {
  patientCode: string;
  payerName: string;
  planCode: string;
  /** `YYYY-MM-DD`, the Ngày thanh toán picked on the dialog. */
  paidOn: string;
  method: LedgerMethod;
  amount: number;
  amountInWords: string;
  slipTotal: number;
  paidBefore: number;
  /** Ưu đãi đã dùng: TN giảm and vouchers of the slip's earlier paid receipts (P2910). */
  reliefBefore: number;
  /** What this receipt lets off without money: its TN giảm and voucher. */
  relief: number;
  voucherCode: string | null;
  /** What the slip still owes once this receipt is paid. */
  remaining: number;
  remainingInWords: string;
  creatorName: string;
  lines: ReceiptContentLineDto[];
}

/** Matches PaymentReceiptDto — `GET patient-payments/{id}/receipt`. */
export interface PaymentReceiptDto {
  id: string;
  code: string;
  patientId: string;
  clinicBranchId: string;
  treatmentPlanId: string | null;
  status: ReceiptStatus;
  creationTime: string;
  issuedAt: string | null;
  issuedByName: string | null;
  confirmedByName: string | null;
  cancelledAt: string | null;
  cancelledByName: string | null;
  cancelReason: string | null;
  cancelReasonCode: ReceiptCancelReason | null;
  /** How it was exported; null until then. */
  signMode: ReceiptSignMode | null;
  /** "In phiếu thu" → Xác nhận in: the customer signs the printout by hand (P2910_02). */
  paperSignedAt: string | null;
  paperSignedByName: string | null;
  /** Ký điện tử: whose saved signature went on the PDF, and when it was saved. */
  accountantSignerName: string | null;
  accountantSignatureSavedAt: string | null;
  /** Whether an exported file is kept — receipts issued before P2610 phase 5 have none. */
  hasFile: boolean;
  content: ReceiptContentDto;
  /** Step 6 (P2910): each TN giảm with its reason — never on the customer's sheet or iPad. */
  cashierDiscounts: ReceiptCashierDiscountDto[];
}

export const paymentReceiptKeys = {
  all: ["payment-receipts"] as const,
  detail: (id: string) => [...paymentReceiptKeys.all, id] as const,
};

/**
 * One receipt for its own page. Another branch's receipt, or one that is not
 * a Thanh toán receipt, is refused (403 / 404) — that answer stands, so no retry.
 */
export function usePaymentReceipt(id: string) {
  return useQuery({
    queryKey: paymentReceiptKeys.detail(id),
    queryFn: () =>
      api.get<PaymentReceiptDto>(`/v1/app/patient-payments/${id}/receipt`).then((response) => response.data),
    enabled: Boolean(id),
    retry: false,
    ...ALWAYS_FRESH,
  });
}

/**
 * "In phiếu thu": the PHIẾU THU PDF the plan's Thanh toán tab prints, filled
 * on the server from the docx template. Nothing is stored.
 */
export function useReceiptPdf() {
  return useMutation({
    mutationFn: async (paymentId: string) => {
      try {
        const response = await api.post<Blob>(
          "/v1/app/e-invoices/receipt-pdf",
          { patientPaymentId: paymentId, buyerName: null, arisingDate: null, lines: [] },
          { responseType: "blob" },
        );
        return response.data;
      } catch (error) {
        throw await readableBlobError(error);
      }
    },
  });
}

/**
 * "Xuất phiếu thu" (P2610 phase 5): the server writes the signed PHIẾU THU
 * to PDF/A once and keeps it sealed; the receipt becomes Đã thanh toán at
 * once, credited to whoever exports it (R-1367), and the iPad session closes.
 * Refused until the customer has signed. The money now counts — the slip's
 * Còn lại, the ledger, the reports and the e-invoice all read it — so every
 * query re-reads, as on cancel. The iPad state is refreshed by
 * useReceiptExport, which owns both.
 */
export function useExportReceipt(paymentId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (signMode: ReceiptSignMode) =>
      api
        .post<PaymentReceiptDto>(`/v1/app/patient-payments/${paymentId}/export`, { signMode })
        .then((response) => response.data),
    onSuccess: () => queryClient.invalidateQueries(),
  });
}

/** Matches CancelPatientPaymentDto, as the cancel page sends it. */
export interface CancelReceiptInput {
  reasonCode: ReceiptCancelReason;
  reason: string;
}

/**
 * "Gửi yêu cầu hủy" (P2610 phase 6): an exported or paid receipt becomes
 * Đã hủy and stays kept; the debt comes back, so a paid one raises Còn lại.
 * The slip, the ledger and the reports all read that money, hence every
 * query is refreshed, not only this receipt.
 */
export function useCancelReceipt(paymentId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CancelReceiptInput) =>
      api.post(`/v1/app/patient-payments/${paymentId}/cancel`, input).then(() => undefined),
    onSuccess: () => queryClient.invalidateQueries(),
  });
}

/**
 * The exported file itself, exactly as written at export: the server
 * refuses one whose SHA-256 no longer matches rather than hand it out.
 */
export function useStoredReceiptPdf() {
  return useMutation({
    mutationFn: async (paymentId: string) => {
      try {
        const response = await api.get<Blob>(`/v1/app/patient-payments/${paymentId}/receipt-file`, {
          responseType: "blob",
        });
        return response.data;
      } catch (error) {
        throw await readableBlobError(error);
      }
    },
  });
}
