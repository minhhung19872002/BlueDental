import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/axios";
import type { PagedResult } from "@/types";

/**
 * Bệnh án — the sheets a patient's record is made of.
 *
 * The reference reads them per patient behind
 * `GET /patient-medical-record/files/{patientId}`; BlueDental exposes the same
 * collection as an ordinary branch-scoped list. See docs/clone/api.md.
 */

/** Mirrors BlueDental.PatientManagement.MedicalRecordForm. */
export const MEDICAL_RECORD_FORM = {
  Cover: 1,
  OutpatientDental: 2,
  Orthodontic: 3,
  GeneralConsultation: 4,
  TreatmentConsent: 5,
  SurgeryConsent: 6,
  SurgeryRecord: 7,
  TreatmentFollowUp: 8,
  CareSheet: 9,
  OrthodonticContract: 10,
  SurgicalSafetyChecklist: 11,
  SurgicalCountSheet: 12,
} as const;

export type MedicalRecordForm =
  (typeof MEDICAL_RECORD_FORM)[keyof typeof MEDICAL_RECORD_FORM];

export interface PatientMedicalRecordDto {
  id: string;
  patientId: string;
  clinicBranchId: string;
  /** The bộ hồ sơ bệnh án the sheet belongs to — see medicalRecordSetApi.ts. */
  recordSetId: string;
  form: MedicalRecordForm;
  title: string;
  sortOrder: number;
  /** The filled cells, as JSON. Null until the clinic writes on the sheet. */
  content: string | null;
  /** Set once the sheet is cancelled ("Đã hủy"); it then never changes again. */
  cancelledAt: string | null;
  cancellerName: string | null;
  cancelReason: string | null;
  /**
   * The slip lines a mẫu 5 copy prints (R-1326). Null on a copy made before it
   * picked — that one prints every service of the set.
   */
  serviceIds: string[] | null;
  creationTime: string;
  lastModificationTime: string | null;
}

/**
 * The phones a bệnh án prints, whole: the sheets are never masked by "Ẩn số
 * điện thoại" (clinic, 2026-10-21). Mirrors
 * BlueDental.PatientManagement.MedicalRecordPhonesDto.
 */
export interface MedicalRecordPhonesDto {
  patientPhone: string | null;
  /** By guardian id. */
  guardianPhones: Record<string, string>;
}

/**
 * "Gợi ý khi nhập" (R-1219): a part of the form and the lines the branch has
 * written on it for at least two patients, most used first. `fields` is every
 * printed line of the part — each offers the same `values` (R-1222). Mirrors
 * BlueDental.PatientManagement.MedicalRecordFieldSuggestionsDto.
 */
export interface MedicalRecordFieldSuggestionsDto {
  field: string;
  fields: string[];
  values: string[];
}

const BASE = "/v1/app/patient-medical-records";

const medicalRecordApi = {
  list: (patientId: string): Promise<PagedResult<PatientMedicalRecordDto>> =>
    api
      .get<PagedResult<PatientMedicalRecordDto>>(BASE, {
        params: { patientId, maxResultCount: 1000 },
      })
      .then((r) => r.data),

  create: (input: {
    patientId: string;
    recordSetId: string;
    form: MedicalRecordForm;
    title: string;
    serviceIds?: string[];
  }): Promise<PatientMedicalRecordDto> =>
    api.post<PatientMedicalRecordDto>(BASE, input).then((r) => r.data),

  /** "Dịch vụ của phiếu" — the services a mẫu 5 copy prints (R-1326). */
  setServices: (id: string, serviceIds: string[]): Promise<PatientMedicalRecordDto> =>
    api.put<PatientMedicalRecordDto>(`${BASE}/${id}/services`, { serviceIds }).then((r) => r.data),

  update: (
    id: string,
    input: { title?: string; content?: string | null },
  ): Promise<PatientMedicalRecordDto> =>
    api.put<PatientMedicalRecordDto>(`${BASE}/${id}`, input).then((r) => r.data),

  phones: (patientId: string): Promise<MedicalRecordPhonesDto> =>
    api
      .get<MedicalRecordPhonesDto>(`${BASE}/phones`, { params: { patientId } })
      .then((r) => r.data),

  fieldSuggestions: (form: number): Promise<MedicalRecordFieldSuggestionsDto[]> =>
    api
      .get<MedicalRecordFieldSuggestionsDto[]>(`${BASE}/field-suggestions`, { params: { form } })
      .then((r) => r.data),

  /** "Hủy phiếu" — a sheet is never deleted, only marked Đã hủy with a reason. */
  cancel: (id: string, reason: string): Promise<PatientMedicalRecordDto> =>
    api.post<PatientMedicalRecordDto>(`${BASE}/${id}/cancel`, { reason }).then((r) => r.data),

  uploadDrawing: (id: string, png: Blob): Promise<MedicalRecordDrawingDto> => {
    const form = new FormData();
    form.append("file", png, "drawing.png");
    return api.post<MedicalRecordDrawingDto>(`${BASE}/${id}/drawings`, form).then((r) => r.data);
  },
};

/** A drawing on a sheet, stored on its own; the sheet links to it by `url`. */
export interface MedicalRecordDrawingDto {
  id: string;
  url: string;
}

/**
 * A drawing made since the sheet was last saved: still the PNG itself, as the
 * drawing pad hands it over. Matches drawing/drawingField.ts.
 */
const UNSAVED_DRAWING = /data:image\/png;base64,[A-Za-z0-9+/]+={0,2}/g;

function pngOf(dataUrl: string): Blob {
  const text = atob(dataUrl.slice(dataUrl.indexOf(",") + 1));
  const bytes = new Uint8Array(text.length);
  for (let at = 0; at < text.length; at += 1) bytes[at] = text.charCodeAt(at);
  return new Blob([bytes], { type: "image/png" });
}

/**
 * Stores every drawing still carried inside the content and links to it
 * instead, so what is saved on the sheet is only words and links — a picture
 * in the row would ship again with every read of the patient's sheets.
 *
 * Read off the content as text, so it holds wherever on the sheet a drawing
 * sits. The server drops a drawing once the sheet stops linking to it.
 */
async function uploadUnsavedDrawings(id: string, content: string | null): Promise<string | null> {
  if (!content) return content;

  let saved = content;
  for (const png of new Set(content.match(UNSAVED_DRAWING) ?? [])) {
    const { url } = await medicalRecordApi.uploadDrawing(id, pngOf(png));
    saved = saved.split(png).join(url);
  }
  return saved;
}

export const medicalRecordKeys = {
  all: ["patient-medical-records"] as const,
  list: (patientId: string) => [...medicalRecordKeys.all, patientId] as const,
  phones: (patientId: string) => [...medicalRecordKeys.all, "phones", patientId] as const,
  suggestions: (form: number) => [...medicalRecordKeys.all, "suggestions", form] as const,
};

export function usePatientMedicalRecords(patientId: string) {
  return useQuery({
    queryKey: medicalRecordKeys.list(patientId),
    queryFn: () => medicalRecordApi.list(patientId),
    enabled: Boolean(patientId),
  });
}

export function useMedicalRecordPhones(patientId: string | undefined) {
  return useQuery({
    queryKey: medicalRecordKeys.phones(patientId ?? ""),
    queryFn: () => medicalRecordApi.phones(patientId ?? ""),
    enabled: Boolean(patientId),
  });
}

/** Read once per form and kept a while: what a branch writes changes slowly. */
const SUGGESTIONS_STALE_MS = 5 * 60_000;

export function useMedicalRecordFieldSuggestions(form: number | undefined, enabled: boolean) {
  return useQuery({
    queryKey: medicalRecordKeys.suggestions(form ?? 0),
    queryFn: () => medicalRecordApi.fieldSuggestions(form ?? 0),
    enabled: enabled && form !== undefined,
    staleTime: SUGGESTIONS_STALE_MS,
  });
}

/**
 * Every write refreshes the patient's own stack of sheets. A write picking mẫu 5
 * services may also put a slip into the set (R-1346), so it re-reads the sets.
 */
function useRecordMutation<TVariables, TData>(
  patientId: string,
  fn: (variables: TVariables) => Promise<TData>,
  movesSlips = false,
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: fn,
    meta: movesSlips ? { invalidates: ["recordSet"] } : undefined,
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: medicalRecordKeys.list(patientId) }),
  });
}

export function useAddMedicalRecord(patientId: string) {
  return useRecordMutation(
    patientId,
    (input: { recordSetId: string; form: MedicalRecordForm; title: string; serviceIds?: string[] }) =>
      medicalRecordApi.create({ patientId, ...input }),
    true,
  );
}

export function useSetMedicalRecordServices(patientId: string) {
  return useRecordMutation(
    patientId,
    (input: { id: string; serviceIds: string[] }) =>
      medicalRecordApi.setServices(input.id, input.serviceIds),
    true,
  );
}

export function useSaveMedicalRecord(patientId: string) {
  return useRecordMutation(
    patientId,
    async (input: { id: string; content: string | null }) =>
      medicalRecordApi.update(input.id, { content: await uploadUnsavedDrawings(input.id, input.content) }),
  );
}

/** The pencil on a sheet card: its title, nothing else. */
export function useRenameMedicalRecord(patientId: string) {
  return useRecordMutation(patientId, (input: { id: string; title: string }) =>
    medicalRecordApi.update(input.id, { title: input.title }),
  );
}

export function useCancelMedicalRecord(patientId: string) {
  return useRecordMutation(patientId, (input: { id: string; reason: string }) =>
    medicalRecordApi.cancel(input.id, input.reason),
  );
}
