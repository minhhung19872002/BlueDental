import { useMemo, useState } from "react";
import dayjs from "dayjs";
import {
  PAYMENT_METHOD,
  SPLIT_MODE,
  type PatientPaymentDto,
  type PaymentMethodKind,
  type TreatmentPlanSlipDto,
  type TreatmentServiceDto,
} from "@/features/treatment-management/api/treatmentPlanApi";
import { owing, payableLines } from "./paymentDialogModel";

/** Chia Tiền Tự Động / Chia Tiền Thủ Công. */
export type SplitMode = "auto" | "manual";

export interface PaymentFormState {
  /** The slips the receipt pays (F-101), in the order they were ticked; the first is its primary. */
  slipIds: string[];
  picked: string[];
  mode: SplitMode;
  amount: number | undefined;
  manual: Record<string, number | undefined>;
  method: PaymentMethodKind;
  accountId: string | undefined;
  note: string;
  /** "Xuất hóa đơn đỏ" — only stored on the receipt; issuing happens on another screen. */
  redInvoice: boolean;
  /**
   * Ngày thanh toán, "YYYY-MM-DD": today or any day before it, so money taken
   * earlier can be entered afterwards (owner 2026-10-14). A reopened receipt
   * shows the day it was written; only a new one sends this.
   */
  paidOn: string;
}

export const ISO_DAY = "YYYY-MM-DD";

export interface PaymentFieldOptions {
  open: boolean;
  /** The slip the dialog was opened from, if any. */
  initialSlipId: string | null;
  focusServiceId: string | null;
  revision: PatientPaymentDto | null;
  /** The patient's slips; the chosen ones are read from here so their money is current. */
  slips: TreatmentPlanSlipDto[];
  /** Used until the list arrives. */
  fallbackSlip: TreatmentPlanSlipDto | null;
}

/** The slips a reopened receipt pays — every one it names, else its primary. */
function slipIdsOf(revision: PatientPaymentDto, initialSlipId: string | null): string[] {
  if (revision.treatmentPlans.length > 0) return revision.treatmentPlans.map((plan) => plan.id);
  const primary = revision.treatmentPlanId ?? initialSlipId;
  return primary ? [primary] : [];
}

function initialState({
  initialSlipId,
  focusServiceId,
  revision,
}: PaymentFieldOptions): PaymentFormState {
  if (revision) {
    // The receipt as it was written; a pending one counts nowhere, so every
    // line's Còn nợ is still the whole of what it owes.
    return {
      slipIds: slipIdsOf(revision, initialSlipId),
      picked: revision.lines.map((line) => line.treatmentServiceId),
      mode: revision.splitMode === SPLIT_MODE.Manual ? "manual" : "auto",
      amount: revision.amount,
      manual: Object.fromEntries(
        revision.lines.map((line) => [line.treatmentServiceId, line.amount]),
      ),
      method: revision.method,
      accountId: revision.paymentAccountId ?? undefined,
      note: revision.note ?? "",
      redInvoice: revision.redInvoiceRequested,
      paidOn: dayjs(revision.creationTime).format(ISO_DAY),
    };
  }
  return {
    slipIds: initialSlipId ? [initialSlipId] : [],
    picked: focusServiceId ? [focusServiceId] : [],
    mode: "auto",
    amount: undefined,
    manual: {},
    method: PAYMENT_METHOD.Cash,
    accountId: undefined,
    note: "",
    redInvoice: false,
    paidOn: dayjs().format(ISO_DAY),
  };
}

/**
 * What the cashier has typed and ticked. The form starts over each time the
 * dialog opens, from the row it was opened on.
 */
export function usePaymentFields(options: PaymentFieldOptions) {
  const { open, slips, fallbackSlip, revision } = options;
  const [form, setForm] = useState(() => initialState(options));
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setForm(initialState(options));
  }

  const update = (patch: Partial<PaymentFormState>) =>
    setForm((current) => ({ ...current, ...patch }));

  const groups = useMemo(
    () => groupsOf(form.slipIds, slips, fallbackSlip, revision),
    [form.slipIds, slips, fallbackSlip, revision],
  );
  const lines = groups.flatMap((group) => group.lines);
  const chosen = lines.filter((line) => form.picked.includes(line.id));

  return {
    form,
    update,
    /** The chosen slips, each with the services the dialog can collect on. */
    groups,
    lines,
    chosen,
    /** The slips the receipt is written for: those with a ticked service, in the order they were ticked. */
    paidSlipIds: groups
      .filter((group) => group.lines.some((line) => form.picked.includes(line.id)))
      .map((group) => group.slip.id),
    /**
     * Ticking slips ticks the services they still owe; unticking takes their
     * services off with what was typed for them. The amount starts over.
     */
    toggleSlips: (toggled: TreatmentPlanSlipDto[], on: boolean) =>
      setForm((current) => toggleSlipsIn(current, toggled, on)),
    chooseMethod: (method: PaymentMethodKind) => update({ method, accountId: undefined }),
    pick: (id: string, on: boolean) =>
      setForm((current) => ({
        ...current,
        picked: on ? [...current.picked, id] : current.picked.filter((x) => x !== id),
      })),
    /** Ticks or unticks every service in `among` — all chosen slips' when left out. */
    pickAll: (on: boolean, among: TreatmentServiceDto[] = lines) =>
      setForm((current) => {
        const ids = new Set(among.map((line) => line.id));
        const rest = current.picked.filter((id) => !ids.has(id));
        return { ...current, picked: on ? [...rest, ...ids] : rest };
      }),
  };
}

/** One chosen slip and its services the dialog can collect on. */
export interface SlipGroup {
  slip: TreatmentPlanSlipDto;
  lines: TreatmentServiceDto[];
}

function groupsOf(
  slipIds: string[],
  slips: TreatmentPlanSlipDto[],
  fallbackSlip: TreatmentPlanSlipDto | null,
  revision: PatientPaymentDto | null,
): SlipGroup[] {
  return slipIds
    .map(
      (id) =>
        slips.find((item) => item.id === id) ?? (fallbackSlip?.id === id ? fallbackSlip : null),
    )
    .filter((slip): slip is TreatmentPlanSlipDto => slip !== null)
    .map((slip) => ({ slip, lines: payableLines(slip, revision) }));
}

function toggleSlipsIn(
  current: PaymentFormState,
  toggled: TreatmentPlanSlipDto[],
  on: boolean,
): PaymentFormState {
  const ids = new Set(toggled.map((slip) => slip.id));
  if (on) {
    const added = toggled.filter((slip) => !current.slipIds.includes(slip.id));
    const owed = added.flatMap((slip) => slip.services.filter(owing).map((line) => line.id));
    return {
      ...current,
      slipIds: [...current.slipIds, ...added.map((slip) => slip.id)],
      picked: [...new Set([...current.picked, ...owed])],
      amount: undefined,
    };
  }
  const dropped = new Set(toggled.flatMap((slip) => slip.services.map((line) => line.id)));
  return {
    ...current,
    slipIds: current.slipIds.filter((id) => !ids.has(id)),
    picked: current.picked.filter((id) => !dropped.has(id)),
    manual: Object.fromEntries(Object.entries(current.manual).filter(([id]) => !dropped.has(id))),
    amount: undefined,
  };
}

export type PaymentFields = ReturnType<typeof usePaymentFields>;
