import { useMemo } from "react";
import {
  PAYMENT_KIND,
  usePatientPayments,
  type PatientPaymentDto,
  type TreatmentPlanSlipDto,
} from "@/features/treatment-management/api/treatmentPlanApi";
import { earlierReceipts, isLive, roundsOfLine, type EarlierRound } from "./paymentRounds";

interface Options {
  open: boolean;
  patientId: string;
  branchId: string;
  /** The chosen slips (F-101). */
  slips: TreatmentPlanSlipDto[];
  revision: PatientPaymentDto | null;
}

/** Whether the receipt pays any of `slipIds` — one receipt may pay several slips (F-101). */
function paysAny(receipt: PatientPaymentDto, slipIds: Set<string>): boolean {
  if (receipt.treatmentPlans.some((plan) => slipIds.has(plan.id))) return true;
  return receipt.treatmentPlanId !== null && slipIds.has(receipt.treatmentPlanId);
}

/**
 * The chosen slips' đợt so far (P2910): every receipt still standing on them,
 * "Chưa thanh toán" ones included — each is a đợt and takes a number, though
 * only a paid one moves money. The patient's receipts are read once and
 * those paying a chosen slip kept, so ticking another slip asks for nothing new.
 */
export function usePaymentRounds({ open, patientId, branchId, slips, revision }: Options) {
  const query = usePatientPayments({
    patientId: open && slips.length > 0 ? patientId : "",
    clinicBranchId: branchId,
    kind: PAYMENT_KIND.Payment,
    includePending: true,
    maxResultCount: 1000,
  });
  const slipIds = useMemo(() => new Set(slips.map((slip) => slip.id)), [slips]);
  const receipts = useMemo(
    () => (query.data?.items ?? []).filter((receipt) => paysAny(receipt, slipIds)),
    [query.data, slipIds],
  );
  const earlier = useMemo(() => earlierReceipts(receipts, revision), [receipts, revision]);

  /**
   * The vouchers already on the chosen slips — the doctor's and those of
   * their other live receipts. An exclusive voucher cannot join any of them.
   */
  const alongside = useMemo(() => {
    const onReceipts = receipts
      .filter((receipt) => isLive(receipt) && receipt.id !== revision?.id && receipt.voucherId)
      .map((receipt) => receipt.voucherId ?? "");
    const onSlips = slips.flatMap((slip) =>
      slip.appliedVouchers.map((applied) => applied.voucherId),
    );
    return [...new Set([...onSlips, ...onReceipts])];
  }, [receipts, revision, slips]);

  const historyOf = (lineId: string): EarlierRound[] => roundsOfLine(earlier, lineId);
  return {
    alongside,
    historyOf,
    /** This đợt's number on the line: one past the receipts before it. */
    roundOf: (lineId: string) => historyOf(lineId).length + 1,
  };
}

export type PaymentRounds = ReturnType<typeof usePaymentRounds>;
