import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { DollarSign, Printer } from "lucide-react";
import { toast } from "sonner";
import { DataTable } from "@/components/DataTable";
import { CreatePaymentDialog } from "@/features/patient-management/components/patient-detail/CreatePaymentDialog";
import type { PatientDto } from "@/features/patient-management/types/patient";
import { useAbility } from "@/hooks/useAbility";
import { useBranchInfo } from "@/hooks/useBranchInfo";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { useTablePagination } from "@/hooks/useTablePagination";
import { extractApiError } from "@/lib/apiError";
import { t } from "@/lib/i18n";
import { notifyError } from "@/lib/notify";
import { NEW_PAYMENT_PARAM, receiptPagePath } from "@/lib/receiptTab";
import { countedTotal } from "@/utils/countedTotal";
import { usePatientAdvises } from "../../api/consultingQueries";
import {
  isReceiptInvoiceable,
  useDownloadEInvoicePdf,
  usePlanEInvoices,
  useSyncEInvoice,
  type ElectronicInvoiceDto,
} from "../../api/eInvoiceApi";
import {
  PAYMENT_KIND,
  useCancelPayment,
  usePatientAccount,
  usePatientPayments,
  type PatientPaymentDto,
  type TreatmentPlanSlipDto,
} from "../../api/treatmentPlanApi";
import { InvoiceModal } from "../InvoiceModal";
import { EInvoiceBadge } from "./EInvoiceBadge";
import { PaymentCancelDialog } from "./PaymentCancelDialog";
import { PaymentCardList } from "./PaymentCardList";
import { PaymentConfirmPrompt } from "./PaymentConfirmPrompt";
import { PaymentReceiptDialog } from "./PaymentReceiptDialog";
import { buildPaymentColumns, paymentCardRows, type PaymentRowActions } from "./paymentColumns";
import { aggregateReceiptOf, type ReceiptView } from "./receiptView";

const NARROW_SCREEN = "(max-width: 640px)";
const PAGE_CAP = 200;
// TEMP (owner 2026-10-12): "In hóa đơn tổng" hidden for now — flip back to true to restore it.
const SHOW_TOTAL_INVOICE = false;

interface Props {
  patient: PatientDto;
  plan: TreatmentPlanSlipDto;
  branchId: string;
}

/**
 * Tab "Thanh toán": every receipt filed against this slip, newest first, with
 * "Tạo Phiếu Thanh Toán" and "In hóa đơn tổng" above the table.
 */
export function PlanPaymentsTab({ patient, plan, branchId }: Props) {
  const { canCreate, canUpdate, canDelete } = useAbility("payment");
  const navigate = useNavigate();
  const narrow = useMediaQuery(NARROW_SCREEN);
  const pagination = useTablePagination(20);
  const query = usePatientPayments({
    patientId: patient.id,
    clinicBranchId: branchId,
    treatmentPlanId: plan.id,
    kind: PAYMENT_KIND.Payment,
    includeCancelled: true,
    // "Chưa thanh toán" receipts are listed here, and only here (BA 2026-10-08).
    includePending: true,
    maxResultCount: PAGE_CAP,
  });
  const account = usePatientAccount(patient.id, branchId);
  const clinic = useBranchInfo(branchId);
  const advises = usePatientAdvises({ patientId: patient.id, clinicBranchId: branchId, maxResultCount: PAGE_CAP });

  const [creating, setCreating] = useState(false);
  const [receipt, setReceipt] = useState<ReceiptView | null>(null);
  const [revision, setRevision] = useState<PatientPaymentDto | null>(null);
  const [confirming, setConfirming] = useState<PatientPaymentDto | null>(null);
  const [cancelling, setCancelling] = useState<PatientPaymentDto | null>(null);
  const cancel = useCancelPayment();

  // "Tạo phiếu mới" on an exported receipt's page lands here with the dialog open, once.
  const [searchParams, setSearchParams] = useSearchParams();
  const wantsNewPayment = searchParams.get(NEW_PAYMENT_PARAM) === "1";
  useEffect(() => {
    if (!wantsNewPayment) return;
    if (canCreate) setCreating(true);
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete(NEW_PAYMENT_PARAM);
        return next;
      },
      { replace: true },
    );
  }, [wantsNewPayment, canCreate, setSearchParams]);

  // ── E-invoice ───────────────────────────────────────────────────────────
  const canFinalize = useAbility("payment").can("finalize");
  const eInvoiceQuery = usePlanEInvoices({ treatmentPlanId: plan.id, clinicBranchId: branchId });
  const sync = useSyncEInvoice();
  const [invoicing, setInvoicing] = useState<PatientPaymentDto | null>(null);

  const eInvoiceOf = (paymentId: string): ElectronicInvoiceDto | undefined =>
    eInvoiceQuery.data?.find((inv) => inv.patientPaymentId === paymentId);
  const canIssueInvoice = (payment: PatientPaymentDto) => isReceiptInvoiceable(payment.id, eInvoiceQuery.data);

  const handleSync = (invoice: ElectronicInvoiceDto) =>
    sync.mutate(invoice.id, { onSuccess: () => toast.success(t("Treatment:EInvoice:Synced")) });

  const download = useDownloadEInvoicePdf((error) =>
    notifyError(extractApiError(error) || t("Treatment:EInvoice:DownloadError")),
  );
  const handleDownload = (invoice: ElectronicInvoiceDto) => download.mutate(invoice);

  const renderEInvoice = (payment: PatientPaymentDto) => {
    const invoice = eInvoiceOf(payment.id);
    if (!invoice) return null;
    return (
      <EInvoiceBadge
        invoice={invoice}
        syncing={sync.isPending && sync.variables === invoice.id}
        downloading={download.isPending && download.variables?.id === invoice.id}
        onSync={handleSync}
        onDownload={handleDownload}
      />
    );
  };

  const receipts = useMemo(() => query.data?.items ?? [], [query.data]);
  const pageRows = receipts.slice(pagination.skipCount, pagination.skipCount + pagination.pageSize);
  const showTotal = countedTotal(t("Treatment:Payment:PaymentNoun"));

  // 👁 opens the receipt on its own page, Tài chính → Phiếu thu (P2610).
  const handleView = (payment: PatientPaymentDto) => navigate(receiptPagePath(payment.id, branchId));
  const handleAggregate = () => setReceipt(aggregateReceiptOf(plan, new Date()));

  /** Huỷ takes the movement back off the slip, so every rollup is recomputed. */
  const handleCancel = async (reason: string) => {
    if (!cancelling) return;
    try {
      await cancel.mutateAsync({ id: cancelling.id, reason });
      toast.success(t("Treatment:Payment:CancelSuccess"));
      setCancelling(null);
    } catch (error) {
      notifyError(extractApiError(error) || t("Treatment:Payment:CancelError"));
    }
  };

  const rowActions: PaymentRowActions = {
    onView: handleView,
    // Xác nhận thanh toán is a write on the receipt, so it rides on payment.update.
    onConfirm: canUpdate ? setConfirming : undefined,
    onEdit: canUpdate ? setRevision : undefined,
    onCancel: canDelete ? setCancelling : undefined,
    onIssueInvoice: canFinalize ? setInvoicing : undefined,
    canIssueInvoice,
    renderEInvoice,
  };
  const columns = useMemo(
    () => buildPaymentColumns(plan, branchId, rowActions),
    [plan, branchId, canUpdate, canDelete, canFinalize, eInvoiceQuery.data, sync.isPending, sync.variables, download.isPending, download.variables], // eslint-disable-line react-hooks/exhaustive-deps
  );

  return (
    <div className="pdt-pane">
      <div className="pdt-toolbar">
        {canCreate && (
          <button type="button" className="tp-btn tp-btn--primary" onClick={() => setCreating(true)}>
            <DollarSign size={16} aria-hidden="true" />
            {t("Treatment:Payment:CreatePayment")}
          </button>
        )}
        {SHOW_TOTAL_INVOICE && (
          <button type="button" className="tp-btn tp-btn--outline" onClick={handleAggregate}>
            <Printer size={16} aria-hidden="true" />
            {t("Treatment:Payment:PrintTotalInvoice")}
          </button>
        )}
      </div>

      {narrow ? (
        <PaymentCardList
          payments={pageRows}
          total={receipts.length}
          pagination={pagination}
          cardRows={(payment) => paymentCardRows(payment, plan, branchId, renderEInvoice)}
          actions={rowActions}
          showTotal={showTotal}
        />
      ) : (
        <div className="bd-cat-card tp-table pdt-table">
          <DataTable<PatientPaymentDto>
            rowKey="id"
            loading={query.isLoading}
            columns={columns}
            dataSource={pageRows}
            pagination={pagination.buildConfig(receipts.length, showTotal)}
            locale={{ emptyText: t("Treatment:Common:NoData") }}
          />
        </div>
      )}

      <CreatePaymentDialog
        open={creating}
        patientId={patient.id}
        branchId={branchId}
        plan={plan}
        focusServiceId={null}
        heldForPatient={account.data?.heldForPatient ?? 0}
        onClose={() => setCreating(false)}
        onSaved={() => setCreating(false)}
      />
      {/* Chỉnh sửa reopens the same big dialog on a "Chưa thanh toán" receipt. */}
      <CreatePaymentDialog
        open={revision !== null}
        patientId={patient.id}
        branchId={branchId}
        plan={plan}
        focusServiceId={null}
        heldForPatient={account.data?.heldForPatient ?? 0}
        revision={revision}
        onClose={() => setRevision(null)}
        onSaved={() => setRevision(null)}
      />
      <PaymentConfirmPrompt payment={confirming} onClose={() => setConfirming(null)} />
      <PaymentCancelDialog
        open={cancelling !== null}
        code={cancelling?.code}
        pending={cancel.isPending}
        onConfirm={(reason) => void handleCancel(reason)}
        onClose={() => setCancelling(null)}
      />
      {invoicing && (
        <InvoiceModal open source={{ patientPaymentId: invoicing.id }} onClose={() => setInvoicing(null)} />
      )}
      <PaymentReceiptDialog
        receipt={receipt}
        patient={patient}
        clinic={clinic.data}
        dentistName={plan.dentistName}
        dentistJobTitle={plan.dentistJobTitle}
        advises={advises.data?.items ?? []}
        onClose={() => setReceipt(null)}
      />
    </div>
  );
}
