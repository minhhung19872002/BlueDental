import {
  MEDICAL_RECORD_FORM,
  type MedicalRecordForm,
} from "../../api/medicalRecordApi";

/**
 * "Mục lục bệnh án" — the nine printed forms the reference offers, in its own
 * order and wording, then the clinic's own (mẫu 10), each with the tint and
 * accent it draws the row in.
 *
 * The colours are the clinic's redrawn index (Main.dc.html, R-1345), six of
 * them cycling from purple: row 7 repeats row 1. Each is a [tint, accent, soft]
 * triple — the open row's background, the dot / "+" / open copy's colour, and
 * the rule down the left of the form's copies.
 */
export interface MedicalRecordFormSpec {
  form: MedicalRecordForm;
  /** Position in the index, as the reference numbers them. */
  index: number;
  /**
   * The form's own printed name. Left untranslated on purpose: the forms are
   * Vietnamese medical documents in both languages, and this is also the
   * title a new sheet is saved under.
   */
  label: string;
  /** Background of the open row and of the open copy. */
  tint: string;
  /** The dot, the "+" and the open copy's `Bản NN`. */
  accent: string;
  /** The rule down the left of the form's copies. */
  iconBg: string;
  /**
   * Whether the form has any blanks to type into. All of them do, now that each is
   * drawn from its printed original — "Phiếu Tư Vấn Tổng Quát" carries
   * twenty-three, which the earlier hand-drawn version of it did not.
   */
  fillable: boolean;
  /**
   * Whether a row of this form's table may be added, and whether one may be
   * removed. Three forms carry a table that is really a list — the cost lines
   * and the two treatment logs — and the reference offers `+` on all three but
   * `−` only on the two logs, where a whole printed block can go.
   */
  canAddRows?: boolean;
  canDeleteRows?: boolean;
  /**
   * The date the form is filled in for, shown beside the doctor picker. Five of
   * the nine carry one; the wording is the reference's own — "Ngày tư vấn" on
   * the consent form, "Ngày thực hiện" on the rest. It is the picker's label,
   * not part of the sheet, so it is an i18n key.
   */
  dateLabel?: string;
  /**
   * The blanks that date is printed into. Two of the five have none: there the
   * date only says which day's clinical notes the sheet is about.
   */
  dateFieldKeys?: string[];
  /**
   * Where the paper writes that date as "Ngày … tháng … năm 20…": the three
   * blanks it is split over, the year as its last two digits (mẫu 11).
   */
  datePartKeys?: { day: string; month: string; year: string };
  /**
   * The blanks the doctor picked above the sheet is printed into: the name,
   * and the Chức danh kept on their staff record (clinic, 2026-10-16).
   */
  doctorFieldKeys?: { name: string[]; jobTitle: string[] };
}

export const MEDICAL_RECORD_FORMS: MedicalRecordFormSpec[] = [
  {
    form: MEDICAL_RECORD_FORM.Cover,
    fillable: true,
    index: 1,
    label: "Bìa hồ sơ bệnh án",
    tint: "#f3f1ff",
    accent: "#6d5df5",
    iconBg: "#d6d0fd",
  },
  {
    form: MEDICAL_RECORD_FORM.OutpatientDental,
    fillable: true,
    index: 2,
    label: "Bệnh án ngoại trú Răng Hàm Mặt",
    tint: "#e9f7f4",
    accent: "#13897a",
    iconBg: "#b5e3da",
  },
  {
    form: MEDICAL_RECORD_FORM.Orthodontic,
    fillable: true,
    index: 3,
    label: "Bệnh án chỉnh nha",
    tint: "#fdf1e7",
    accent: "#b85a1c",
    iconBg: "#f3c9a6",
  },
  {
    form: MEDICAL_RECORD_FORM.GeneralConsultation,
    fillable: true,
    dateLabel: "Patient:MedRecord:PerformedDate",
    dateFieldKeys: ["general-consultation.text.14", "consultation.text.4"],
    index: 4,
    label: "Phiếu Tư Vấn Tổng Quát",
    tint: "#edf3fe",
    accent: "#2f6fd6",
    iconBg: "#c3d6f7",
  },
  {
    form: MEDICAL_RECORD_FORM.TreatmentConsent,
    fillable: true,
    canAddRows: true,
    dateLabel: "Patient:MedRecord:ConsultingDate",
    dateFieldKeys: ["consultation.text.4"],
    index: 5,
    label: "Phiếu tư vấn và xác nhận đồng ý điều trị",
    tint: "#fceff5",
    accent: "#b83a78",
    iconBg: "#f0c3da",
  },
  {
    form: MEDICAL_RECORD_FORM.SurgeryConsent,
    fillable: true,
    dateLabel: "Patient:MedRecord:PerformedDate",
    doctorFieldKeys: { name: ["surgery-consent.text.1"], jobTitle: ["surgery-consent.text.2"] },
    index: 6,
    label: "Giấy đồng ý thực hiện phẫu thuật/thủ thuật",
    tint: "#eef7ef",
    accent: "#3b7f45",
    iconBg: "#c4e2c8",
  },
  {
    form: MEDICAL_RECORD_FORM.SurgeryRecord,
    fillable: true,
    index: 7,
    label: "Phiếu phẫu thuật/thủ thuật",
    tint: "#f3f1ff",
    accent: "#6d5df5",
    iconBg: "#d6d0fd",
  },
  {
    form: MEDICAL_RECORD_FORM.TreatmentFollowUp,
    fillable: true,
    canAddRows: true,
    canDeleteRows: true,
    dateLabel: "Patient:MedRecord:PerformedDate",
    index: 8,
    label: "Phiếu theo dõi điều trị",
    tint: "#e9f7f4",
    accent: "#13897a",
    iconBg: "#b5e3da",
  },
  {
    form: MEDICAL_RECORD_FORM.CareSheet,
    fillable: true,
    canAddRows: true,
    canDeleteRows: true,
    dateLabel: "Patient:MedRecord:PerformedDate",
    index: 9,
    label: "Phiếu chăm sóc",
    tint: "#fdf1e7",
    accent: "#b85a1c",
    iconBg: "#f3c9a6",
  },
  {
    // The clinic's own contract and the agreement attached to it (.docx,
    // 2026-10-29); the reference has no tenth form.
    form: MEDICAL_RECORD_FORM.OrthodonticContract,
    fillable: true,
    index: 10,
    label: "Hợp đồng thỏa thuận niềng răng",
    tint: "#edf3fe",
    accent: "#2f6fd6",
    iconBg: "#c3d6f7",
  },
  {
    // The clinic's own paper forms (2026-11-16), named as they are printed;
    // the reference has neither. Mẫu 11 is the one landscape sheet.
    form: MEDICAL_RECORD_FORM.SurgicalSafetyChecklist,
    fillable: true,
    dateLabel: "Patient:MedRecord:PerformedDate",
    datePartKeys: {
      day: "surgical-safety.date.day",
      month: "surgical-safety.date.month",
      year: "surgical-safety.date.year",
    },
    index: 11,
    label: "Bảng kiểm an toàn phẫu thuật",
    tint: "#fceff5",
    accent: "#b83a78",
    iconBg: "#f0c3da",
  },
  {
    form: MEDICAL_RECORD_FORM.SurgicalCountSheet,
    fillable: true,
    index: 12,
    label: "Bảng kiểm đếm gạc, dụng cụ sắc nhọn, dụng cụ",
    tint: "#eef7ef",
    accent: "#3b7f45",
    iconBg: "#c4e2c8",
  },
];

export function formSpecOf(form: MedicalRecordForm): MedicalRecordFormSpec {
  return MEDICAL_RECORD_FORMS.find((item) => item.form === form) ?? MEDICAL_RECORD_FORMS[0];
}

