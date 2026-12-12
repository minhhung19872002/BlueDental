import { TOOTH_SURFACES, jawLabel, surfaceLabel, wholeJawOf, type ToothSurface } from "@/components/ToothChart";
import { api } from "@/lib/axios";
import type { PagedResult } from "@/types";

/** Matches BlueDental.TreatmentManagement.PatientDiagnosisStatus */
export const DIAGNOSIS_STATUS = {
  Created: 1,
  InProgress: 2,
  Treated: 3,
  Cancelled: 4,
} as const;
export type PatientDiagnosisStatus = (typeof DIAGNOSIS_STATUS)[keyof typeof DIAGNOSIS_STATUS];

/** Matches BlueDental.TreatmentManagement.PatientAdviseStatus */
export const ADVISE_STATUS = {
  Created: 1,
  Accepted: 2,
  Converted: 3,
  Rejected: 4,
  Cancelled: 5,
} as const;
export type PatientAdviseStatus = (typeof ADVISE_STATUS)[keyof typeof ADVISE_STATUS];

/** Matches BlueDental.TreatmentManagement.DiscountType */
export const DISCOUNT_TYPE = {
  None: 0,
  Money: 1,
  Percentage: 2,
} as const;
export type DiscountType = (typeof DISCOUNT_TYPE)[keyof typeof DISCOUNT_TYPE];

/**
 * One tooth plus the surfaces involved — the reference's dental chart primitive.
 */
export interface ToothSelectionDto {
  toothCode: number;
  selected: boolean;
  top: boolean;
  right: boolean;
  bottom: boolean;
  left: boolean;
  center: boolean;
}

export interface PatientDiagnosisDto {
  id: string;
  patientId: string;
  clinicBranchId: string;
  diagnosisId: string;
  staffId: string;
  secondStaffId: string | null;
  code: string;
  note: string | null;
  /**
   * "I. TƯ VẤN CHẨN ĐOÁN" of the printed sheet, HTML. Null until someone words
   * it, at which point the print dialog falls back to the standard wording.
   */
  contentDiagnosis: string | null;
  status: PatientDiagnosisStatus;
  hasTreatmentService: boolean;
  teeth: ToothSelectionDto[];
  diagnosisName: string | null;
  staffName: string | null;
  secondStaffName: string | null;
  /** Chức danh of the doctors above — what printed sheets name them by. */
  staffJobTitle: string | null;
  secondStaffJobTitle: string | null;
  creationTime: string;
}

export interface PatientAdviseDto {
  id: string;
  patientId: string;
  clinicBranchId: string;
  serviceId: string;
  /** The service's Danh mục group — a "Theo dịch vụ" voucher may name it (R-949). */
  serviceGroupId: string | null;
  /** Null on a line raised straight off a service, with no chẩn đoán filed. */
  diagnosisId: string | null;
  patientDiagnosisId: string | null;
  treatmentPlanId: string | null;
  adviseGroupId: string | null;
  staffId: string;
  secondStaffId: string | null;
  code: string;
  note: string | null;
  originalPrice: number;
  price: number;
  quantity: number;
  discountType: DiscountType;
  discountValue: number;
  voucherDiscountAmount: number | null;
  status: PatientAdviseStatus;
  sortOrder: number;
  teeth: ToothSelectionDto[];
  imageIds: string[];
  grossAmount: number;
  discountAmount: number;
  effectiveAmount: number;
  /**
   * "Ưu đãi khi thanh toán" (P2910): what paid receipts let off the slip lines
   * this advice became, VAT included. The list's rows only; 0 elsewhere.
   */
  paymentReliefAmount?: number;
  /** The service as the line was consulted (R-1385): name, ĐVT and code. */
  serviceName: string | null;
  serviceUnit: string | null;
  serviceCode: string | null;
  staffName: string | null;
  secondStaffName: string | null;
  /** Chức danh of the doctors above — what printed sheets name them by. */
  staffJobTitle: string | null;
  secondStaffJobTitle: string | null;
  diagnosisName: string | null;
  /** The doctors on the chẩn đoán this line was raised from, not the advisor. */
  diagnosisStaffId: string | null;
  diagnosisSecondStaffId: string | null;
  diagnosisStaffName: string | null;
  diagnosisSecondStaffName: string | null;
  creationTime: string;
}

export interface PatientAdviseSummaryDto {
  totalCount: number;
  acceptedCount: number;
  convertedCount: number;
  totalGrossAmount: number;
  totalDiscountAmount: number;
  totalEffectiveAmount: number;
}

export interface AdviseGroupDto {
  id: string;
  patientId: string;
  clinicBranchId: string;
  name: string;
  description: string | null;
  sortOrder: number;
  adviseCount: number;
  totalEffectiveAmount: number;
}

export interface CreatePatientDiagnosisDto {
  patientId: string;
  clinicBranchId: string;
  diagnosisId: string;
  staffId: string;
  secondStaffId?: string;
  note?: string;
  teeth: ToothSelectionDto[];
}

/**
 * PUT body of `patient-advises/{id}`: pricing, discount, group and order.
 * The note rides along for the day the backend reads it (it does not yet).
 */
export interface UpdatePatientAdviseDto {
  price: number;
  quantity: number;
  discountType: DiscountType;
  discountValue: number;
  adviseGroupId?: string;
  sortOrder: number;
  note?: string;
}

/** What "Cập nhật" on the "In chẩn đoán" sheet saves. */
export interface UpdateDiagnosisPrintContentDto {
  contentDiagnosis: string | null;
  note: string | null;
}

/**
 * PUT body of `patient-advises/reorder`: one row and the position it takes on
 * Phiếu tư vấn. The server renumbers the patient's rows around it, so only the
 * move travels — not the whole order.
 */
export interface ReorderPatientAdviseDto {
  id: string;
  /** 1-based position within the patient's advise rows. */
  sortOrder: number;
}

export interface CreatePatientAdviseDto {
  patientId: string;
  clinicBranchId: string;
  /** Both optional: "Tạo phiếu dịch vụ" files no chẩn đoán of its own. */
  patientDiagnosisId?: string | null;
  diagnosisId?: string | null;
  serviceId: string;
  staffId: string;
  secondStaffId?: string;
  adviseGroupId?: string;
  originalPrice: number;
  price: number;
  quantity: number;
  discountType: DiscountType;
  discountValue: number;
  sortOrder?: number;
  note?: string;
  teeth: ToothSelectionDto[];
}

/**
 * What `PUT patient-diagnoses/{id}` accepts: the condition, the doctors, the
 * note and the teeth. The condition became editable on 2026-09-22 (R-450); the
 * server still refuses a slip that has been cancelled or already treated.
 */
export interface UpdatePatientDiagnosisDto {
  /** The condition found; "Cập nhật Chẩn Đoán" lets it be corrected. */
  diagnosisId: string;
  staffId: string;
  secondStaffId?: string;
  note?: string;
  teeth: ToothSelectionDto[];
}

export interface ListByPatientInput {
  patientId?: string;
  clinicBranchId?: string;
  skipCount?: number;
  maxResultCount?: number;
}

export const consultingApi = {
  diagnoses: (params: ListByPatientInput): Promise<PagedResult<PatientDiagnosisDto>> =>
    api
      .get<PagedResult<PatientDiagnosisDto>>("/v1/app/patient-diagnoses", { params })
      .then((r) => r.data),

  createDiagnosis: (data: CreatePatientDiagnosisDto): Promise<PatientDiagnosisDto> =>
    api.post<PatientDiagnosisDto>("/v1/app/patient-diagnoses", data).then((r) => r.data),

  /** "Xoá phiếu chẩn đoán" — the reference deletes the slip outright. */
  deleteDiagnosis: (id: string): Promise<void> =>
    api.delete(`/v1/app/patient-diagnoses/${id}`).then(() => undefined),

  updateDiagnosis: (id: string, data: UpdatePatientDiagnosisDto): Promise<PatientDiagnosisDto> =>
    api.put<PatientDiagnosisDto>(`/v1/app/patient-diagnoses/${id}`, data).then((r) => r.data),

  updatePrintContent: (
    id: string,
    data: UpdateDiagnosisPrintContentDto,
  ): Promise<PatientDiagnosisDto> =>
    api
      .put<PatientDiagnosisDto>(`/v1/app/patient-diagnoses/${id}/print-content`, data)
      .then((r) => r.data),

  advises: (params: ListByPatientInput): Promise<PagedResult<PatientAdviseDto>> =>
    api
      .get<PagedResult<PatientAdviseDto>>("/v1/app/patient-advises", { params })
      .then((r) => r.data),

  adviseSummary: (params: ListByPatientInput): Promise<PatientAdviseSummaryDto> =>
    api
      .get<PatientAdviseSummaryDto>("/v1/app/patient-advises/summary", { params })
      .then((r) => r.data),

  createAdvise: (data: CreatePatientAdviseDto): Promise<PatientAdviseDto> =>
    api.post<PatientAdviseDto>("/v1/app/patient-advises", data).then((r) => r.data),

  updateAdvise: (id: string, data: UpdatePatientAdviseDto): Promise<PatientAdviseDto> =>
    api.put<PatientAdviseDto>(`/v1/app/patient-advises/${id}`, data).then((r) => r.data),

  acceptAdvise: (id: string): Promise<PatientAdviseDto> =>
    api.post<PatientAdviseDto>(`/v1/app/patient-advises/${id}/accept`).then((r) => r.data),

  /** "Xoá dịch vụ tư vấn" — the reference deletes the line outright. */
  deleteAdvise: (id: string): Promise<void> =>
    api.delete(`/v1/app/patient-advises/${id}`).then(() => undefined),

  reorderAdvise: (data: ReorderPatientAdviseDto): Promise<void> =>
    api.put("/v1/app/patient-advises/reorder", data).then(() => undefined),

  adviseGroups: (params: ListByPatientInput): Promise<PagedResult<AdviseGroupDto>> =>
    api.get<PagedResult<AdviseGroupDto>>("/v1/app/advise-groups", { params }).then((r) => r.data),
};

/**
 * One tooth as the reference writes it: "18" when taken whole, otherwise
 * "16 - Mặt ngoài, Mặt nhai" — the surfaces named per quadrant, exactly as the
 * chart names them, so a row reads the same as the chips it was picked from.
 */
function formatTooth(tooth: ToothSelectionDto): string {
  const picked = TOOTH_SURFACES.filter((surface: ToothSurface) => tooth[surface]);
  if (tooth.selected || picked.length === 0) return String(tooth.toothCode);
  const labels = picked.map((surface) => surfaceLabel(tooth.toothCode, surface));
  return `${tooth.toothCode} - ${labels.join(", ")}`;
}

/**
 * "Hàm trên", "Hàm dưới" or "Hai hàm" when the teeth are exactly a whole
 * jaw, as they were picked — the clinic reads a jaw by its name, not as sixteen
 * or thirty-two numbers. Teeth picked one by one stay listed.
 */
function jawNameOf(teeth: ToothSelectionDto[]): string | null {
  const jaw = wholeJawOf(teeth);
  return jaw ? jawLabel(jaw) : null;
}

/** "18, 16 - Mặt ngoài, Mặt nhai" — how the reference renders a tooth set in list rows. */
export function formatTeeth(teeth: ToothSelectionDto[]): string {
  if (teeth.length === 0) return "—";
  return jawNameOf(teeth) ?? teeth.map(formatTooth).join(", ");
}

/**
 * Only the tooth numbers: "12, 11, 22, 23, 24".
 *
 * The consulting table's "Chẩn đoán" cell names the teeth **without** their
 * surfaces — measured on staging 2026-09-22 against a row whose teeth do carry
 * surfaces (22 top, 23 right, 24 centre) and which still prints the bare
 * numbers. Empty when nothing was picked, so the caller can leave the cell out.
 */
export function formatToothCodes(teeth: ToothSelectionDto[]): string {
  return jawNameOf(teeth) ?? teeth.map((tooth) => String(tooth.toothCode)).join(", ");
}

/**
 * The same teeth as {@link formatTeeth}, but one label per tooth rather than a
 * joined string — the reference prints each as its own chip.
 */
export function toothLabels(teeth: ToothSelectionDto[]): string[] {
  const jaw = jawNameOf(teeth);
  return jaw ? [jaw] : teeth.map(formatTooth);
}
