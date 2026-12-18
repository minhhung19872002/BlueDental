import type { ReactNode } from "react";
import { InvoiceModal } from "../InvoiceModal";
import { PlanReceiptViewer } from "./PlanReceiptViewer";

/** What a receipt row in a list needs to open its sheet or invoice it. */
interface ReceiptRow {
  id: string;
  patientId: string;
  treatmentPlanId: string | null;
}

/**
 * The receipt sheet and the e-invoice dialog behind a receipt list's row
 * actions — Tài chính → Thanh toán and the patient's "Phiếu thanh toán" tab
 * (F-101) — handed to billing's list, which may not import them itself.
 */
export function receiptRowDialogs(branchId: string) {
  return {
    renderReceipt: (row: ReceiptRow, onClose: () => void): ReactNode =>
      row.treatmentPlanId && (
        <PlanReceiptViewer
          paymentId={row.id}
          patientId={row.patientId}
          treatmentPlanId={row.treatmentPlanId}
          branchId={branchId}
          onClose={onClose}
        />
      ),
    renderEInvoice: (row: ReceiptRow, onClose: () => void): ReactNode => (
      <InvoiceModal open source={{ patientPaymentId: row.id }} onClose={onClose} />
    ),
  };
}
