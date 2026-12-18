import { useCurrentBranchId } from "@/lib/clinicBranch";
import { BillingPage } from "@/features/billing/pages/BillingPage";
import { receiptRowDialogs } from "@/features/treatment-management/components/plan-detail/receiptRowDialogs";

/**
 * /billing — Tài chính → Thanh toán, with the plan's own receipt sheet and
 * e-invoice dialog behind its row actions. Composed here so neither feature
 * imports the other.
 */
export function BillingRoute() {
  const branchId = useCurrentBranchId();
  return <BillingPage dialogs={receiptRowDialogs(branchId)} />;
}
