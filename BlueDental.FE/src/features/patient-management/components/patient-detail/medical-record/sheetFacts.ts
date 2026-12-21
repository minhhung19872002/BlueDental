import dayjs from "dayjs";
import type {
  SheetFactsDto,
  SheetFactsServiceDto,
  SheetFactsVisitDto,
} from "../../../api/medicalRecordSetApi";
import { noteLines } from "../stage/stageNoteLines";
import type { FieldValues } from "./fieldValues";
import { costRowFieldIds } from "./rowEditing";

/**
 * What the sheets of a bộ hồ sơ print about its treatment slips — the clinic's
 * mapping in save/P1810.drawio (2026-10-18), blank by blank.
 *
 * "MS" is not one of them: it is the form's own code (`FORM_CODE_VALUES`).
 */

/** How the caller names a set of teeth: "16, 17", or "Hàm trên" for a whole jaw. */
export type TeethLabel = (toothCodes: readonly number[]) => string;

/** Formats the sheets print in, given as they are so this stays a pure mapping. */
export interface SheetFactFormats {
  teeth: TeethLabel;
  /** "1.200.000". */
  money: (amount: number) => string;
  /** "Một triệu hai trăm nghìn đồng". */
  moneyWords: (amount: number) => string;
  /** Breaks mẫu 5's Chẩn đoán into the full-width lines of the form. */
  consentLines: (text: string) => string[];
}

/** Mẫu 5, II. Chẩn đoán: the two printed lines, then lines added under the second. */
const CONSENT_DIAGNOSIS_LINES = ["consultation.text.5", "consultation.text.6"];

/** Bệnh án chỉnh nha, IX. Kế hoạch điều trị: the seven lines under "Loại mắc cài". */
const ORTHODONTIC_PLAN_LINES = Array.from({ length: 7 }, (_, at) => `orthodontic.text.${105 + at}`);

const TRACKING_ROW = (row: number, cell: string) => `treatment-tracking.page-1.row-${row}.${cell}`;

function put(values: FieldValues, key: string, value: string | null | undefined) {
  const trimmed = value?.trim();
  if (trimmed) values[key] = trimmed;
}

const distinct = (items: readonly (string | null | undefined)[]) =>
  [...new Set(items.map((item) => item?.trim()).filter((item): item is string => Boolean(item)))];

/** "K12.2 - Viêm mô tế bào và áp xe miệng", or the name alone when Danh mục gives no code. */
function diagnosisLabel(item: { diagnosisCode: string | null; diagnosisName: string | null }): string {
  return [item.diagnosisCode, item.diagnosisName].map((part) => part?.trim()).filter(Boolean).join(" - ");
}

/** "Răng 16, 17 - Chữa tủy răng cối 2 ống tủy" — the drawio's "{Răng} - {dịch vụ}". */
function serviceLine(service: SheetFactsServiceDto, teeth: TeethLabel): string {
  const label = service.toothCodes.length ? teeth(service.toothCodes) : "";
  if (!label) return service.serviceName;
  const named = /^\d/.test(label) ? `Răng ${label}` : label;
  return `${named} - ${service.serviceName}`;
}

/** "DD", "MM" and the year's last two digits — the blanks printed after "/20". */
function dayParts(day: string | null): [string, string, string] | null {
  if (!day) return null;
  const parsed = dayjs(day);
  return parsed.isValid() ? [parsed.format("DD"), parsed.format("MM"), parsed.format("YY")] : null;
}

function putDay(values: FieldValues, keys: readonly [string, string, string], day: string | null) {
  const parts = dayParts(day);
  if (!parts) return;
  keys.forEach((key, at) => put(values, key, parts[at]));
}

/**
 * Lines into a form's printed blanks, one each; past the last, lines added
 * under it, as Enter adds them (`custom.line.<anchor>.<n>`).
 */
function putLines(values: FieldValues, printed: readonly string[], lines: readonly string[]) {
  lines.forEach((line, at) => {
    const blank = printed[at];
    if (blank) put(values, blank, line);
    // Even empty: an added line exists only while it has a value.
    else values[`custom.line.${printed.at(-1)}.${at - printed.length + 1}`] = line;
  });
}

/** Bìa hồ sơ bệnh án. */
function coverValues(facts: SheetFactsDto, values: FieldValues) {
  put(values, "cover.text.1", facts.storageCode);
  // "NĂM 20__": the slip's year, after the printed "20".
  if (facts.year) put(values, "cover.year", String(facts.year % 100).padStart(2, "0"));
  putDay(values, ["cover.text.2", "cover.text.3", "cover.text.4"], facts.treatmentStartDate);
  // Shown only once every service on every slip is finished.
  putDay(values, ["cover.text.5", "cover.text.6", "cover.text.7"], facts.treatmentEndDate);
}

/** Bệnh án ngoại trú, "12. Đến khám bệnh lúc … giờ … phút ngày … tháng … năm …". */
const OUTPATIENT_ARRIVAL = [
  ["outpatient-dental.text.14", "HH"],
  ["outpatient-dental.text.15", "mm"],
  ["outpatient-dental.text.16", "DD"],
  ["outpatient-dental.text.17", "MM"],
  ["outpatient-dental.text.18", "YYYY"],
] as const;

/** "12. Đến khám bệnh lúc": when the doctor pressed "Mời lên" (clinic, 2026-11-09). */
function outpatientArrivalValues(facts: SheetFactsDto, values: FieldValues) {
  if (!facts.invitedAt) return;
  const invited = dayjs(facts.invitedAt);
  if (!invited.isValid()) return;
  OUTPATIENT_ARRIVAL.forEach(([key, format]) => put(values, key, invited.format(format)));
}

/** The numbers at the top right of Bệnh án ngoại trú, chỉnh nha and Phiếu theo dõi điều trị. */
function numberValues(facts: SheetFactsDto, values: FieldValues) {
  put(values, "outpatient-dental.text.1", facts.outpatientNumber);
  put(values, "outpatient-dental.text.2", facts.storageCode);
  put(values, "orthodontic.text.1", facts.outpatientNumber);
  put(values, "treatment-tracking.page-1.sheet-number", facts.storageCode);
  put(values, "treatment-tracking.page-1.patient.code", facts.outpatientNumber);
}

/**
 * Every service of every slip, one a line, slip by slip and straight on — no
 * slip name above them, no blank line between slips (owner, 2026-11-01, R-1094).
 */
function planLines(facts: SheetFactsDto, teeth: TeethLabel): string[] {
  return facts.plans.flatMap((plan) =>
    facts.services
      .filter((service) => service.treatmentPlanId === plan.treatmentPlanId)
      .map((service) => serviceLine(service, teeth)),
  );
}

/**
 * Bệnh án chỉnh nha, IX; past the seven printed lines the sheet grows lines of
 * its own. The name under BÁC SĨ at the foot is the oldest slip's doctor, by
 * Danh xưng (clinic, 2026-11-10, R-1197) — with no slip it stays the clinic's
 * default (SHEET_DEFAULT_VALUES).
 */
function orthodonticValues(facts: SheetFactsDto, values: FieldValues, teeth: TeethLabel) {
  putLines(values, ORTHODONTIC_PLAN_LINES, planLines(facts, teeth));
  put(values, "orthodontic.text.112", facts.plans[0]?.dentistName);
}

/**
 * Phiếu Tư Vấn Tổng Quát: "Chúng tôi là: 1. Bác sĩ … Chức vụ …" — the doctor
 * of the oldest slip only, with the Chức vụ of their staff record (not the
 * Danh xưng). Line 2 is left for the pen (owner, 2026-10-19).
 */
function generalConsultationValues(facts: SheetFactsDto, values: FieldValues) {
  const [first] = facts.plans;
  put(values, "general-consultation.text.6", first?.dentistName);
  put(values, "general-consultation.text.7", first?.dentistPosition);
}

/**
 * Giấy đồng ý thực hiện phẫu thuật/thủ thuật (mẫu 6), I. BÁC SỸ PHẪU
 * THUẬT/THỦ THUẬT — the oldest slip's doctor, as on mẫu 3, 4 and 5 (BA
 * 2026-12-21, R-1393): "Tôi tên là" their name without the degrees in front
 * ("BS.CKII. BÙI VĂN TỚI" → "BÙI VĂN TỚI"), "Chức danh" their Chức danh, and
 * under "PHẪU THUẬT VIÊN (Ký, ghi rõ họ tên)" their Danh xưng in full.
 */
function surgeryConsentValues(facts: SheetFactsDto, values: FieldValues) {
  const [first] = facts.plans;
  put(values, "surgery-consent.text.1", first?.dentistPlainName);
  put(values, "surgery-consent.text.2", first?.dentistProfessionalTitle);
  put(values, "surgery-consent.text.16", first?.dentistName);
}

/**
 * The services a mẫu 5 copy is about, in the set's order: those its "Dịch vụ của
 * phiếu" picked, or — on a copy never picked (`null`, made before R-1326) —
 * every service of the set, as it always printed.
 */
export function consentServicesOf(
  facts: SheetFactsDto,
  serviceIds: readonly string[] | null,
): SheetFactsServiceDto[] {
  if (serviceIds === null) return facts.services;
  const picked = new Set(serviceIds);
  return facts.services.filter((service) => picked.has(service.id));
}

/**
 * Phiếu tư vấn và xác nhận đồng ý điều trị — one copy of it. Each copy prints
 * only its own services (Bản 01 the braces package, Bản 02 a later service:
 * the clinic, 2026-11-26, R-1326), and its doctors and Chẩn đoán follow them.
 */
export function treatmentConsentFieldValues(
  facts: SheetFactsDto | undefined,
  serviceIds: readonly string[] | null,
  formats: SheetFactFormats,
): FieldValues {
  const values: FieldValues = {};
  if (!facts) return values;

  const services = consentServicesOf(facts, serviceIds);
  // The oldest slip of the copy's: on an unpicked copy the set's oldest, as before.
  const firstPlan =
    serviceIds === null
      ? facts.plans[0]
      : facts.plans.find((plan) => services.some((service) => service.treatmentPlanId === plan.treatmentPlanId));

  // Bác sĩ tư vấn and Ngày tư vấn (owner, 2026-10-19): the oldest slip, and of
  // the consulting lines it was opened from, the oldest — its Nhân sự tư vấn 1 and day.
  const consulted = services
    .filter((service) => service.treatmentPlanId === firstPlan?.treatmentPlanId && service.consultedAt)
    .sort((a, b) => (a.consultedAt ?? "").localeCompare(b.consultedAt ?? ""))[0];
  if (consulted) {
    put(values, "consultation.text.3", consulted.consultantName);
    // …and the name under VI's "BÁC SĨ TƯ VẤN (ký, ghi rõ họ tên)".
    put(values, "consultation.text.52", consulted.consultantName);
    put(values, "consultation.text.4", dayjs(consulted.consultedAt).format("DD/MM/YYYY"));
  }

  // II. Chẩn đoán as one long run: what does not fit a line goes on to the
  // next dotted line, and past the two printed ones the sheet grows lines.
  const diagnoses = services.map((service) => {
    const label = diagnosisLabel(service);
    if (!label) return "";
    const teeth = service.toothCodes.length ? formats.teeth(service.toothCodes) : "";
    return teeth ? `${teeth} - ${label}` : label;
  });
  putLines(values, CONSENT_DIAGNOSIS_LINES, formats.consentLines(distinct(diagnoses).join("; ")));

  // "1. Bác sĩ điều trị", VII's "Tôi đã được Bác sĩ …" (printed bold) and the
  // name under VII's "BÁC SĨ ĐIỀU TRỊ": the oldest slip's doctor only (owner, 2026-10-19).
  const dentist = firstPlan?.dentistName;
  put(values, "consultation.text.8", dentist);
  put(values, "consultation.text.53", dentist);
  put(values, "consultation.text.57", dentist);

  // IV. Chi phí điều trị: one service a row, then Tổng and the sum in words.
  services.forEach((service, at) => {
    const [serial, content, amount] = costRowFieldIds(at + 1);
    put(values, serial, String(at + 1));
    put(values, content, serviceLine(service, formats.teeth));
    put(values, amount, formats.money(service.amount));
  });
  if (services.length > 0) {
    const total = services.reduce((sum, service) => sum + service.amount, 0);
    put(values, "consultation.text.46", formats.money(total));
    put(values, "consultation.text.47", formats.moneyWords(total));
  }
  return values;
}

/**
 * Phiếu theo dõi điều trị: every công đoạn of every slip, oldest first.
 *
 * A day is one block (drawio, P1810): its time is printed once, on its first
 * row; each diagnosis worked that day is a row of its own, with what was done
 * for it beside it — a line per tooth.
 */
function treatmentTrackingValues(facts: SheetFactsDto, values: FieldValues, teeth: TeethLabel) {
  const days = new Map<string, SheetFactsVisitDto[]>();
  for (const visit of facts.visits) {
    days.set(visit.treatmentDate, [...(days.get(visit.treatmentDate) ?? []), visit]);
  }

  let row = 0;
  for (const [day, visits] of days) {
    const byDiagnosis = new Map<string, SheetFactsVisitDto[]>();
    for (const visit of visits) {
      const key = diagnosisLabel(visit);
      byDiagnosis.set(key, [...(byDiagnosis.get(key) ?? []), visit]);
    }

    // Ngày, giờ: when the first công đoạn of every service worked that day was
    // written (owner, 2026-10-19) — printed once, on the day's first row.
    const firstWorked = visits.reduce((first, visit) => (visit.recordedAt < first.recordedAt ? visit : first));
    const when = `${dayjs(day).format("DD/MM/YYYY")} ${dayjs(firstWorked.recordedAt).format("HH:mm")}`;

    let firstOfDay = true;
    for (const [diagnosis, worked] of byDiagnosis) {
      row += 1;
      if (firstOfDay) {
        put(values, TRACKING_ROW(row, "date-time"), when);
        firstOfDay = false;
      }
      put(values, TRACKING_ROW(row, "diagnosis-progress"), diagnosis);
      put(values, TRACKING_ROW(row, "treatment-detail"), treatmentDetail(worked, teeth));
    }
  }
}

/**
 * "- Răng 16 - Lấy tủy", one line per công đoạn, service by service, each
 * opening with "-" (owner, 2026-10-19). No "Dịch vụ: …" line heads them any
 * more (clinic, 2026-12-01: "không cần fill cái dòng dịch vụ, giữ mấy cái -
 * là được"). A line that only runs on past the cell's width takes no "-".
 */
function treatmentDetail(visits: readonly SheetFactsVisitDto[], teeth: TeethLabel): string {
  const byService = new Map<string, SheetFactsVisitDto[]>();
  for (const visit of visits) {
    byService.set(visit.serviceName, [...(byService.get(visit.serviceName) ?? []), visit]);
  }

  const lines: string[] = [];
  for (const worked of byService.values()) {
    for (const visit of worked) {
      const label = visit.toothCodes.length ? teeth(visit.toothCodes) : "";
      const tooth = label && /^\d/.test(label) ? `Răng ${label}` : label;
      // Nội dung điều trị is written as a bulleted list now (R-983); on the
      // sheet its points read on one line, "Răng 16 - Chữa tủy, cạo vôi răng".
      const content = noteLines(visit.content).join(", ");
      const line = [tooth, content].filter(Boolean).join(" - ");
      if (line) lines.push(`- ${line}`);
    }
  }
  return lines.join("\n");
}

/**
 * Every blank the set's slips answer that is the same on every sheet, across
 * the forms. Mẫu 5 is not among them: each of its copies prints its own
 * services — see `treatmentConsentFieldValues`.
 */
export function sheetFactFieldValues(facts: SheetFactsDto | undefined, formats: SheetFactFormats): FieldValues {
  const values: FieldValues = {};
  if (!facts) return values;

  coverValues(facts, values);
  numberValues(facts, values);
  outpatientArrivalValues(facts, values);
  orthodonticValues(facts, values, formats.teeth);
  generalConsultationValues(facts, values);
  surgeryConsentValues(facts, values);
  treatmentTrackingValues(facts, values, formats.teeth);
  // Hợp đồng thỏa thuận niềng răng (mẫu 10) takes nothing from the slips: it
  // is for braces alone, and the slips carry every other service too — its
  // Kế hoạch điều trị and II. Chi phí are written by hand (BA, 2026-11-26, R-1324).
  return values;
}
