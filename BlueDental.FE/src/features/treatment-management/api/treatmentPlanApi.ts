import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/axios";
import type { QueryEntity } from "@/lib/queryEntities";
import type { PagedResult } from "@/types";
import type { LaboStatus } from "@/features/labo/api/laboApi";
import type { DiscountType, ToothSelectionDto } from "./consultingApi";

import { t } from "@/lib/i18n";
import { PLAN_STATUS, planStatusLabels, type TreatmentPlanStatus } from "@/utils/planStatus";

export { PLAN_STATUS, type TreatmentPlanStatus };

export const planStatusConfig = (): Record<TreatmentPlanStatus, { label: string; color: string }> => {
  const labels = planStatusLabels();
  return {
    [PLAN_STATUS.Draft]: { label: labels[PLAN_STATUS.Draft], color: "default" },
    [PLAN_STATUS.PendingApproval]: { label: labels[PLAN_STATUS.PendingApproval], color: "gold" },
    [PLAN_STATUS.Approved]: { label: labels[PLAN_STATUS.Approved], color: "blue" },
    [PLAN_STATUS.InProgress]: { label: labels[PLAN_STATUS.InProgress], color: "processing" },
    [PLAN_STATUS.Completed]: { label: labels[PLAN_STATUS.Completed], color: "green" },
    [PLAN_STATUS.Cancelled]: { label: labels[PLAN_STATUS.Cancelled], color: "red" },
  };
};

/** Matches BlueDental.TreatmentManagement.TreatmentServiceStatus. */
export const SERVICE_LINE_STATUS = {
  Created: 1,
  InProgress: 2,
  Done: 3,
  Cancelled: 4,
  Replaced: 5,
  /** Bảo hành — the reference's seventh status on a line. */
  Warranty: 6,
  /** Đã chuyển — the line was moved to another slip. */
  Transferred: 7,
} as const;
export type TreatmentServiceStatus =
  (typeof SERVICE_LINE_STATUS)[keyof typeof SERVICE_LINE_STATUS];

export const serviceLineStatusConfig = (): Record<
  TreatmentServiceStatus,
  { label: string; color: string }
> => ({
  [SERVICE_LINE_STATUS.Created]: { label: t("Treatment:Service:StatusCreated"), color: "default" },
  [SERVICE_LINE_STATUS.InProgress]: { label: t("Treatment:Service:StatusInProgress"), color: "processing" },
  [SERVICE_LINE_STATUS.Done]: { label: t("Treatment:Care:StatusDone"), color: "green" },
  [SERVICE_LINE_STATUS.Cancelled]: { label: t("Treatment:Service:StatusCancelled"), color: "red" },
  [SERVICE_LINE_STATUS.Replaced]: { label: t("Treatment:Service:StatusReplaced"), color: "purple" },
  [SERVICE_LINE_STATUS.Warranty]: { label: t("Treatment:Service:StatusWarranty"), color: "gold" },
  [SERVICE_LINE_STATUS.Transferred]: { label: t("Treatment:Service:StatusTransferred"), color: "purple" },
});

/** Matches BlueDental.Billing.PatientPaymentKind. */
export const PAYMENT_KIND = { Payment: 1, Refund: 2, Prepaid: 3 } as const;
export type PatientPaymentKind = (typeof PAYMENT_KIND)[keyof typeof PAYMENT_KIND];

/**
 * Matches BlueDental.Billing.PatientPaymentStatus (P2610). A payment is written
 * "Chưa thanh toán", locked as "Đã xuất phiếu thu" once the accountant exports
 * it, and counts nowhere until ✓ makes it "Đã thanh toán". "Phiếu bị hủy" is
 * kept, never deleted. Refunds and held money are always Completed.
 */
export const PAYMENT_STATUS = { Pending: 1, Completed: 2, Issued: 3, Cancelled: 4 } as const;
export type PatientPaymentStatus = (typeof PAYMENT_STATUS)[keyof typeof PAYMENT_STATUS];

/** Matches BlueDental.Billing.PaymentCancelReason — the cancel page's four reasons. */
export const PAYMENT_CANCEL_REASON = { WrongPayer: 1, WrongAmountOrService: 2, Duplicate: 3, Other: 4 } as const;
export type PaymentCancelReason = (typeof PAYMENT_CANCEL_REASON)[keyof typeof PAYMENT_CANCEL_REASON];

export const paymentKindConfig = (): Record<PatientPaymentKind, { label: string; color: string }> => ({
  [PAYMENT_KIND.Payment]: { label: t("Treatment:Payment:PaymentKindPayment"), color: "green" },
  [PAYMENT_KIND.Refund]: { label: t("Treatment:Refund:Refund"), color: "red" },
  [PAYMENT_KIND.Prepaid]: { label: t("Treatment:Payment:PaymentKindPrepaid"), color: "blue" },
});

/** Matches BlueDental.Billing.PaymentMethodKind. */
export const PAYMENT_METHOD = {
  Cash: 1,
  Banking: 2,
  Card: 3,
  OutstandingDebt: 4,
  EWallet: 5,
} as const;
export type PaymentMethodKind = (typeof PAYMENT_METHOD)[keyof typeof PAYMENT_METHOD];

/** The reference's own wording, in the order its payment dialog offers them. */
export const paymentMethodLabels = (): Record<PaymentMethodKind, string> => ({
  [PAYMENT_METHOD.Cash]: t("Treatment:Payment:Cash"),
  [PAYMENT_METHOD.Banking]: t("Treatment:Payment:Banking"),
  [PAYMENT_METHOD.EWallet]: t("Treatment:Payment:EWallet"),
  [PAYMENT_METHOD.Card]: t("Treatment:Payment:Card"),
  [PAYMENT_METHOD.OutstandingDebt]: t("Treatment:Debt:OutstandingDebt"),
});

/** Left to right, as the dialog lays the pills out. */
export const PAYMENT_METHOD_ORDER: PaymentMethodKind[] = [
  PAYMENT_METHOD.Cash,
  PAYMENT_METHOD.Banking,
  PAYMENT_METHOD.EWallet,
  PAYMENT_METHOD.Card,
  PAYMENT_METHOD.OutstandingDebt,
];

/** Matches BlueDental.CustomerCare.CareStatus. */
export const CARE_STATUS = {
  New: 1,
  Contacted: 2,
  Succeeded: 3,
  Failed: 4,
  Cancelled: 5,
} as const;
export type CareStatusCode = (typeof CARE_STATUS)[keyof typeof CARE_STATUS];

/**
 * "Chăm sóc sau điều trị" as the treatment table prints it. A line with no care
 * record at all reads the same as one whose record is still New — the reference
 * shows "Chưa chăm sóc" for both.
 */
export const afterCareLabels = (): Record<CareStatusCode, string> => ({
  [CARE_STATUS.New]: t("Treatment:Care:StatusNew"),
  [CARE_STATUS.Contacted]: t("Treatment:Care:StatusContacted"),
  [CARE_STATUS.Succeeded]: t("Treatment:Care:StatusSucceeded"),
  [CARE_STATUS.Failed]: t("Treatment:Care:StatusFailed"),
  [CARE_STATUS.Cancelled]: t("Treatment:Care:StatusCancelled"),
});

/**
 * "Lịch sử dư nợ" — the six movements the reference's own table knows, read
 * off its published bundle 2026-09-22.
 */
export const DEBT_MOVEMENT = {
  Topup: 1,
  Use: 2,
  Withdraw: 3,
  Replace: 4,
  Refund: 5,
  Cancel: 6,
} as const;
export type DebtMovementType = (typeof DEBT_MOVEMENT)[keyof typeof DEBT_MOVEMENT];

/** The reference's wording, verbatim. */
export const debtMovementLabels = (): Record<DebtMovementType, string> => ({
  [DEBT_MOVEMENT.Topup]: t("Treatment:Debt:DebtTopup"),
  [DEBT_MOVEMENT.Use]: t("Treatment:Debt:DebtUse"),
  [DEBT_MOVEMENT.Withdraw]: t("Treatment:Debt:DebtWithdraw"),
  [DEBT_MOVEMENT.Replace]: t("Treatment:Debt:DebtReplace"),
  [DEBT_MOVEMENT.Refund]: t("Treatment:Debt:DebtRefund"),
  [DEBT_MOVEMENT.Cancel]: t("Treatment:Debt:DebtCancel"),
});

/** The three that put money back on the account; the rest take it off. */
const DEBT_CREDITS: DebtMovementType[] = [
  DEBT_MOVEMENT.Topup,
  DEBT_MOVEMENT.Refund,
  DEBT_MOVEMENT.Cancel,
];

/**
 * Which way a movement goes. "Thay thế dịch vụ" is the one type that can go
 * either way, so it reads its own sign; the others are decided by the type.
 */
export function isDebtCredit(type: DebtMovementType, amount: number): boolean {
  return type === DEBT_MOVEMENT.Replace ? amount >= 0 : DEBT_CREDITS.includes(type);
}

export interface DebtHistoryEntryDto {
  id: string;
  date: string;
  type: DebtMovementType;
  amount: number;
  note: string | null;
  staffName: string | null;
}

export interface PaymentSummaryDto {
  totalPrice: number;
  totalPaid: number;
  totalDue: number;
  receivable: number;
  paidUncompleted: number;
  completedValue: number;
  totalRefund: number;
  debt: number;
  discount: number;
  outstandingDebt: number;
  outstandingDebtConsumed: number;
  prepaid: number;
  carryOverAmount: number | null;
  /**
   * "Ưu đãi khi thanh toán" (P2910): TN giảm and payment-time vouchers of paid
   * receipts, with the VAT they took down — already off `debt`.
   */
  relief: number;
  /** Khuyến mãi (P0111_02, R-1104): `relief` before VAT — the VAT stays with Công nợ. */
  promotion: number;
}

/** One step of a service — the reference's service.stages[] entry. */
export interface ServiceStepDto {
  id: string;
  name: string;
  /** The reference's "Giá trị" — what the step pays. Not used on this screen. */
  value: number;
}

/**
 * One labo order sent for a service line — the reference's
 * `include=labOrders[id,statusClinic,status]`. Numeric codes mirror the labo
 * feature's `LABO_STATUS` / `LABO_ORDER_KIND`; only `isUnfinished` is read here.
 */
export interface TreatmentServiceLaboOrderDto {
  id: string;
  orderCode: string;
  status: LaboStatus;
  kind: number;
  /** Still with the labo: the line cannot be cancelled or converted yet. */
  isUnfinished: boolean;
  /** "Dự kiến giao" under the Phiếu Labo chip until the order comes back. */
  dueAt: string | null;
  /** "Đã nhận" once the latest delivery came back (P3110). */
  receivedAt: string | null;
  /** A Bảo hành order whose every card has run out reads "Hết hạn bảo hành". */
  isWarrantyExpired: boolean;
}

export interface TreatmentServiceDto {
  id: string;
  treatmentPlanId: string;
  serviceId: string;
  sourceAdviseId: string | null;
  code: string;
  /**
   * "Giá gốc" — what Đơn giá prints, or `price` when that was raised above it
   * (R-1396: no ceiling any more); a lower `price` is Giảm dịch vụ.
   */
  originalPrice: number;
  /**
   * The service's price in Danh mục now, before the catalog's own discount.
   * Null when the catalog row is gone or unpriced. Tạo phiếu thanh toán no
   * longer reads it: its Giá gốc is `originalPrice` (R-1102).
   */
  catalogPrice: number | null;
  /** The service's "Đơn vị" in Danh mục (e.g. "Răng"); null when none (R-1226). */
  unit: string | null;
  /**
   * The service's group in Danh mục — a "Theo dịch vụ" voucher may name it
   * instead of the service, so the payment dialog can preview one (P2910).
   */
  serviceGroupId: string | null;
  price: number;
  quantity: number;
  discountType: DiscountType;
  discountValue: number;
  grossAmount: number;
  discountAmount: number;
  effectiveAmount: number;
  /** "Giảm dịch vụ": (giá gốc − đơn giá) × số lượng plus any carried-over line discount. */
  serviceDiscountAmount: number;
  /** "Voucher dịch vụ": the "Theo dịch vụ" vouchers taken off this line alone (R-949). */
  serviceVoucherAmount: number;
  /** "Giảm KHDT": the line's share of the slip's own discount. */
  planDiscountShare: number;
  /** "Voucher KHDT": the line's share of the slip's vouchers. */
  planVoucherShare: number;
  /**
   * What the line is charged after the slip discount and voucher — its share
   * in whole đồng, the most a receipt may collect on it. 0 on
   * cancelled/replaced/transferred lines.
   */
  chargedAmount: number;
  /** The service's "% thuế" percent stamped on the line (0 for KCT/KKKNT and lines older than VAT on slips). */
  taxPercent: number;
  /** VAT on chargedAmount. */
  taxAmount: number;
  /** chargedAmount + taxAmount — what a receipt may collect on the line. */
  payableAmount: number;
  status: TreatmentServiceStatus;
  /** 1-based position on the slip; 0 on lines never dragged. */
  sortOrder: number;
  /** The other half of a "Chuyển đổi dịch vụ", on both the old and new line. */
  replacedId: string | null;
  teeth: ToothSelectionDto[];
  /** The service as the line was sold (R-1385): name, `unit` above and code. */
  serviceName: string | null;
  serviceCode: string | null;
  stageCount: number;
  completedStageCount: number;
  /** Warranty period of the service, in days; 0 means "Không bảo hành". */
  warrantyDays: number;
  /**
   * "Danh sách công đoạn" — the steps this service declares in Danh mục, in
   * their own order. The công đoạn form lists them as checkboxes.
   */
  serviceSteps: ServiceStepDto[];
  /** Nội dung điều trị — the notes on this line's stages, in order. */
  stageNotes: string[];
  /**
   * Tooth codes the line's công đoạn already hold — "Chỉnh sửa" keeps them
   * picked ("Răng … đang điều trị — không thể bỏ chọn").
   */
  stagedTeeth: number[];
  /** Đã thu on this line alone — slip-wide payments are not counted here. */
  paidAmount: number;
  /** Hoàn tiền on this line — the refunds that named it; "Khôi phục dịch vụ" warns with it (R-1230). */
  refundedAmount: number;
  /** Còn nợ of the line; what the payment dialog offers to collect. */
  outstandingAmount: number;
  /**
   * "Ưu đãi các đợt trước" (P2910): the TN giảm and payment-time voucher the
   * line's paid receipts let it off, before VAT. `chargedAmount` is figured
   * before it; `taxAmount`, `payableAmount` and `outstandingAmount` after.
   */
  reliefAmount: number;
  /**
   * Còn nợ chưa thuế (P2910): what the line still owes before VAT — the cap on
   * Giảm giá thu ngân and the base a payment-time voucher's % is taken on.
   */
  preTaxOutstandingAmount: number;
  /** Null when no care record covers the line's stages — "Chưa chăm sóc". */
  afterCareStatus: CareStatusCode | null;
  /** The labo orders raised on this line, oldest first. */
  labOrders: TreatmentServiceLaboOrderDto[];
  /**
   * The inline row's own columns (Thêm dịch vụ mới). Null on a line pulled
   * from a consulting line — the table falls back to the advise / the slip.
   */
  diagnosisId: string | null;
  diagnosisName: string | null;
  dentistId: string | null;
  dentistName: string | null;
  note: string | null;
  diagnoserStaffId: string | null;
  diagnoserName: string | null;
  secondDiagnoserStaffId: string | null;
  secondDiagnoserName: string | null;
  consultantStaffId: string | null;
  consultantName: string | null;
  secondConsultantStaffId: string | null;
  secondConsultantName: string | null;
  /**
   * The slip is seen only through lines assigned to the viewer (BA bug 40) and
   * this line's money is not theirs to see — another's line, or any line
   * without "Chi phí › Xem": every amount reads 0 and is masked.
   */
  moneyHidden: boolean;
  /** On a slip seen through lines, this line is one of them — the viewer may act on it. */
  assignedToViewer: boolean;
}

/** POST patient-treatments/{id}/services — the inline "new row" saved with Lưu. */
export interface AddTreatmentServiceInput {
  serviceId: string;
  price: number;
  quantity: number;
  discountType: DiscountType;
  discountValue: number;
  teeth: ToothSelectionDto[];
  status: TreatmentServiceStatus;
  diagnosisId: string | null;
  dentistId: string | null;
  note: string | null;
  diagnoserStaffId: string | null;
  secondDiagnoserStaffId: string | null;
  consultantStaffId: string | null;
  secondConsultantStaffId: string | null;
}

/**
 * PUT patient-treatments/{id}/services/{lineId} — "Chỉnh sửa" on a saved line.
 * The service and its status stay as they are; the discount is the line's own.
 */
export type UpdateTreatmentServiceInput = Omit<AddTreatmentServiceInput, "serviceId" | "status">;

/** "Loại chuyển đổi" — the reference's two conversion kinds. */
export const CONVERSION_TYPE = { Replace: 1, OldService: 2 } as const;
export type ConversionType = (typeof CONVERSION_TYPE)[keyof typeof CONVERSION_TYPE];

/** "Xử lý chênh lệch" — what happens to money collected beyond the new price. */
export const DIFFERENCE_HANDLING = { Refund: 1, Debt: 2 } as const;
export type DifferenceHandling =
  (typeof DIFFERENCE_HANDLING)[keyof typeof DIFFERENCE_HANDLING];

export interface ConvertServiceInput {
  conversionType: ConversionType;
  /** Required for Thay thế; ignored for Dịch vụ cũ. */
  serviceId: string | null;
  /** "Thanh toán" — null charges the new service's full price. */
  paymentAmount: number | null;
  differenceHandling: DifferenceHandling | null;
  note: string;
  teeth: ToothSelectionDto[];
  diagnoserStaffId: string | null;
  secondDiagnoserStaffId: string | null;
  consultantStaffId: string | null;
  secondConsultantStaffId: string | null;
}

export interface TreatmentPlanSlipDto {
  id: string;
  patientId: string;
  branchId: string;
  dentistId: string;
  consultantStaffId: string | null;
  code: string;
  title: string;
  status: TreatmentPlanStatus;
  progressPercent: number;
  discountType: DiscountType;
  discountValue: number;
  voucherDiscountAmount: number | null;
  /** Line prices before any discount (R-586). */
  servicesGrossTotal: number;
  /** Line prices after their own discounts, before the slip discount. */
  servicesTotal: number;
  /** The lines' own discounts, summed. */
  servicesDiscountAmount: number;
  /** The "Theo dịch vụ" vouchers, taken off their own lines before the slip discount (R-949). */
  serviceVoucherAmount: number;
  /** Slip-level discount plus voucher, worked out on what the service vouchers leave. */
  planDiscountAmount: number;
  /**
   * servicesDiscountAmount + serviceVoucherAmount + planDiscountAmount
   * = servicesGrossTotal − totalAmount.
   */
  totalDiscountAmount: number;
  totalAmount: number;
  /** Σ VAT of the counted lines. */
  taxAmount: number;
  /** totalAmount + taxAmount: what the patient pays for the slip. */
  payableAmount: number;
  payment: PaymentSummaryDto;
  services: TreatmentServiceDto[];
  /** The reference's `appliedCoupons[]`: vouchers redeemed when the slip opened. */
  appliedVouchers: AppliedVoucherDto[];
  dentistName: string | null;
  /** Danh xưng of the doctor above — what printed sheets name them by. */
  dentistJobTitle: string | null;
  consultantName: string | null;
  creationTime: string;
  /**
   * Seen only because some lines are assigned to the viewer (Bác sĩ điều trị /
   * tư vấn) on a slip received outside their scope (BA bug 40): every amount
   * is those lines' alone, the others carry `moneyHidden` and the assigned
   * ones `assignedToViewer`.
   */
  seenThroughLines: boolean;
  /**
   * Seen through lines without "Chi phí › Xem" ("Dc assign mà ko có quyền xem
   * thì masking lại hết"): every amount reads 0 and is masked.
   */
  moneyHidden: boolean;
}

/** One voucher redeemed on a slip, as it stood at the moment of redemption. */
export interface AppliedVoucherDto {
  voucherId: string;
  code: string;
  name: string;
  discountType: DiscountType;
  discountValue: number;
  maxDiscountAmount: number | null;
  /** What this voucher took off the slip. */
  discountAmount: number;
  /** "service": taken off the lines it named; "treatment": off the whole slip (R-949). */
  scopeTarget: "service" | "treatment";
}

/** Matches BlueDental.Billing.PaymentSplitMode. */
export const SPLIT_MODE = { Auto: 1, Manual: 2 } as const;
export type PaymentSplitMode = (typeof SPLIT_MODE)[keyof typeof SPLIT_MODE];

/** One service's share of a receipt. */
export interface PatientPaymentLineDto {
  treatmentServiceId: string;
  amount: number;
  /** "Tên trên phiếu" (P2910), read only — set through `PaymentLineTermsDto`. */
  receiptName?: string | null;
  /** TN giảm on this line, before VAT. Read only. */
  cashierDiscount?: number;
  cashierDiscountReason?: string | null;
  /** This line's part of the receipt's voucher, before VAT. Read only. */
  voucherShare?: number;
  /** The VAT inside `amount`. Read only. */
  taxAmount?: number;
}

/**
 * What the cashier set on one chosen service of a đợt (P2910): the name the
 * PHIẾU THU prints and Giảm giá thu ngân in đồng — % is turned into đồng
 * before sending. The voucher's share is the server's to work out.
 */
export interface PaymentLineTermsDto {
  treatmentServiceId: string;
  receiptName?: string | null;
  cashierDiscount: number;
  cashierDiscountReason?: string | null;
}

/** A slip a receipt pays: its id and code (F-101). */
export interface PatientPaymentPlanDto {
  id: string;
  code: string;
}

export interface PatientPaymentDto {
  id: string;
  patientId: string;
  clinicBranchId: string;
  treatmentPlanId: string | null;
  splitMode: PaymentSplitMode;
  /** What each service on this receipt was paid. */
  lines: PatientPaymentLineDto[];
  kind: PatientPaymentKind;
  method: PaymentMethodKind;
  amount: number;
  code: string;
  paidAt: string;
  staffId: string;
  note: string | null;
  /** Which of the clinic's accounts took the money; only Ngân hàng and Ví momo carry one. */
  paymentAccountId: string | null;
  staffName: string | null;
  /** The first slip's code; `treatmentPlans` lists every slip. */
  treatmentPlanCode: string | null;
  /** Every slip this receipt pays (F-101), in the order its lines name them. */
  treatmentPlans: PatientPaymentPlanDto[];
  status: PatientPaymentStatus;
  /** When the receipt was written ("Ngày tạo"); `paidAt` is when it was confirmed. */
  creationTime: string;
  /** A cancelled receipt ("Phiếu bị hủy"), listed only with `includeCancelled`; no total counts it. */
  isDeleted: boolean;
  deletionTime: string | null;
  /** When it was cancelled — kept apart from when it was exported. */
  cancelledAt: string | null;
  /** One of the cancel page's four reasons; null for a receipt cancelled before export. */
  cancelReasonCode: PaymentCancelReason | null;
  cancelReason: string | null;
  /** When the accountant exported it ("Đã xuất phiếu thu"). */
  issuedAt: string | null;
  cancelledByName: string | null;
  /** "Xuất hóa đơn đỏ" was ticked when the receipt was written; nothing is issued yet. */
  redInvoiceRequested: boolean;
  /** The voucher picked at payment time (P2910), its code as written and what it took off. */
  voucherId: string | null;
  voucherCode: string | null;
  voucherAmount: number;
  /** Giảm giá thu ngân over every line. */
  cashierDiscountTotal: number;
}

export interface PatientAccountDto {
  patientId: string;
  payment: PaymentSummaryDto;
  heldForPatient: number;
  plans: TreatmentPlanSlipDto[];
  payments: PatientPaymentDto[];
}

export interface OpenPlanInput {
  patientId: string;
  clinicBranchId: string;
  dentistId: string;
  consultantStaffId?: string;
  title?: string;
  discountType?: DiscountType;
  discountValue?: number;
  /**
   * The plan-level vouchers ticked on Chẩn đoán & Tư vấn. The server redeems
   * each one as the slip opens and works out the discount itself (BA item 24);
   * the client's figure is only a preview.
   */
  voucherIds?: string[];
  adviseIds?: string[];
}

export interface RecordPaymentInput {
  patientId: string;
  clinicBranchId: string;
  treatmentPlanId?: string;
  /**
   * F-101: the slips one payment covers, all the patient's at this branch;
   * the first is the one the receipt opens on. Left out = `treatmentPlanId` alone.
   */
  treatmentPlanIds?: string[];
  /**
   * Every service this one receipt covers — the reference posts a single
   * payment naming them all rather than one payment each.
   */
  treatmentServiceIds?: string[];
  /** Auto lets the server spread `amount`; Manual sends `items`. */
  splitMode?: PaymentSplitMode;
  /** Required when `splitMode` is Manual. */
  items?: PatientPaymentLineDto[];
  kind: PatientPaymentKind;
  method: PaymentMethodKind;
  amount: number;
  staffId: string;
  /** When the money was taken; left out = now. Any day up to today (`PaymentDateInFuture`). */
  paidAt?: string;
  note?: string;
  /** Required when `method` is Banking or EWallet — the account collected into. */
  paymentAccountId?: string;
  /** "Xuất hóa đơn đỏ" — only stored; the e-invoice is issued from another screen (owner 2026-10-12). */
  redInvoiceRequested?: boolean;
  /** Tên trên phiếu and TN giảm of the chosen services (P2910). */
  lineTerms?: PaymentLineTermsDto[];
  /** The voucher picked at payment time; the server checks it, splits it and holds a use. */
  voucherId?: string | null;
}

/** Filters of `GET patient-payments`; the server pages and sorts by `paidAt` desc. */
export interface PatientPaymentListInput {
  patientId: string;
  clinicBranchId: string;
  treatmentPlanId?: string;
  kind?: PatientPaymentKind;
  /** Lists cancelled receipts too, as the Thanh toán tab does (bug list item 28). */
  includeCancelled?: boolean;
  /** Lists "Chưa thanh toán" receipts too; every other reader sees only settled money. */
  includePending?: boolean;
  skipCount?: number;
  maxResultCount?: number;
}

const PLANS = "/v1/app/patient-treatments";

/** `GET {plan}/pdf` — the printable slip; fetched through `downloadFile`. */
export function planPdfUrl(planId: string): string {
  return `${PLANS}/${planId}/pdf`;
}
const PAYMENTS = "/v1/app/patient-payments";

const treatmentApi = {
  plans: (params: {
    patientId?: string;
    clinicBranchId?: string;
    maxResultCount?: number;
    treatingScope?: boolean;
  }): Promise<PagedResult<TreatmentPlanSlipDto>> =>
    api.get<PagedResult<TreatmentPlanSlipDto>>(PLANS, { params }).then((r) => r.data),

  plan: (planId: string): Promise<TreatmentPlanSlipDto> =>
    api.get<TreatmentPlanSlipDto>(`${PLANS}/${planId}`).then((r) => r.data),

  treatingPlan: (planId: string): Promise<TreatmentPlanSlipDto> =>
    api.get<TreatmentPlanSlipDto>(`${PLANS}/${planId}/treating`).then((r) => r.data),

  payments: (params: PatientPaymentListInput): Promise<PagedResult<PatientPaymentDto>> =>
    api.get<PagedResult<PatientPaymentDto>>(PAYMENTS, { params }).then((r) => r.data),

  openPlan: (input: OpenPlanInput): Promise<TreatmentPlanSlipDto> =>
    api.post<TreatmentPlanSlipDto>(PLANS, input).then((r) => r.data),

  deletePlan: (planId: string): Promise<void> =>
    api.delete(`${PLANS}/${planId}`).then(() => undefined),

  addService: (planId: string, input: AddTreatmentServiceInput): Promise<TreatmentPlanSlipDto> =>
    api.post<TreatmentPlanSlipDto>(`${PLANS}/${planId}/services`, input).then((r) => r.data),

  updateService: (
    planId: string,
    lineId: string,
    input: UpdateTreatmentServiceInput,
  ): Promise<TreatmentPlanSlipDto> =>
    api
      .put<TreatmentPlanSlipDto>(`${PLANS}/${planId}/services/${lineId}`, input)
      .then((r) => r.data),

  completeService: (planId: string, lineId: string): Promise<TreatmentPlanSlipDto> =>
    api
      .post<TreatmentPlanSlipDto>(`${PLANS}/${planId}/services/${lineId}/complete`)
      .then((r) => r.data),

  cancelService: (planId: string, lineId: string): Promise<TreatmentPlanSlipDto> =>
    api
      .post<TreatmentPlanSlipDto>(`${PLANS}/${planId}/services/${lineId}/cancel`)
      .then((r) => r.data),

  /** "Khôi phục" — takes a "Hủy dịch vụ" line back to work (R-1230). */
  restoreService: (planId: string, lineId: string): Promise<TreatmentPlanSlipDto> =>
    api
      .post<TreatmentPlanSlipDto>(`${PLANS}/${planId}/services/${lineId}/restore`)
      .then((r) => r.data),

  /** "Xóa" — takes a line still "Đã tạo" off the slip (R-953). */
  deleteService: (planId: string, lineId: string): Promise<TreatmentPlanSlipDto> =>
    api
      .delete<TreatmentPlanSlipDto>(`${PLANS}/${planId}/services/${lineId}`)
      .then((r) => r.data),

  /** "Hủy phiếu Labo": closes every unfinished labo order of the line. */
  cancelServiceLaboOrders: (planId: string, lineId: string): Promise<TreatmentPlanSlipDto> =>
    api
      .post<TreatmentPlanSlipDto>(`${PLANS}/${planId}/services/${lineId}/cancel-labo-orders`)
      .then((r) => r.data),

  convertService: (
    planId: string,
    lineId: string,
    input: ConvertServiceInput,
  ): Promise<TreatmentPlanSlipDto> =>
    api
      .post<TreatmentPlanSlipDto>(`${PLANS}/${planId}/services/${lineId}/convert`, input)
      .then((r) => r.data),

  reorderService: (
    planId: string,
    input: { serviceLineId: string; sortOrder: number },
  ): Promise<TreatmentPlanSlipDto> =>
    api
      .post<TreatmentPlanSlipDto>(`${PLANS}/${planId}/services/reorder`, input)
      .then((r) => r.data),

  debtHistory: (params: {
    patientId: string;
    clinicBranchId?: string;
    skipCount: number;
    maxResultCount: number;
  }): Promise<PagedResult<DebtHistoryEntryDto>> =>
    api
      .get<PagedResult<DebtHistoryEntryDto>>(`${PAYMENTS}/debt-history`, { params })
      .then((r) => r.data),

  account: (patientId: string, clinicBranchId: string): Promise<PatientAccountDto> =>
    api
      .get<PatientAccountDto>(`${PAYMENTS}/account`, { params: { patientId, clinicBranchId } })
      .then((r) => r.data),

  recordPayment: (input: RecordPaymentInput): Promise<PatientPaymentDto> =>
    api.post<PatientPaymentDto>(PAYMENTS, input).then((r) => r.data),

  updatePayment: (id: string, input: UpdatePaymentInput): Promise<PatientPaymentDto> =>
    api.put<PatientPaymentDto>(`${PAYMENTS}/${id}`, input).then((r) => r.data),

  confirmPayment: (id: string): Promise<PatientPaymentDto> =>
    api.put<PatientPaymentDto>(`${PAYMENTS}/${id}/confirm`).then((r) => r.data),

  cancelPayment: (id: string, reason: string): Promise<void> =>
    api.post(`${PAYMENTS}/${id}/cancel`, { reason }).then(() => undefined),
};

/**
 * Body of `PUT patient-payments/{id}`: the whole "Tạo phiếu
 * thanh toán" dialog again, since a pending receipt may change in every figure.
 */
export interface UpdatePaymentInput {
  /** The slips the receipt pays (F-101); empty keeps the ones it pays now. */
  treatmentPlanIds?: string[];
  treatmentServiceIds: string[];
  splitMode: PaymentSplitMode;
  items: PatientPaymentLineDto[];
  method: PaymentMethodKind;
  amount: number;
  note?: string | null;
  paymentAccountId?: string | null;
  redInvoiceRequested?: boolean;
  lineTerms?: PaymentLineTermsDto[];
  /** Null takes the voucher off and gives its use back. */
  voucherId?: string | null;
}

export const treatmentKeys = {
  all: ["patient-treatments"] as const,
  plans: (patientId: string) => [...treatmentKeys.all, "plans", patientId] as const,
  account: (patientId: string) => [...treatmentKeys.all, "account", patientId] as const,
  plan: (planId: string) => [...treatmentKeys.all, "plan", planId] as const,
  /** The "Kế hoạch điều trị" tab's own list, narrowed by Bác sĩ điều trị. */
  treatingPlans: (patientId: string) => [...treatmentKeys.plans(patientId), "treating"] as const,
  treatingPlan: (planId: string) => [...treatmentKeys.plan(planId), "treating"] as const,
  payments: (params: PatientPaymentListInput) =>
    [...treatmentKeys.all, "payments", params] as const,
};

/** One slip with its service lines and payment summary — the plan-detail page. */
export function usePlanSlip(planId: string) {
  return useQuery({
    queryKey: treatmentKeys.plan(planId),
    queryFn: () => treatmentApi.plan(planId),
    enabled: Boolean(planId),
  });
}

/**
 * The slip for its own page. The server refuses one the "Kế hoạch điều trị"
 * tab hides from the user (403, Treatment:0052); that answer stands, so no retry.
 */
export function useTreatingPlanSlip(planId: string) {
  return useQuery({
    queryKey: treatmentKeys.treatingPlan(planId),
    queryFn: () => treatmentApi.treatingPlan(planId),
    enabled: Boolean(planId),
    retry: false,
  });
}

/** The receipts (or refunds, by `kind`) filed against one slip, paged by the server. */
export function usePatientPayments(params: PatientPaymentListInput) {
  return useQuery({
    queryKey: treatmentKeys.payments(params),
    queryFn: () => treatmentApi.payments(params),
    enabled: Boolean(params.patientId),
  });
}

export function useTreatmentPlans(patientId: string, clinicBranchId: string) {
  return useQuery({
    queryKey: treatmentKeys.plans(patientId),
    // Hồ sơ builds its treatment table from this list too, so it asks for as
    // many slips as patient-account does.
    queryFn: () => treatmentApi.plans({ patientId, clinicBranchId, maxResultCount: 100 }),
    enabled: Boolean(patientId),
  });
}

/**
 * The slips the patient record's "Kế hoạch điều trị" tab lists (R-961, BA
 * P2010): without "Tài chính / Kế toán › Chi phí › Xem" only those the
 * signed-in user received (Bác sĩ tiếp nhận); with it every slip, narrowed for
 * a dentist to their part of the Sơ đồ tổ chức; every slip for an admin.
 * Payment, labo and Hồ sơ keep reading {@link useTreatmentPlans}.
 */
export function useTreatingPlans(patientId: string, clinicBranchId: string) {
  return useQuery({
    queryKey: treatmentKeys.treatingPlans(patientId),
    queryFn: () =>
      treatmentApi.plans({ patientId, clinicBranchId, maxResultCount: 100, treatingScope: true }),
    enabled: Boolean(patientId),
  });
}

/** The money rollup — the server keeps it behind payment.read, so pass `enabled` false without it. */
export function usePatientAccount(patientId: string, clinicBranchId: string, enabled = true) {
  return useQuery({
    queryKey: treatmentKeys.account(patientId),
    queryFn: () => treatmentApi.account(patientId, clinicBranchId),
    enabled: enabled && Boolean(patientId),
  });
}

/**
 * Slips, the patient account and the stage panel all read the same money, so any
 * change invalidates the whole treatment namespace as well as the consulting one
 * — the "treatment" entity. Money that moves adds "payment" (reports, Tài chính,
 * CSKH); a write reaching labo orders adds "laboOrder".
 */
function useTreatmentMutation<TVariables, TData>(
  fn: (variables: TVariables) => Promise<TData>,
  also: readonly QueryEntity[] = [],
) {
  return useMutation({
    mutationFn: fn,
    meta: { invalidates: ["treatment", ...also] },
  });
}

export function useOpenTreatmentPlan() {
  // Opening burns a use on each voucher it carries, so the voucher list re-reads.
  return useTreatmentMutation(treatmentApi.openPlan, ["voucher"]);
}

/**
 * "Xoá phiếu điều trị". The server takes the slip's receipts, công đoạn, labo,
 * e-invoices, images, care tasks and prescriptions with it and gives its
 * voucher uses back, so every screen showing one of those re-reads.
 */
export function useDeleteTreatmentPlan() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: treatmentApi.deletePlan,
    meta: {
      invalidates: ["treatment", "treatmentStage", "payment", "eInvoice", "laboOrder", "voucher"],
    },
    // Prescriptions invalidate by hand rather than through an entity.
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["prescriptions"] }),
  });
}

export function useAddServiceLine() {
  return useTreatmentMutation((input: { planId: string; line: AddTreatmentServiceInput }) =>
    treatmentApi.addService(input.planId, input.line),
  );
}

export function useUpdateServiceLine() {
  return useTreatmentMutation(
    (input: { planId: string; lineId: string; line: UpdateTreatmentServiceInput }) =>
      treatmentApi.updateService(input.planId, input.lineId, input.line),
  );
}

export function useCompleteServiceLine() {
  return useTreatmentMutation((input: { planId: string; lineId: string }) =>
    treatmentApi.completeService(input.planId, input.lineId),
  );
}

export function useCancelServiceLine() {
  return useTreatmentMutation((input: { planId: string; lineId: string }) =>
    treatmentApi.cancelService(input.planId, input.lineId),
  );
}

/** "Khôi phục" on a "Hủy dịch vụ" line (R-1230). */
export function useRestoreServiceLine() {
  return useTreatmentMutation((input: { planId: string; lineId: string }) =>
    treatmentApi.restoreService(input.planId, input.lineId),
  );
}

/** "Xóa" on a service line still "Đã tạo" (R-953). */
export function useDeleteServiceLine() {
  return useTreatmentMutation((input: { planId: string; lineId: string }) =>
    treatmentApi.deleteService(input.planId, input.lineId),
  );
}

/** "Lịch sử dư nợ" of one patient, newest first. */
export function usePatientDebtHistory(
  patientId: string,
  clinicBranchId: string | undefined,
  page: { skipCount: number; maxResultCount: number },
) {
  return useQuery({
    queryKey: [...treatmentKeys.all, "debt-history", patientId, clinicBranchId, page],
    queryFn: () => treatmentApi.debtHistory({ patientId, clinicBranchId, ...page }),
    enabled: Boolean(patientId),
  });
}

/** "Hủy phiếu Labo" on the Chuyển đổi dialog — the line's open labo orders. */
export function useCancelServiceLaboOrders() {
  return useTreatmentMutation(
    (input: { planId: string; lineId: string }) =>
      treatmentApi.cancelServiceLaboOrders(input.planId, input.lineId),
    ["laboOrder"],
  );
}

/** "Chuyển đổi dịch vụ" on a service line. */
export function useConvertServiceLine() {
  return useTreatmentMutation(
    (input: { planId: string; lineId: string; body: ConvertServiceInput }) =>
      treatmentApi.convertService(input.planId, input.lineId, input.body),
  );
}

/** Where a dragged service line was dropped — `sortOrder` is 1-based. */
export function useReorderServiceLine() {
  return useTreatmentMutation(
    (input: { planId: string; serviceLineId: string; sortOrder: number }) =>
      treatmentApi.reorderService(input.planId, {
        serviceLineId: input.serviceLineId,
        sortOrder: input.sortOrder,
      }),
  );
}

export function useRecordPayment() {
  return useTreatmentMutation(treatmentApi.recordPayment, ["payment"]);
}

/**
 * "Chỉnh sửa" on a "Chưa thanh toán" row: services, split, amount, channel,
 * account and note. An exported or paid receipt is locked (Billing:0096).
 */
export function useUpdatePayment() {
  return useTreatmentMutation((input: { id: string } & UpdatePaymentInput) => {
    const { id, ...body } = input;
    return treatmentApi.updatePayment(id, body);
  }, ["payment"]);
}

/**
 * ✓ "Xác nhận thanh toán" on a "Đã xuất phiếu thu" row: the receipt turns "Đã
 * thanh toán" as exported — from then on it counts in the debt, revenue and
 * the cash book (P2610).
 */
export function useConfirmPayment() {
  return useTreatmentMutation((id: string) => treatmentApi.confirmPayment(id), ["payment"]);
}

/**
 * "Huỷ" on a receipt row — the movement is taken back off the slip, with a
 * reason; the row stays listed as "Đã hủy" (bug list item 28).
 */
export function useCancelPayment() {
  return useTreatmentMutation(
    (input: { id: string; reason: string }) => treatmentApi.cancelPayment(input.id, input.reason),
    ["payment"],
  );
}
