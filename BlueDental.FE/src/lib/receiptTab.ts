import { toast } from "sonner";
import { branchCodeOf, withBranch } from "@/lib/clinicBranch";
import { t } from "@/lib/i18n";

/** Long enough to print or save from the tab; the URL is not needed after that. */
const RECEIPT_URL_LIFETIME_MS = 10 * 60 * 1000;

/**
 * The receipt's tab, opened while the click is still the user's — a tab
 * opened after the PDF arrives would be stopped as a popup. It waits on a
 * "preparing" line until the PDF is pointed at it.
 */
export function openReceiptTab(): Window | null {
  const tab = window.open("", "_blank");
  if (tab) {
    tab.document.title = t("Treatment:PaymentReceipt:Title");
    tab.document.body.textContent = t("Treatment:PaymentReceipt:Preparing");
  }
  return tab;
}

/**
 * Points the waiting tab at the PDF, or opens one now. A browser that blocks
 * that tab gets a button to open it, since a click on it may open a tab.
 */
export function showReceipt(tab: Window | null, pdf: Blob): void {
  const url = URL.createObjectURL(pdf);
  if (tab) tab.location.href = url;
  else if (!window.open(url, "_blank")) {
    toast.error(t("Treatment:PaymentReceipt:PopupBlocked"), {
      action: { label: t("Treatment:PaymentReceipt:Open"), onClick: () => window.open(url, "_blank") },
    });
  }
  window.setTimeout(() => URL.revokeObjectURL(url), RECEIPT_URL_LIFETIME_MS);
}

/**
 * Tài chính → Phiếu thu for one receipt (P2610) — where "Tạo phiếu thanh
 * toán" lands and the slip's Thanh toán tab points. Spelled here because the
 * features that link to it may not import billing.
 */
export function receiptPagePath(paymentId: string, branchId: string | null | undefined): string {
  return withBranch(`/billing/receipts/${paymentId}`, branchId);
}

/**
 * On the slip's Thanh toán tab, opens "Tạo phiếu thanh toán" on arrival —
 * "Tạo phiếu mới" on an exported receipt's page (P2610 mock).
 */
export const NEW_PAYMENT_PARAM = "newPayment";

/** Hủy phiếu thu: the cancel page of an exported or paid receipt (P2610 phase 6). */
export function receiptCancelPath(paymentId: string, branchId: string | null | undefined): string {
  return withBranch(`/billing/receipts/${paymentId}/cancel`, branchId);
}

/**
 * A slip's Thanh toán tab, where its receipts are listed and written.
 * Spelled here because billing and patient-management may not import
 * treatment-management's `planDetailPath`. `newPayment` lands with "Tạo phiếu
 * thanh toán" already open.
 */
export function planPaymentPath(
  patientId: string,
  planId: string,
  branchId: string,
  newPayment = false,
): string {
  const params = new URLSearchParams({ planTab: "payment-v2" });
  if (newPayment) params.set(NEW_PAYMENT_PARAM, "1");
  const branchCode = branchCodeOf(branchId);
  if (branchCode) params.set("branch", branchCode);
  return `/patient/${patientId}/treatment-plan/${planId}?${params.toString()}`;
}
