import type { ReactNode } from "react";
import type { TableColumnsType } from "antd";
import { CircleCheck, Eye, FileText, Pencil, Trash2 } from "lucide-react";
import type { RecordCardRow } from "@/components/RecordCard";
import { t } from "@/lib/i18n";
import { formatDate, formatDateTime } from "@/utils/format";
import {
  PAYMENT_STATUS,
  paymentMethodLabels,
  type PatientPaymentDto,
  type PatientPaymentStatus,
  type TreatmentPlanSlipDto,
} from "../../api/treatmentPlanApi";
import { ActionTooltip } from "@/components/ActionTooltip";
import { ReceiptSlipLinks } from "@/components/ReceiptSlipLinks";
import { moneyText } from "../plan/planTypes";
import { dash, paymentServiceNames } from "./planDetailTypes";

/** The pill of a receipt that still stands, by its status (P2610). */
const STATUS_PILLS: Record<Exclude<PatientPaymentStatus, typeof PAYMENT_STATUS.Cancelled>, { modifier: string; label: string }> = {
  [PAYMENT_STATUS.Pending]: { modifier: "tp-pill--pending", label: "Treatment:Payment:Pending" },
  [PAYMENT_STATUS.Issued]: { modifier: "tp-pill--issued", label: "Treatment:Payment:Issued" },
  [PAYMENT_STATUS.Completed]: { modifier: "tp-pill--done", label: "Treatment:Payment:Completed" },
};

/**
 * A receipt is written "Chưa thanh toán", locked as "Đã xuất phiếu thu" and
 * reads "Đã thanh toán" once ✓ confirms it (P2610). A cancelled one reads
 * "Phiếu bị hủy" with who, when and why (bug list item 28).
 */
function StatusPill({ payment }: { payment: PatientPaymentDto }) {
  if (!payment.isDeleted && payment.status !== PAYMENT_STATUS.Cancelled) {
    const pill = STATUS_PILLS[payment.status];
    return <span className={`tp-pill ${pill.modifier}`}>{t(pill.label)}</span>;
  }
  const cancelledAt = payment.cancelledAt ?? payment.deletionTime;
  return (
    <span className="pdt-cancelled">
      <span className="tp-pill tp-pill--cancelled">{t("Treatment:Payment:Cancelled")}</span>
      <span className="pdt-cancelled-by">
        {t("Treatment:Payment:CancelledBy", payment.cancelledByName ?? "-", cancelledAt ? formatDateTime(cancelledAt) : "-")}
      </span>
      {payment.cancelReason && (
        <span className="pdt-cancelled-reason">{t("Treatment:Payment:CancelReasonShown", payment.cancelReason)}</span>
      )}
    </span>
  );
}

/** Every slip the receipt pays (F-101); an older receipt names only its own. */
function slipsOf(payment: PatientPaymentDto, plan: TreatmentPlanSlipDto) {
  if (payment.treatmentPlans.length > 0) return payment.treatmentPlans;
  return [{ id: payment.treatmentPlanId ?? plan.id, code: payment.treatmentPlanCode ?? plan.code }];
}

/**
 * "Thanh toán" on this slip's tab: what the receipt put on this slip. A
 * receipt of several slips (F-101) shows its own total underneath.
 */
function amountCell(payment: PatientPaymentDto, plan: TreatmentPlanSlipDto) {
  if (slipsOf(payment, plan).length < 2) return moneyText(payment.amount);
  const mine = new Set(plan.services.map((service) => service.id));
  const share = payment.lines
    .filter((line) => mine.has(line.treatmentServiceId))
    .reduce((sum, line) => sum + line.amount, 0);
  return (
    <span className="pdt-amount-split">
      {moneyText(share)}
      <small>{t("Treatment:Payment:ReceiptTotalOf", moneyText(payment.amount))}</small>
    </span>
  );
}

function viewButton(payment: PatientPaymentDto, onView: (payment: PatientPaymentDto) => void) {
  return (
    <button
      type="button"
      className="tp-eye"
      aria-label={t("Treatment:Payment:ViewPaymentFor", payment.code)}
      onClick={() => onView(payment)}
    >
      <Eye size={16} aria-hidden="true" />
    </button>
  );
}

/** What a receipt row can do: look at it, confirm, correct it, take it back, or e-invoice. */
export interface PaymentRowActions {
  onView: (payment: PatientPaymentDto) => void;
  /** "Xác nhận thanh toán"; left out without payment.update. */
  onConfirm?: (payment: PatientPaymentDto) => void;
  /** Left out when the user may not edit a receipt (payment.update). */
  onEdit?: (payment: PatientPaymentDto) => void;
  /** Left out when the user may not void a receipt (payment.delete). */
  onCancel?: (payment: PatientPaymentDto) => void;
  /** Left out when the user cannot finalize (payment.finalize). */
  onIssueInvoice?: (payment: PatientPaymentDto) => void;
  /** False for a receipt the server would refuse to invoice again. */
  canIssueInvoice?: (payment: PatientPaymentDto) => boolean;
  /** The receipt's e-invoice badge, when it has one. */
  renderEInvoice?: (payment: PatientPaymentDto) => ReactNode;
}

/** The receipt's status pill, with its e-invoice underneath when one was filed. */
function statusCell(payment: PatientPaymentDto, renderEInvoice?: (payment: PatientPaymentDto) => ReactNode) {
  return (
    <span className="pdt-status-cell">
      <StatusPill payment={payment} />
      {renderEInvoice?.(payment)}
    </span>
  );
}

/**
 * Which actions a receipt still offers (P2610). A cancelled one is only looked
 * at. A "Chưa thanh toán" one is corrected or cancelled but not invoiced — no
 * money has come in yet. A "Đã xuất phiếu thu" one is locked and only waits on
 * ✓. A "Đã thanh toán" one is final here; cancelling an exported or paid
 * receipt belongs to the receipt's own cancel page.
 */
export function actionsFor(payment: PatientPaymentDto, all: PaymentRowActions): PaymentRowActions {
  if (payment.isDeleted || payment.status === PAYMENT_STATUS.Cancelled) return { onView: all.onView };
  if (payment.status === PAYMENT_STATUS.Pending) {
    return { onView: all.onView, onEdit: all.onEdit, onCancel: all.onCancel };
  }
  if (payment.status === PAYMENT_STATUS.Issued) return { onView: all.onView, onConfirm: all.onConfirm };
  return {
    onView: all.onView,
    onIssueInvoice: all.onIssueInvoice,
    canIssueInvoice: all.canIssueInvoice,
    renderEInvoice: all.renderEInvoice,
  };
}

/**
 * The actions on a receipt row: Xem, Xác nhận thanh toán, Chỉnh sửa and a red
 * Huỷ. They sit in a 28px ghost button each, the danger one in red, as the
 * reference's own toolbar does.
 */
function rowActions(payment: PatientPaymentDto, allActions: PaymentRowActions) {
  const actions = actionsFor(payment, allActions);
  return (
    <span className="pdt-row-actions">
      <ActionTooltip title={t("Xem")}>
        <button
          type="button"
          className="pdt-row-action"
          aria-label={t("Treatment:Payment:ViewPaymentFor", payment.code)}
          onClick={() => actions.onView(payment)}
        >
          <Eye size={16} aria-hidden="true" />
        </button>
      </ActionTooltip>
      {actions.onConfirm && (
        <ActionTooltip title={t("Treatment:Payment:ConfirmPayment")}>
          <button
            type="button"
            className="pdt-row-action pdt-row-action--confirm"
            aria-label={t("Treatment:Payment:ConfirmPaymentFor", payment.code)}
            onClick={() => actions.onConfirm?.(payment)}
          >
            <CircleCheck size={16} aria-hidden="true" />
          </button>
        </ActionTooltip>
      )}
      {actions.onEdit && (
        <ActionTooltip title={t("Common:Edit")}>
          <button
            type="button"
            className="pdt-row-action"
            aria-label={t("Treatment:Payment:EditPaymentFor", payment.code)}
            onClick={() => actions.onEdit?.(payment)}
          >
            <Pencil size={16} aria-hidden="true" />
          </button>
        </ActionTooltip>
      )}
      {actions.onCancel && (
        <ActionTooltip title={t("Common:CancelAlt")}>
          <button
            type="button"
            className="pdt-row-action pdt-row-action--danger"
            aria-label={t("Treatment:Payment:CancelPaymentFor", payment.code)}
            onClick={() => actions.onCancel?.(payment)}
          >
            <Trash2 size={16} aria-hidden="true" />
          </button>
        </ActionTooltip>
      )}
      {actions.onIssueInvoice && actions.canIssueInvoice?.(payment) !== false && (
        <ActionTooltip title={t("Treatment:EInvoice:Issue")}>
          <button
            type="button"
            className="pdt-row-action"
            aria-label={t("Treatment:EInvoice:Issue")}
            onClick={() => actions.onIssueInvoice?.(payment)}
          >
            <FileText size={16} aria-hidden="true" />
          </button>
        </ActionTooltip>
      )}
    </span>
  );
}

/**
 * Tab "Thanh toán": production's nine columns plus "Số phiếu điều trị"
 * (F-101). The code is plain text — 👁 opens the receipt.
 */
export function buildPaymentColumns(
  plan: TreatmentPlanSlipDto,
  branchId: string,
  actions: PaymentRowActions,
): TableColumnsType<PatientPaymentDto> {
  const methods = paymentMethodLabels();
  return [
    // "TT-261218-000123-0001.2" on one line.
    { key: "code", title: t("Treatment:Payment:PaymentCode"), width: 208, render: (_, p) => p.code },
    {
      key: "slips",
      title: t("Treatment:Payment:SlipCodes"),
      width: 168,
      render: (_, p) => <ReceiptSlipLinks patientId={p.patientId} branchId={branchId} slips={slipsOf(p, plan)} />,
    },
    // "Ngày thanh toán" — the day the money was taken, which the cashier may
    // date back (owner 2026-10-14); it replaced "Ngày tạo" (creationTime). The
    // day only: a backdated receipt's clock time is just when it was entered.
    { key: "paidAt", title: t("Treatment:Payment:PaidDate"), width: 132, render: (_, p) => formatDate(p.paidAt) },
    { key: "services", title: t("Treatment:Payment:TreatmentServices"), width: 200, render: (_, p) => paymentServiceNames(p, plan) },
    { key: "planTotal", title: t("Treatment:Payment:PlanTotal"), width: 120, align: "right", render: () => moneyText(plan.totalAmount) },
    { key: "amount", title: t("Treatment:Payment:Payment"), width: 132, align: "right", render: (_, p) => amountCell(p, plan) },
    { key: "method", title: t("Treatment:Payment:PaymentMethod"), width: 188, render: (_, p) => methods[p.method] },
    { key: "note", title: t("Treatment:Common:Note"), width: 160, render: (_, p) => dash(p.note) },
    // The widest pill ("Đã xuất phiếu thu"); a filed e-invoice widens it to fit.
    { key: "status", title: t("Common:Status"), width: 152, render: (_, p) => statusCell(p, actions.renderEInvoice) },
    {
      key: "actions",
      title: t("Common:Actions"),
      // Up to four 28px buttons 4px apart, the 6px inner padding and the 16px edge.
      width: 148,
      align: "center",
      fixed: "right",
      render: (_, p) => rowActions(p, actions),
    },
  ];
}

/** The same receipt as card rows: four visible, the rest behind "Xem thêm". */
export function paymentCardRows(
  payment: PatientPaymentDto,
  plan: TreatmentPlanSlipDto,
  branchId: string,
  renderEInvoice?: (payment: PatientPaymentDto) => ReactNode,
) {
  const methods = paymentMethodLabels();
  const slips = <ReceiptSlipLinks patientId={payment.patientId} branchId={branchId} slips={slipsOf(payment, plan)} />;
  const rows: RecordCardRow[] = [
    { key: "code", label: t("Treatment:Payment:PaymentCode"), value: payment.code },
    { key: "slips", label: t("Treatment:Payment:SlipCodes"), value: slips },
    { key: "paidAt", label: t("Treatment:Payment:PaidDate"), value: formatDate(payment.paidAt) },
    { key: "services", label: t("Treatment:Payment:TreatmentServices"), value: paymentServiceNames(payment, plan) },
    { key: "planTotal", label: t("Treatment:Payment:PlanTotal"), value: moneyText(plan.totalAmount) },
  ];
  const moreRows: RecordCardRow[] = [
    { key: "amount", label: t("Treatment:Payment:Payment"), value: amountCell(payment, plan) },
    { key: "method", label: t("Treatment:Payment:PaymentMethod"), value: methods[payment.method] },
    { key: "note", label: t("Treatment:Common:Note"), value: dash(payment.note) },
    { key: "status", label: t("Common:Status"), value: statusCell(payment, renderEInvoice) },
  ];
  return { rows, moreRows };
}

/** Tab "Hoàn tiền": the seven columns of production's refund table. */
export function buildRefundColumns(
  plan: TreatmentPlanSlipDto,
  onView: (payment: PatientPaymentDto) => void,
): TableColumnsType<PatientPaymentDto> {
  const methods = paymentMethodLabels();
  return [
    { key: "code", title: t("Treatment:Refund:RefundCode"), width: 156, render: (_, p) => p.code },
    { key: "paidAt", title: t("Treatment:Payment:DateCreated"), width: 132, render: (_, p) => formatDateTime(p.paidAt) },
    { key: "services", title: t("Treatment:Service:Service"), width: 240, render: (_, p) => paymentServiceNames(p, plan) },
    { key: "amount", title: t("Treatment:Refund:AmountRefunded"), width: 112, align: "right", render: (_, p) => moneyText(p.amount) },
    { key: "method", title: t("Treatment:Payment:PaymentMethod"), width: 188, render: (_, p) => methods[p.method] },
    { key: "note", title: t("Treatment:Common:Note"), width: 180, render: (_, p) => dash(p.note) },
    {
      key: "actions",
      title: t("Common:Actions"),
      width: 84,
      align: "center",
      fixed: "right",
      render: (_, p) => viewButton(p, onView),
    },
  ];
}

export function refundCardRows(payment: PatientPaymentDto, plan: TreatmentPlanSlipDto) {
  const methods = paymentMethodLabels();
  const rows: RecordCardRow[] = [
    { key: "code", label: t("Treatment:Refund:RefundCode"), value: payment.code },
    { key: "paidAt", label: t("Treatment:Payment:DateCreated"), value: formatDateTime(payment.paidAt) },
    { key: "services", label: t("Treatment:Service:Service"), value: paymentServiceNames(payment, plan) },
    { key: "amount", label: t("Treatment:Refund:AmountRefunded"), value: moneyText(payment.amount) },
  ];
  const moreRows: RecordCardRow[] = [
    { key: "method", label: t("Treatment:Payment:PaymentMethod"), value: methods[payment.method] },
    { key: "note", label: t("Treatment:Common:Note"), value: dash(payment.note) },
  ];
  return { rows, moreRows };
}
