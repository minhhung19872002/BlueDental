import dayjs from "dayjs";
import type {
  VoucherDiscountBasis,
  VoucherDiscountType,
  VoucherScopeTarget,
} from "../api/voucherApi";

export interface VoucherFormValues {
  prefix?: string;
  code?: string;
  name: string;
  description?: string;
  discountType: VoucherDiscountType;
  discountValue: number;
  maxDiscountAmount?: number | null;
  scopeTarget: VoucherScopeTarget;
  /** "Cơ sở tính giảm giá" (F-101): what the % is taken of at payment time. */
  discountBasis: VoucherDiscountBasis;
  targetIds: string[];
  minOrderValue?: number | null;
  startDate: dayjs.Dayjs;
  /** Empty once "Không giới hạn" (noEndDate) is ticked. */
  endDate: dayjs.Dayjs | null;
  /** "Không giới hạn" next to Ngày hết hạn (R-1279): the voucher has no end date. */
  noEndDate: boolean;
  usageLimit?: number | null;
  /** "Không giới hạn" under the max-uses field (R-1279): no use limit. */
  unlimitedUsage: boolean;
  perCustomerLimit?: number | null;
  isExclusive: boolean;
  customerTargets: string[];
  isDaysOfWeekLimited: boolean;
  daysOfWeek: number[];
  displayOnNfcDental: boolean;
  /** Batch tab only: how many codes to create at once. */
  batchCount?: number;
  /** Batch tab only: the code of the card being configured individually. */
  batchCode?: string;
}

/**
 * The part of the form every voucher of a batch carries as its own
 * configuration. Code and name live on the card itself.
 */
export type VoucherBatchItemValues = Omit<
  VoucherFormValues,
  "prefix" | "code" | "name" | "batchCount" | "batchCode"
>;

export const VOUCHER_FORM_DEFAULTS: VoucherFormValues = {
  prefix: "",
  code: "",
  name: "",
  description: "",
  discountType: "percentage",
  discountValue: 10,
  maxDiscountAmount: null,
  scopeTarget: "service",
  discountBasis: "total_value",
  targetIds: [],
  minOrderValue: null,
  startDate: dayjs(),
  endDate: dayjs().add(30, "day"),
  noEndDate: false,
  usageLimit: null,
  unlimitedUsage: false,
  perCustomerLimit: null,
  isExclusive: false,
  customerTargets: ["new", "returning"],
  isDaysOfWeekLimited: false,
  daysOfWeek: [],
  displayOnNfcDental: true,
  batchCount: 1,
  batchCode: "",
};

export function pickBatchItemValues(v: VoucherFormValues): VoucherBatchItemValues {
  return {
    description: v.description,
    discountType: v.discountType,
    discountValue: v.discountValue,
    maxDiscountAmount: v.maxDiscountAmount,
    scopeTarget: v.scopeTarget,
    discountBasis: v.discountBasis,
    targetIds: v.targetIds,
    minOrderValue: v.minOrderValue,
    startDate: v.startDate,
    endDate: v.endDate,
    noEndDate: v.noEndDate,
    usageLimit: v.usageLimit,
    unlimitedUsage: v.unlimitedUsage,
    perCustomerLimit: v.perCustomerLimit,
    isExclusive: v.isExclusive,
    customerTargets: v.customerTargets,
    isDaysOfWeekLimited: v.isDaysOfWeekLimited,
    daysOfWeek: v.daysOfWeek,
    displayOnNfcDental: v.displayOnNfcDental,
  };
}
