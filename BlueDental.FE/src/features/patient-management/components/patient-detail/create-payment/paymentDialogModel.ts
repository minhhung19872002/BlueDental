import {
  PLAN_STATUS,
  type PatientPaymentDto,
  type TreatmentPlanSlipDto,
  type TreatmentServiceDto,
} from "@/features/treatment-management/api/treatmentPlanApi";

/** "Chưa thanh toán", "Thanh toán một phần", or "Đã thanh toán" once nothing is owed. */
export type SlipPaymentState = "unpaid" | "partial" | "paid";

/** One row of "Chọn phiếu điều trị". */
export interface SlipOption {
  slip: TreatmentPlanSlipDto;
  state: SlipPaymentState;
  /** Còn nợ — what the slip's lines still owe, VAT included. */
  debt: number;
  /** How many of its services still owe something. */
  owingCount: number;
  /** Whether it can be ticked: it still owes and is not cancelled. */
  payable: boolean;
}

export const owing = (line: TreatmentServiceDto) => line.outstandingAmount > 0;

/**
 * "Giá gốc" of a line: the giá gốc the slip holds for it times the quantity —
 * the price the plan was made at, not Danh mục's price today, which may have
 * moved since (owner 2026-11-01, R-1102, over R-1045's catalog price). A line
 * with no giá gốc, or priced above it (R-1396), reads its price, as the server does.
 */
export function listAmount(line: TreatmentServiceDto): number {
  return Math.max(line.originalPrice, line.price) * line.quantity;
}

/** "Voucher dịch vụ" and "Voucher KHDT": what the slip's vouchers took off the line. */
export function slipVoucherOf(line: TreatmentServiceDto): number {
  return line.serviceVoucherAmount + line.planVoucherShare;
}

/**
 * "Giảm giá bác sĩ": what the doctor took off the line on the slip — a unit
 * price below giá gốc, the line's own discount and its share of the slip's
 * discount. The slip's vouchers are not the doctor's; they read as Voucher.
 */
export function doctorDiscountOf(line: TreatmentServiceDto): number {
  return Math.max(0, listAmount(line) - line.chargedAmount - slipVoucherOf(line));
}

/**
 * Only lines that still owe something can be paid; a settled one has nothing
 * for the dialog to collect. A receipt being reopened keeps its own lines in
 * view even when another receipt has since settled them, so they can be unticked.
 */
export function payableLines(
  slip: TreatmentPlanSlipDto | null,
  revision: PatientPaymentDto | null,
): TreatmentServiceDto[] {
  const onReceipt = new Set(revision?.lines.map((line) => line.treatmentServiceId));
  return (slip?.services ?? []).filter((line) => owing(line) || onReceipt.has(line.id));
}

function stateOf(slip: TreatmentPlanSlipDto, debt: number): SlipPaymentState {
  if (debt <= 0) return "paid";
  return slip.payment.totalPaid > 0 ? "partial" : "unpaid";
}

/**
 * The patient's slips for "Chọn phiếu điều trị" (F-101), newest first as the
 * list comes. A cancelled slip is left out; a fully paid one is listed under
 * "Tất cả" but cannot be ticked. Slips already chosen stay listed whatever
 * they owe, so a reopened receipt still shows its own.
 */
export function slipOptions(slips: TreatmentPlanSlipDto[], keepIds: string[]): SlipOption[] {
  return slips
    .filter((slip) => keepIds.includes(slip.id) || slip.status !== PLAN_STATUS.Cancelled)
    .map((slip) => {
      const owingLines = slip.services.filter(owing);
      const debt = owingLines.reduce((sum, line) => sum + line.outstandingAmount, 0);
      return {
        slip,
        state: stateOf(slip, debt),
        debt,
        owingCount: owingLines.length,
        payable: debt > 0 && slip.status !== PLAN_STATUS.Cancelled,
      };
    });
}
