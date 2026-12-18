import { useState } from "react";
import { Button } from "antd";
import { PlusOutlined } from "@ant-design/icons";
import { PaymentLedgerView } from "@/features/billing/components/PaymentLedgerView";
import { receiptRowDialogs } from "@/features/treatment-management/components/plan-detail/receiptRowDialogs";
import { usePatientAccount } from "@/features/treatment-management/api/treatmentPlanApi";
import { type Period } from "@/components/PeriodPicker";
import { useAbility } from "@/hooks/useAbility";
import { useCurrentBranchId } from "@/lib/clinicBranch";
import { t } from "@/lib/i18n";
import { CreatePaymentDialog } from "./CreatePaymentDialog";

/** Every receipt of the patient, not today's: a patient has few. */
const ALL_TIME: Period = { mode: null, anchor: new Date() };

/**
 * Tab "Phiếu thanh toán" (BA 2026-12-17, F-101): Tài chính → Thanh toán cut to
 * this patient — tiles, search, Phương thức TT, Ngày / Tuần / Tháng, Excel —
 * plus "Tạo phiếu thanh toán", which leaves the slips to pick.
 */
export function PatientPaymentSlipsTab({ patientId }: { patientId: string }) {
  const branchId = useCurrentBranchId();
  const paymentAbility = useAbility("payment");
  const [creating, setCreating] = useState(false);
  const { data: account } = usePatientAccount(patientId, branchId, paymentAbility.canRead);

  const createButton = paymentAbility.canCreate && (
    <Button type="primary" icon={<PlusOutlined />} onClick={() => setCreating(true)}>
      {t("Patient:Payment:CreateTitle")}
    </Button>
  );

  return (
    <section className="pd-pane pd-payment-slips">
      <PaymentLedgerView
        dialogs={receiptRowDialogs(branchId)}
        patientId={patientId}
        initialPeriod={ALL_TIME}
        action={createButton}
      />
      <CreatePaymentDialog
        open={creating}
        patientId={patientId}
        branchId={branchId}
        plan={null}
        focusServiceId={null}
        heldForPatient={account?.heldForPatient ?? 0}
        onClose={() => setCreating(false)}
        onSaved={() => setCreating(false)}
      />
    </section>
  );
}
