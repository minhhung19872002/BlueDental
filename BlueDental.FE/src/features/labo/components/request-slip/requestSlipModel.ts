import dayjs, { type Dayjs } from "dayjs";
import {
  LABO_CASE_TYPE,
  type LaboCaseType,
  type LaboOrderDto,
  type LaboShadeZonesDto,
} from "@/features/labo/api/laboApi";
import { LABO_BLOCK_KIND, type LaboBlockKind } from "@/features/labo/api/laboFormTemplateApi";
import { asRichText, richTextForSave, stripHtml } from "@/utils/sanitizeHtml";
import { extraBody, extraFromOrder, extraMissing, type ExtraFormValues } from "./extraFormModel";
import { hidesBlock, hidesRestorations } from "./slipLayout";

/** The six cells of Màu răng, in the order the 2×3 map lays them out (Gần then Xa, Cổ → Rìa cắn). */
export const SHADE_ZONES = [
  "cervicalMesial",
  "cervicalDistal",
  "bodyMesial",
  "bodyDistal",
  "incisalMesial",
  "incisalDistal",
] as const satisfies readonly (keyof LaboShadeZonesDto)[];

export type ShadeZone = (typeof SHADE_ZONES)[number];
export type ShadeValues = Record<ShadeZone, string>;

export interface RequestSlipValues {
  labSlipNo: string;
  caseType: LaboCaseType;
  dentistId: string | undefined;
  /** Nhà cung cấp (P1311): required to send, optional on a draft. */
  supplierId: string | undefined;
  sentDate: Dayjs | null;
  dueDate: Dayjs | null;
  /** FDI, ascending. */
  teeth: number[];
  /**
   * Dịch vụ & vật liệu (P1311): one Dịch vụ, then any of its Vật liệu. The
   * service of saved materials is read off the catalog, so it stays unset here.
   */
  serviceId: string | undefined;
  materialIds: string[];
  shade: ShadeValues;
  finishLineIds: string[];
  /** Kiểu nhịp and Khớp cắn (R-1216): one each, optional, for every tooth. */
  rhythmId: string | undefined;
  biteId: string | undefined;
  notes: string;
  /** Thông tin bổ sung (F-93); null while no Mẫu bổ sung is picked. */
  extra: ExtraFormValues | null;
}

/** What a new order starts from: the known teeth and doctor of the công đoạn it was raised on. */
export interface RequestSlipStart {
  teeth: number[];
  dentistId?: string;
}

/** A new order from a công đoạn or plan line starts on its chart teeth and doctor; a jaw-wide pick names no tooth. */
export function requestSlipStart(
  source: { teeth: string[]; dentistId?: string } | null | undefined,
): RequestSlipStart {
  const teeth = (source?.teeth ?? []).map(Number).filter((fdi) => CHART_POSITION.has(fdi));
  return { teeth: [...new Set(teeth)], dentistId: source?.dentistId };
}

/** Builds a value for every zone without a cast. */
function mapZones<T>(pick: (zone: ShadeZone) => T): Record<ShadeZone, T> {
  return {
    cervicalMesial: pick("cervicalMesial"),
    cervicalDistal: pick("cervicalDistal"),
    bodyMesial: pick("bodyMesial"),
    bodyDistal: pick("bodyDistal"),
    incisalMesial: pick("incisalMesial"),
    incisalDistal: pick("incisalDistal"),
  };
}

const EMPTY_SHADE: ShadeValues = mapZones(() => "");

/**
 * The form's first values. A saved Phiếu yêu cầu reads its spec off the order
 * (R-1355: a slip may name no tooth); an old draft brings only what the new
 * form shares with it (doctor, teeth, dates, note) and is filled in again.
 */
export function requestSlipSeed(
  order: LaboOrderDto | undefined,
  start: RequestSlipStart,
): RequestSlipValues {
  if (!order) {
    return {
      labSlipNo: "",
      caseType: LABO_CASE_TYPE.New,
      dentistId: start.dentistId,
      supplierId: undefined,
      sentDate: dayjs(),
      dueDate: null,
      teeth: [...start.teeth].sort((a, b) => a - b),
      serviceId: undefined,
      materialIds: [],
      shade: { ...EMPTY_SHADE },
      finishLineIds: [],
      rhythmId: undefined,
      biteId: undefined,
      notes: "",
      extra: null,
    };
  }
  const first = order.teeth[0];
  const zones = order.shadeZones ?? {};
  return {
    labSlipNo: order.labSlipNo ?? "",
    caseType: order.caseType ?? LABO_CASE_TYPE.New,
    dentistId: order.dentistId,
    supplierId: order.supplierId ?? undefined,
    sentDate: order.sentAt ? dayjs(order.sentAt) : dayjs(),
    dueDate: order.dueAt ? dayjs(order.dueAt) : null,
    teeth: order.teeth.map((tooth) => tooth.toothNumber).sort((a, b) => a - b),
    // Every material of the slip, each once; a slip from before P1311 may mix Dịch vụ — the picker keeps them until one is chosen.
    serviceId: undefined,
    materialIds: [...new Set((order.restorations ?? []).map((one) => one.materialId))],
    shade: mapZones((zone) => zones[zone] ?? ""),
    finishLineIds: order.finishLineIds ?? [],
    rhythmId: order.rhythmId ?? first?.rhythmId ?? undefined,
    biteId: order.biteId ?? first?.biteId ?? undefined,
    notes: asRichText(order.notes),
    extra: extraFromOrder(order.extraForm),
  };
}

const range = (from: number, to: number) =>
  Array.from({ length: Math.abs(to - from) + 1 }, (_, i) => (from < to ? from + i : from - i));

/** The Chỉ định chart as the Labo slip draws it: 18→11 | 21→28 over 48→41 | 31→38. */
export const CHART_ROWS = [
  [range(18, 11), range(21, 28)],
  [range(48, 41), range(31, 38)],
] as const;

/** The baby teeth the same way: 55→51 | 61→65 over 85→81 | 71→75. */
export const DECIDUOUS_ROWS = [
  [range(55, 51), range(61, 65)],
  [range(85, 81), range(71, 75)],
] as const;

const CHART_POSITION = new Map(
  [...CHART_ROWS, ...DECIDUOUS_ROWS].flat(2).map((fdi, index) => [fdi, index]),
);

/** The teeth in the chart's reading order (R18, R17 … R38, then the baby teeth), as the slip lists them. */
export const chartOrder = (teeth: number[]): number[] =>
  [...teeth].sort((a, b) => (CHART_POSITION.get(a) ?? 99) - (CHART_POSITION.get(b) ?? 99));

export const hasShade = (shade: ShadeValues): boolean =>
  SHADE_ZONES.some((zone) => shade[zone].trim() !== "");

/** True when the picked Mẫu phiếu hides that part of the slip (F-94): it is neither asked for nor sent. */
const hidden = (values: Pick<RequestSlipValues, "extra">, kind: LaboBlockKind): boolean =>
  hidesBlock(values.extra?.blocks, kind);

/** True when Yêu cầu holds a character a reader would see — an emptied editor still writes markup. */
export const hasRequestText = (notes: string): boolean =>
  stripHtml(notes).replace(/&nbsp;/g, " ").trim() !== "";

/**
 * The i18n keys of what «Tạo phiếu Labo» still waits for, in the mock's order.
 * Răng, Dịch vụ / Vật liệu and Màu răng may stay empty since R-1355 (BA);
 * Yêu cầu is asked for instead, unless the Mẫu phiếu hides it.
 */
export function requestSlipErrors(values: RequestSlipValues): string[] {
  const errors: string[] = [];
  if (!values.supplierId) errors.push("Labo:Slip:Err:Supplier");
  if (!values.dentistId) errors.push("Labo:Slip:Err:Dentist");
  if (isDueBad(values)) errors.push("Labo:Slip:Err:Due");
  if (!hidden(values, LABO_BLOCK_KIND.Notes) && !hasRequestText(values.notes))
    errors.push("Labo:Slip:Err:Request");
  if (extraMissing(values.extra)) errors.push("Labo:Slip:Err:Extra");
  return errors;
}

/** Ngày nhận dự kiến missing, or not after Ngày gửi — to the minute, both carry their hour. */
export function isDueBad({
  sentDate,
  dueDate,
}: Pick<RequestSlipValues, "sentDate" | "dueDate">): boolean {
  if (!dueDate) return true;
  return sentDate !== null && !dueDate.isAfter(sentDate, "minute");
}

const stampOf = (date: Dayjs | null) => date?.startOf("minute").toISOString();
const blankToUndefined = (value: string) => value.trim() || undefined;

/** The values as the mutation sends them; empty zones, and the parts the Mẫu phiếu hides, stay out of the request. */
export function requestSlipBody(values: RequestSlipValues) {
  const shown = (kind: LaboBlockKind) => !hidden(values, kind);
  return {
    caseType: values.caseType,
    dentistId: values.dentistId,
    supplierId: values.supplierId,
    teeth: values.teeth,
    quantity: values.teeth.length,
    notes: shown(LABO_BLOCK_KIND.Notes) ? blankToUndefined(richTextForSave(values.notes)) : undefined,
    sentAt: stampOf(values.sentDate),
    dueAt: stampOf(values.dueDate),
    shadeZones: mapZones((zone) => (shown(LABO_BLOCK_KIND.Shade) ? blankToUndefined(values.shade[zone]) : undefined)),
    finishLineIds: shown(LABO_BLOCK_KIND.FinishLine) ? values.finishLineIds : [],
    // Kiểu nhịp and Khớp cắn sit with Đường hoàn tất (R-1216): hidden with it.
    rhythmId: shown(LABO_BLOCK_KIND.FinishLine) ? values.rhythmId : undefined,
    biteId: shown(LABO_BLOCK_KIND.FinishLine) ? values.biteId : undefined,
    restorations: hidesRestorations(values.extra?.blocks)
      ? []
      : values.materialIds.map((materialId) => ({ materialId, onImplant: false })),
    ...extraBody(values.extra),
  };
}
