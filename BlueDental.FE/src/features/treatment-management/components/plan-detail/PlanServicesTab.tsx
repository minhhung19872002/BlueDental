import { useMemo, useState, type KeyboardEvent, type MouseEvent } from "react";
import { toast } from "sonner";
import { DataTable } from "@/components/DataTable";
import { CreatePaymentDialog } from "@/features/patient-management/components/patient-detail/CreatePaymentDialog";
import { GENDER, type GenderCode, type PatientDto } from "@/features/patient-management/types/patient";
import { useAbility } from "@/hooks/useAbility";
import { useBranchInfo } from "@/hooks/useBranchInfo";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { useTablePagination } from "@/hooks/useTablePagination";
import { extractApiError } from "@/lib/apiError";
import { notifyError } from "@/lib/notify";
import { t } from "@/lib/i18n";
import { countedTotal } from "@/utils/countedTotal";
import { LaboWorkflowDialog } from "@/features/labo/components/workflow/LaboWorkflowDialog";
import { usePatientAdvises } from "../../api/consultingQueries";
import { usePlanWarrantyOverview } from "../../api/planWarrantyApi";
import {
  PLAN_STATUS,
  useCancelServiceLine,
  useCompleteServiceLine,
  usePatientAccount,
  type TreatmentPlanSlipDto,
} from "../../api/treatmentPlanApi";
import type { PrescriptionPatientSummary } from "../../types/prescription";
import { printedGuardian } from "../../utils/printedGuardian";
import { PrescriptionDialog } from "../PrescriptionDialog";
import { CancelServiceDialog } from "./CancelServiceDialog";
import { DeleteServiceDialog } from "./DeleteServiceDialog";
import { RestoreServiceDialog } from "./RestoreServiceDialog";
import { ConvertServiceDialog } from "./convert/ConvertServiceDialog";
import { CreatePlanDialog } from "../plan/CreatePlanDialog";
import type { LineEditTarget } from "../plan/lineEditing";
import { hasStandingLaboOrder } from "./PlanLaboCell";
import { PlanServicesToolbar } from "./PlanServicesToolbar";
import { PlanSlipDialog } from "./PlanSlipDialog";
import { PlanStageSection } from "./PlanStageSection";
import { hasWarrantyChip } from "./PlanWarrantyChips";
import { ServiceCardList } from "./ServiceCardList";
import { ServiceDetailDialog } from "./ServiceDetailDialog";
import type { ServiceAction } from "./ServiceStatusMenu";
import { buildServiceColumns, type ServiceRowActions } from "./serviceColumns";
import { planDetailRows, sortRowsByLineStatus, type PlanDetailRow } from "./planDetailTypes";

const NARROW_SCREEN = "(max-width: 640px)";

/**
 * A click on a row picks it for the công đoạn below — but not one that landed
 * on a control inside it, nor one from a menu antd portals out of the row.
 */
function isRowPick(event: MouseEvent<HTMLElement> | KeyboardEvent<HTMLElement>): boolean {
  if (!(event.target instanceof Element)) return false;
  if (!event.currentTarget.contains(event.target)) return false;
  return event.target.closest("button, a, input, [role='menu']") === null;
}

const GENDER_LABELS: Record<GenderCode, string> = {
  [GENDER.Male]: "Common:Gender:Male",
  [GENDER.Female]: "Common:Gender:Female",
  [GENDER.Other]: "Common:Gender:Other",
  [GENDER.PreferNotToSay]: "Common:Gender:PreferNotToSay",
};

function prescriptionPatient(patient: PatientDto): PrescriptionPatientSummary {
  return {
    id: patient.id,
    code: patient.patientCode,
    fullName: patient.fullName,
    genderLabel: t(GENDER_LABELS[patient.gender]),
    dateOfBirth: patient.dateOfBirth,
    phoneNumber: patient.phoneNumber,
    diseaseHistoryEntryIds: patient.diseaseHistoryEntryIds,
    address: {
      street: patient.address,
      provinceCode: patient.provinceCode,
      wardCode: patient.wardCode,
      oldAddress: patient.oldAddress,
    },
    guardian: printedGuardian(patient.guardians),
  };
}

interface Props {
  patient: PatientDto;
  plan: TreatmentPlanSlipDto;
  branchId: string;
}

/**
 * Tab "Chi tiết": the toolbar, the service table (cards on phones), and under
 * it "Chi tiết phiếu" with Lịch sử điều trị, laid open on the page instead of
 * the patient record's dialog (BA 2026-10-15). Picking a row narrows that panel
 * to the line; picking it again shows every line. Line rows come from the
 * slip, open lines first (R-1369); Chẩn đoán falls back to the advise each
 * line was written from.
 * "Thêm dịch vụ phát sinh" opens "Tạo phiếu dịch vụ", which adds its line to
 * this slip (owner 2026-10-15; it replaced the inline new row), and the pencil
 * opens the same dialog on the line. On a slip seen only through the viewer's
 * lines the others' money is masked and only their own lines can be acted on
 * (BA bug 40).
 */
export function PlanServicesTab({ patient, plan, branchId }: Props) {
  const narrow = useMediaQuery(NARROW_SCREEN);
  // Adding, completing, converting and cancelling a line are all
  // one endpoint family on the server, guarded by treatmentConsultation.update.
  const consultation = useAbility("treatmentConsultation");
  const canEditLines = consultation.canUpdate;
  const paymentAbility = useAbility("payment");
  const canReadStages = useAbility("treatmentStage").canRead;
  const canReadLabo = useAbility("treatmentLabo").canRead;
  const pagination = useTablePagination(10);
  const advises = usePatientAdvises({ patientId: patient.id, clinicBranchId: branchId, maxResultCount: 200 });
  const clinic = useBranchInfo(branchId);
  const complete = useCompleteServiceLine();
  const cancel = useCancelServiceLine();

  const [pickedId, setPickedId] = useState<string | null>(null);
  const [viewing, setViewing] = useState<PlanDetailRow | null>(null);
  const [cancelling, setCancelling] = useState<PlanDetailRow | null>(null);
  const [deleting, setDeleting] = useState<PlanDetailRow | null>(null);
  const [restoring, setRestoring] = useState<PlanDetailRow | null>(null);
  const [editing, setEditing] = useState<PlanDetailRow | null>(null);
  const [converting, setConverting] = useState<PlanDetailRow | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [prescriptionOpen, setPrescriptionOpen] = useState(false);
  const [payOpen, setPayOpen] = useState(false);
  // Dư nợ for the payment dialog; the server keeps it behind payment.read.
  const account = usePatientAccount(patient.id, branchId, payOpen && paymentAbility.canRead);
  const [slipOpen, setSlipOpen] = useState(false);
  // The LABO code under "Phiếu Labo" opens this order in the shared Labo dialog.
  const [laboOrderId, setLaboOrderId] = useState<string | null>(null);

  const rows = useMemo(
    () => sortRowsByLineStatus(planDetailRows(plan, advises.data?.items ?? [])),
    [plan, advises.data],
  );
  const pageRows = rows.slice(pagination.skipCount, pagination.skipCount + pagination.pageSize);

  // A line taken off the slip can no longer be the one picked.
  const selectedId = rows.some((row) => row.service.id === pickedId) ? pickedId : null;
  const showTotal = countedTotal(t("Treatment:Service:ServiceNoun"));

  const handleStatus = async (row: PlanDetailRow, action: ServiceAction) => {
    if (action === "cancel") {
      setCancelling(row);
      return;
    }
    if (action === "convert") {
      setConverting(row);
      return;
    }
    try {
      await complete.mutateAsync({ planId: plan.id, lineId: row.service.id });
      toast.success(t("Treatment:Service:CompleteSuccess"));
    } catch (error) {
      notifyError(extractApiError(error));
    }
  };

  const handleCancelConfirm = async () => {
    if (!cancelling) return;
    try {
      await cancel.mutateAsync({ planId: plan.id, lineId: cancelling.service.id });
      toast.success(t("Treatment:Service:CancelSuccess"));
      setCancelling(null);
    } catch (error) {
      notifyError(extractApiError(error));
    }
  };

  const actions = useMemo<ServiceRowActions>(
    () => ({
      onView: setViewing,
      onStatus: canEditLines ? handleStatus : undefined,
      onEdit: canEditLines ? setEditing : undefined,
      // "Xóa" is the consulting chain's delete right, as on the server (R-953).
      onDelete: consultation.canDelete ? setDeleting : undefined,
      onLabo: canReadLabo ? setLaboOrderId : undefined,
      // "Khôi phục" takes the cancel's own right (owner 2026-11-13, R-1230).
      onRestore: canEditLines ? setRestoring : undefined,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- handlers close over stable mutations
    [plan.id, canEditLines, consultation.canDelete, canReadLabo],
  );
  const warranty = usePlanWarrantyOverview(plan.id);
  // Phiếu Labo / Bảo hành only when a line on the slip — any page — fills them (R-1318).
  const showLabo = rows.some(hasStandingLaboOrder);
  const columns = useMemo(() => {
    const warrantyRows = warranty.data?.rows ?? [];
    const byLine = new Map(warrantyRows.map((row) => [row.lineId, row]));
    return buildServiceColumns(actions, {
      warrantyOf: (lineId) => byLine.get(lineId),
      showLabo,
      showWarranty: warrantyRows.some(hasWarrantyChip),
    });
  }, [actions, warranty.data, showLabo]);

  // Held steady between renders: the form refills itself whenever this changes.
  const editTarget = useMemo<LineEditTarget | null>(
    () =>
      editing && {
        planId: plan.id,
        service: editing.service,
        advise: editing.advise,
        planAdvisorId: plan.consultantStaffId,
        planAdvisorName: plan.consultantName,
      },
    [editing, plan.id, plan.consultantStaffId, plan.consultantName],
  );

  const pickRow = (row: PlanDetailRow) =>
    setPickedId((current) => (current === row.service.id ? null : row.service.id));

  return (
    <div className="pdt-pane">
      <PlanServicesToolbar
        canAddService={
          canEditLines &&
          !plan.seenThroughLines &&
          plan.status !== PLAN_STATUS.Completed &&
          plan.status !== PLAN_STATUS.Cancelled
        }
        seenThroughLines={plan.seenThroughLines}
        onAddService={() => setAddOpen(true)}
        onPrescription={() => setPrescriptionOpen(true)}
        onInvoice={() => setPayOpen(true)}
        onPrint={() => setSlipOpen(true)}
      />

      {narrow ? (
        <ServiceCardList
          rows={pageRows}
          total={rows.length}
          pagination={pagination}
          actions={actions}
          showTotal={showTotal}
          showLabo={showLabo}
        />
      ) : (
        <div className="bd-cat-card tp-table pdt-table">
          <DataTable<PlanDetailRow>
            rowKey={(row) => row.service.id}
            columns={columns}
            dataSource={pageRows}
            pagination={pagination.buildConfig(rows.length, showTotal)}
            locale={{ emptyText: t("Treatment:Common:NoData") }}
            rowClassName={(row) => (row.service.id === selectedId ? "pdt-row--picked" : "pdt-row--pickable")}
            onRow={(row) => ({
              tabIndex: 0,
              "aria-selected": row.service.id === selectedId,
              onClick: (event) => {
                if (isRowPick(event)) pickRow(row);
              },
              onKeyDown: (event) => {
                if ((event.key === "Enter" || event.key === " ") && event.target === event.currentTarget) {
                  event.preventDefault();
                  pickRow(row);
                }
              },
            })}
          />
        </div>
      )}

      {canReadStages && (
        <PlanStageSection
          patient={patient}
          plan={plan}
          branchId={branchId}
          serviceId={selectedId}
        />
      )}

      <ServiceDetailDialog row={viewing} patient={patient} onClose={() => setViewing(null)} />
      <ConvertServiceDialog row={converting} onClose={() => setConverting(null)} />
      <CancelServiceDialog
        service={cancelling?.service ?? null}
        saving={cancel.isPending}
        onConfirm={handleCancelConfirm}
        onClose={() => setCancelling(null)}
      />
      <DeleteServiceDialog planId={plan.id} service={deleting?.service ?? null} onClose={() => setDeleting(null)} />
      <RestoreServiceDialog planId={plan.id} service={restoring?.service ?? null} onClose={() => setRestoring(null)} />
      <CreatePlanDialog
        open={addOpen}
        patientId={patient.id}
        branchId={branchId}
        planId={plan.id}
        onClose={() => setAddOpen(false)}
      />
      <CreatePlanDialog
        open={editTarget !== null}
        patientId={patient.id}
        branchId={branchId}
        line={editTarget}
        onClose={() => setEditing(null)}
      />
      <PrescriptionDialog
        open={prescriptionOpen}
        patient={prescriptionPatient(patient)}
        prescription={null}
        onClose={() => setPrescriptionOpen(false)}
      />
      <CreatePaymentDialog
        open={payOpen}
        patientId={patient.id}
        branchId={branchId}
        plan={plan}
        focusServiceId={null}
        heldForPatient={account.data?.heldForPatient ?? 0}
        onClose={() => setPayOpen(false)}
        onSaved={() => setPayOpen(false)}
      />
      <LaboWorkflowDialog
        target={laboOrderId ? { kind: "open", orderId: laboOrderId } : null}
        branchId={branchId}
        patient={{ id: patient.id, code: patient.patientCode, name: patient.fullName }}
        onClose={() => setLaboOrderId(null)}
      />
      <PlanSlipDialog open={slipOpen} patient={patient} plan={plan} clinic={clinic.data} onClose={() => setSlipOpen(false)} />
    </div>
  );
}
