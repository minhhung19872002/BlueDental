import { Spin } from "antd";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { EmptyState } from "@/components/EmptyState";
import { usePatientDto } from "@/features/patient-management/api/patientQueries";
import { useAbility } from "@/hooks/useAbility";
import { useCurrentBranchId, withBranch } from "@/lib/clinicBranch";
import { t } from "@/lib/i18n";
import { describeApiError } from "@/lib/apiError";
import { usePlanWarrantyOverview } from "../api/planWarrantyApi";
import { useTreatingPlanSlip } from "../api/treatmentPlanApi";
import { PlanDebtTab } from "../components/plan-detail/PlanDebtTab";
import { PlanDetailStats } from "../components/plan-detail/PlanDetailStats";
import { PlanDetailTabs } from "../components/plan-detail/PlanDetailTabs";
import { PlanDetailHeader } from "../components/plan-detail/PlanDetailHeader";
import { PlanPaymentsTab } from "../components/plan-detail/PlanPaymentsTab";
import { PlanRefundsTab } from "../components/plan-detail/PlanRefundsTab";
import { PlanServicesTab } from "../components/plan-detail/PlanServicesTab";
import { PlanWarrantyTab } from "../components/plan-warranty/PlanWarrantyTab";
import { WarrantyToday } from "../components/plan-warranty/WarrantyToday";
import {
  PLAN_TAB,
  PLAN_TAB_KEYS,
  PLAN_TAB_KEYS_NO_PAYMENT,
  isPlanTab,
  type PlanTabKey,
} from "../components/plan-detail/planDetailTypes";
import "../components/plan/treatment-plan.css";
import "../components/plan-detail/plan-detail.css";

const TAB_PARAM = "planTab";
/** The slip lies outside the user's part of the Sơ đồ tổ chức (R-961). */
const OUTSIDE_TREATING_SCOPE = "BlueDental:Treatment:0052";

/**
 * /patient/:id/treatment-plan/:planId — "Chi tiết kế hoạch điều trị".
 *
 * The reference keeps the open tab in `?planTab=` (detail, payment-v2,
 * refund, debt; warranty is ours, P3110) and the branch in `?branchId=` (here `?branch=<code>`); both
 * survive a reload.
 * The tabs sit at the right end of the breadcrumb row and the money summary
 * is a white strip under it on the money tabs (owner 2026-12-04, R-1369);
 * toolbar and table sit on the page ground below, the table in its own card.
 */
export function TreatmentPlanDetailPage() {
  const { id = "", planId = "" } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const branchId = useCurrentBranchId();
  const patient = usePatientDto(id);
  // Read through the Sơ đồ tổ chức check: a slip hidden from the user's
  // "Kế hoạch điều trị" tab cannot be opened by its link either (R-961).
  const plan = useTreatingPlanSlip(planId);
  // Read here, not in the tab: its count and "k chờ" show on every tab.
  const warranty = usePlanWarrantyOverview(planId);

  // Thanh toán, Hoàn tiền and Dư nợ are payment views: without payment.read
  // only Chi tiết is offered, and a ?planTab= pointing at one falls back to it.
  // A slip seen only through the viewer's lines offers none of them either —
  // they read the whole slip's money (BA bug 40). Bảo hành is no money tab:
  // every viewer of the slip has it (P3110 REQ-B1).
  const canReadPayments = useAbility("payment").canRead;
  const tabs: readonly PlanTabKey[] =
    canReadPayments && !plan.data?.seenThroughLines ? PLAN_TAB_KEYS : PLAN_TAB_KEYS_NO_PAYMENT;
  const rawTab = searchParams.get(TAB_PARAM);
  const tab: PlanTabKey = isPlanTab(rawTab) && tabs.includes(rawTab) ? rawTab : PLAN_TAB.detail;

  const handleTabChange = (next: PlanTabKey) => {
    const params = new URLSearchParams(searchParams);
    params.set(TAB_PARAM, next);
    setSearchParams(params, { replace: true });
  };

  // Refused for the Sơ đồ tổ chức: say so. Anything else — another branch, a
  // deleted slip — still reads "not found".
  const refusal = plan.isError ? describeApiError(plan.error) : null;
  const denial = refusal?.code === OUTSIDE_TREATING_SCOPE ? refusal.message : null;

  if (patient.isLoading || plan.isLoading) {
    return (
      <div className="page-container pdt-page pdt-page--center">
        <Spin size="large" />
      </div>
    );
  }
  if (!patient.data || !plan.data || plan.data.patientId !== patient.data.id) {
    return (
      <div className="page-container pdt-page">
        <EmptyState
          title={denial ?? t("Treatment:Plan:PlanNotFound")}
          actionLabel={t("Treatment:Plan:BackToRecord")}
          onAction={() => navigate(withBranch(`/patient/${id}?tab=treatment-plan`, branchId))}
        />
      </div>
    );
  }

  const tabProps = { patient: patient.data, plan: plan.data, branchId };
  const warrantyCounts = warranty.data
    ? { count: warranty.data.tabCount, pending: warranty.data.pendingCount }
    : undefined;
  // The money summary belongs to the money tabs only (owner 2026-10-15).
  const showStats = tab !== PLAN_TAB.detail && tab !== PLAN_TAB.warranty;

  return (
    <div className="page-container pdt-page">
      <PlanDetailHeader
        patient={patient.data}
        plan={plan.data}
        branchId={branchId}
        today={tab === PLAN_TAB.warranty && warranty.data && <WarrantyToday today={warranty.data.today} />}
      >
        <PlanDetailTabs tab={tab} tabs={tabs} warranty={warrantyCounts} onTabChange={handleTabChange} />
      </PlanDetailHeader>
      {showStats && <PlanDetailStats payment={plan.data.payment} />}
      <section className="pdt-body">
        {tab === PLAN_TAB.detail && <PlanServicesTab {...tabProps} />}
        {tab === PLAN_TAB.payment && <PlanPaymentsTab {...tabProps} />}
        {tab === PLAN_TAB.refund && <PlanRefundsTab {...tabProps} />}
        {tab === PLAN_TAB.debt && <PlanDebtTab {...tabProps} />}
        {tab === PLAN_TAB.warranty && <PlanWarrantyTab {...tabProps} overview={warranty} />}
      </section>
    </div>
  );
}
