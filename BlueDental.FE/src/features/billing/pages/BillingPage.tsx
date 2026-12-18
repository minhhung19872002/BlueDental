import { PageHeader } from "@/components/PageHeader";
import { t } from "@/lib/i18n";
import { PaymentLedgerView, type LedgerRowDialogs } from "../components/PaymentLedgerView";

export type { LedgerRowDialogs } from "../components/PaymentLedgerView";

/**
 * Tài chính → Thanh toán (BA, 2026-10-06): every "Tạo Phiếu Thanh Toán"
 * receipt of the branch, newest first. A row can be viewed, printed and
 * e-invoiced here; it is edited or deleted on its slip, which the row links to.
 *
 * Only Thanh toán receipts are listed; Tạm ứng and Hoàn tiền stay on the slip.
 * The list is read one Ngày / Tuần / Tháng window at a time, opening on today.
 */
export function BillingPage({ dialogs }: { dialogs: LedgerRowDialogs }) {
  return (
    <div className="page-container">
      <PageHeader title={t("Billing:Ledger:Title")} />
      <PaymentLedgerView dialogs={dialogs} initialPeriod={{ mode: "day", anchor: new Date() }} />
    </div>
  );
}
