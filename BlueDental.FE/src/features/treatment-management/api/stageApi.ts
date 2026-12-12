import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/axios";
import type { PagedResult } from "@/types";
import type { LaboStatus } from "@/features/labo/api/laboApi";
import type { ToothSelectionDto } from "./consultingApi";
import type { WarrantyCardKind } from "./planWarrantyApi";

import { t } from "@/lib/i18n";
/** Matches BlueDental.TreatmentManagement.TreatmentStageStatus. */
export const STAGE_STATUS = { Pending: 1, InProgress: 2, Completed: 3 } as const;
export type TreatmentStageStatus = (typeof STAGE_STATUS)[keyof typeof STAGE_STATUS];

export const stageStatusConfig = (): Record<
  TreatmentStageStatus,
  { label: string; color: string }
> => ({
  [STAGE_STATUS.Pending]: { label: t("Treatment:Stage:StatusPending"), color: "default" },
  [STAGE_STATUS.InProgress]: { label: t("Treatment:Stage:StatusInProgress"), color: "processing" },
  [STAGE_STATUS.Completed]: { label: t("Treatment:Stage:StatusCompleted"), color: "green" },
});

/**
 * One row of "Danh sách công đoạn".
 *
 * The name comes from the service's own step list (Danh mục → Dịch vụ), never
 * copied onto the công đoạn, so renaming a step shows through everywhere.
 */
export interface StageServiceItemDto {
  catalogServiceStageId: string;
  name: string;
  isCompleted: boolean;
  completedAt: string | null;
  staffId: string | null;
}

export interface TreatmentStageDto {
  id: string;
  patientId: string;
  clinicBranchId: string;
  treatmentId: string | null;
  treatmentServiceId: string;
  serviceId: string;
  sequenceNumber: number;
  name: string;
  note: string | null;
  /** Ghi chú — kept apart from the treatment content, saved on its own. */
  remark: string | null;
  staffId: string;
  /** Bác sĩ hỗ trợ — the reference's `assistantStaffId`. */
  secondStaffId: string | null;
  /** Phụ tá — the reference's `subStaffId`. */
  subStaffId: string | null;
  scheduledDate: string | null;
  status: TreatmentStageStatus;
  isImageRequired: boolean;
  /** Bảo hành — a warranty visit rather than an ordinary step. */
  isGuarantee: boolean;
  /**
   * A later công đoạn continued this one — the reference's `disabled`. The
   * history greys it out and nothing on it can be worked any more.
   */
  isSuperseded: boolean;
  /**
   * Written dated before the row it continued (BA 2026-11-02): frozen history
   * from birth, it took no teeth. Pictures still go on; an admin may delete it.
   */
  isBackfill: boolean;
  /** Teeth already handed on to a later công đoạn; the rest are still open here. */
  continuedToothCodes: number[];
  /** The công đoạn this one continues; null at the head of a chain. */
  continuedFromId: string | null;
  /** On a warranty: the ordinary công đoạn it descends from. */
  warrantyRootStageId: string | null;
  /** On a warranty: the card it is worked under — Nha khoa or Labo (P3110 REQ-F3). */
  warrantyKind: WarrantyCardKind | null;
  /** With a Labo card: the order picked in "Dịch vụ bảo hành · Labo". */
  warrantyLaboOrderId: string | null;
  startedAt: string | null;
  completedAt: string | null;
  teeth: ToothSelectionDto[];
  imageUrls: string[];
  /** "Danh sách công đoạn" — the service steps this công đoạn covers. */
  serviceItems: StageServiceItemDto[];
  staffName: string | null;
  secondStaffName: string | null;
  /** Chức danh of the doctors above — what printed sheets name them by. */
  staffJobTitle: string | null;
  secondStaffJobTitle: string | null;
  subStaffName: string | null;
  serviceName: string | null;
  /**
   * Ngày điều trị, "YYYY-MM-DD" — the day the doctor picked on the form. What
   * the history, the treatment tab and the print show; `creationTime` is kept
   * for tracking only (BA, 2026-10-09).
   */
  treatmentDate: string;
  creationTime: string;
  /** "LABO-xxxx · trạng thái" on the công đoạn that raised a labo order (P2910_03). */
  labo: TreatmentStageLaboDto | null;
  /** "🔒 Khoá: LABO-xxx chưa kiểm tra" — the server refuses Hoàn thành while it holds. */
  completeLockedByLabo: boolean;
  /** The order behind that lock — named by the note, opened by "Xem phiếu Labo ›". */
  completeLockedByLaboOrder: TreatmentStageLaboDto | null;
  /** "BN có n phiếu" beside Tạo Labo: the line's orders not cancelled (P3110 m7). */
  lineLaboOrderCount: number;
  /**
   * Its line has a công đoạn of a newer Ngày điều trị (BA 2026-11-02): Hoàn
   * thành and Tạo Labo are frozen; Tải ảnh, Nội dung and Ghi chú stay open.
   */
  isDateLocked: boolean;
}

/** A labo order as the history names it. */
export interface TreatmentStageLaboDto {
  orderId: string;
  orderCode: string;
  status: LaboStatus;
  isWarrantyExpired: boolean;
  /** "YYYY-MM-DD" its last tooth passed QC; null until then. */
  qualityPassedOn: string | null;
}

export interface TreatmentStageProgressDto {
  treatmentServiceId: string;
  total: number;
  completed: number;
  inProgress: number;
  pending: number;
  progressPercent: number;
}

export interface LatestTreatmentStageDto {
  treatmentServiceId: string;
  treatmentId: string | null;
  stageId: string;
  serviceName: string | null;
  stageNote: string | null;
  stageDate: string;
}

export interface CreateTreatmentStageInput {
  patientId: string;
  clinicBranchId: string;
  treatmentId?: string | null;
  treatmentServiceId: string;
  serviceId: string;
  name: string;
  note?: string;
  staffId: string;
  /** Bác sĩ hỗ trợ. */
  secondStaffId?: string;
  /** Phụ tá. */
  subStaffId?: string;
  scheduledDate?: string;
  teeth?: ToothSelectionDto[];
  /** Set by "Tạo bảo hành". */
  isGuarantee?: boolean;
  /**
   * With `isGuarantee`: the finished công đoạn the warranty is raised from;
   * null for a line finished by hand (REQ-B8).
   */
  warrantySourceStageId?: string | null;
  /** With `isGuarantee`: "Thẻ bảo hành áp dụng" (REQ-F3). */
  warrantyKind?: WarrantyCardKind;
  /** With a Labo card: the line's order whose warranty is worked under (REQ-F4). */
  warrantyLaboOrderId?: string | null;
  /** The steps ticked under "Danh sách công đoạn"; they are stored unticked. */
  serviceItemIds?: string[];
  /** Ngày điều trị, "YYYY-MM-DD"; the server takes today when omitted. */
  treatmentDate?: string;
  /** Ghi chú lịch hẹn — the new công đoạn's Ghi chú; our own, not the reference's. */
  remark?: string;
}

/** What the reference's PUT /patient-stages/{id} carries. */
export interface UpdateTreatmentStageInput {
  name: string;
  note?: string;
  staffId: string;
  secondStaffId?: string;
  subStaffId?: string;
  scheduledDate?: string;
  teeth?: ToothSelectionDto[];
}

/** Bác sĩ / Bác sĩ hỗ trợ / Phụ tá edited in place (R-1386); null clears the last two. */
export interface StageStaffInput {
  staffId: string;
  secondStaffId: string | null;
  subStaffId: string | null;
}

/**
 * "Tiếp tục công đoạn" / "Tiếp tục bảo hành" — the next visit of a chain,
 * carrying on some or all of the teeth the công đoạn still holds open. The
 * rest stay open on it, to be continued later (owner's rule, 2026-10-03).
 */
export interface ContinueTreatmentStageInput {
  staffId: string;
  secondStaffId?: string;
  subStaffId?: string;
  note: string;
  serviceItemIds: string[];
  /** Empty carries every open tooth; ignored on a công đoạn without teeth. */
  toothCodes: number[];
  /**
   * Other open công đoạn of the same line whose teeth this visit also carries
   * on — the visit is one new công đoạn, not one per chain.
   */
  alsoFrom: { stageId: string; toothCodes: number[] }[];
  /** Ngày điều trị of this visit, "YYYY-MM-DD"; today when omitted. */
  treatmentDate?: string;
  /** Ghi chú lịch hẹn — the new công đoạn's Ghi chú. */
  remark?: string;
}

export interface StageListInput {
  patientId?: string;
  clinicBranchId?: string;
  /** The slip. The reference scopes its stage list by this, not in the browser. */
  treatmentId?: string;
  treatmentServiceId?: string;
  status?: TreatmentStageStatus;
  maxResultCount?: number;
}

/** TreatmentStageChangeAction on the wire — what a change-log row records. */
export const STAGE_CHANGE_ACTIONS = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const;
export type StageChangeAction = (typeof STAGE_CHANGE_ACTIONS)[number];

/** One field of a logged change, by name, already readable (staff and steps named, dates dd/MM/yyyy). */
export interface StageChangeFieldDto {
  field: string;
  before: string | null;
  after: string | null;
}

/** A change to a công đoạn, kept after the công đoạn itself is deleted (BA 2026-11-02). */
export interface StageChangeLogDto {
  id: string;
  treatmentStageId: string;
  action: StageChangeAction;
  actorName: string | null;
  occurredAt: string;
  stageName: string;
  stageTreatmentDate: string | null;
  stageDeleted: boolean;
  changes: StageChangeFieldDto[];
}

const STAGES = "/v1/app/treatment-stages";

const stageApi = {
  list: (params: StageListInput): Promise<PagedResult<TreatmentStageDto>> =>
    api.get<PagedResult<TreatmentStageDto>>(STAGES, { params }).then((r) => r.data),

  latest: (patientId: string): Promise<LatestTreatmentStageDto | null> =>
    api
      .get<LatestTreatmentStageDto | null>(`${STAGES}/latest`, { params: { patientId } })
      .then((r) => r.data ?? null),

  progress: (treatmentServiceId: string): Promise<TreatmentStageProgressDto> =>
    api
      .get<TreatmentStageProgressDto>(`${STAGES}/progress`, { params: { treatmentServiceId } })
      .then((r) => r.data),

  create: (input: CreateTreatmentStageInput): Promise<TreatmentStageDto> =>
    api.post<TreatmentStageDto>(STAGES, input).then((r) => r.data),

  update: (id: string, input: UpdateTreatmentStageInput): Promise<TreatmentStageDto> =>
    api.put<TreatmentStageDto>(`${STAGES}/${id}`, input).then((r) => r.data),

  /** Answers with the **new** công đoạn; the one continued comes back superseded. */
  continue: (id: string, input: ContinueTreatmentStageInput): Promise<TreatmentStageDto> =>
    api.post<TreatmentStageDto>(`${STAGES}/${id}/continue`, input).then((r) => r.data),

  complete: (id: string): Promise<TreatmentStageDto> =>
    api.post<TreatmentStageDto>(`${STAGES}/${id}/complete`).then((r) => r.data),

  /** Un-ticks Hoàn thành — the reference's own `revert-status`. */
  revert: (id: string): Promise<TreatmentStageDto> =>
    api.post<TreatmentStageDto>(`${STAGES}/${id}/revert-status`).then((r) => r.data),

  /**
   * Ticks or unticks the steps — the reference's
   * PUT /v1/patient-stages/{id}/stage-service-items. One call is the whole
   * picture: a step left out comes back unticked.
   */
  updateServiceItems: (
    id: string,
    items: { catalogServiceStageId: string; isCompleted: boolean }[],
  ): Promise<TreatmentStageDto> =>
    api.put<TreatmentStageDto>(`${STAGES}/${id}/service-items`, { items }).then((r) => r.data),

  attachImage: (id: string, imageUrl: string): Promise<TreatmentStageDto> =>
    api.post<TreatmentStageDto>(`${STAGES}/${id}/images`, { imageUrl }).then((r) => r.data),

  /** Ghi chú on its own endpoint, so no other edit can wipe it; null clears it. */
  updateRemark: (id: string, remark: string | null): Promise<TreatmentStageDto> =>
    api.put<TreatmentStageDto>(`${STAGES}/${id}/remark`, { remark }).then((r) => r.data),

  /** Nội dung điều trị on its own, logged; refused once Hoàn thành is ticked (R-1386). */
  updateNote: (id: string, note: string | null): Promise<TreatmentStageDto> =>
    api.put<TreatmentStageDto>(`${STAGES}/${id}/note`, { note }).then((r) => r.data),

  /** The row's doctors on their own, logged; refused once Hoàn thành is ticked (R-1386). */
  updateStaff: (id: string, staff: StageStaffInput): Promise<TreatmentStageDto> =>
    api.put<TreatmentStageDto>(`${STAGES}/${id}/staff`, staff).then((r) => r.data),

  /** Admin only: "Lịch sử chỉnh sửa" of the slip, deleted công đoạn too, newest first. */
  changeLogs: (treatmentId: string): Promise<StageChangeLogDto[]> =>
    api.get<StageChangeLogDto[]>(`${STAGES}/change-logs`, { params: { treatmentId } }).then((r) => r.data),

  /** Admin only: a row written by mistake; its teeth go back to the row it continued. */
  remove: (id: string): Promise<void> => api.delete(`${STAGES}/${id}`).then(() => undefined),
};

/**
 * Tái khám — a follow-up raised from a finished công đoạn.
 *
 * Its own resource, not a flag on a công đoạn: the reference's timeline returns
 * it as `type: "re_examination"` with a code of its own (REX01), and the
 * treatment table gives it a row beside the stages.
 */
export interface PatientReExaminationDto {
  id: string;
  patientId: string;
  clinicBranchId: string;
  code: string;
  patientStageId: string;
  treatmentServiceId: string;
  serviceId: string;
  staffId: string;
  subStaffId: string | null;
  secondStaffId: string | null;
  note: string | null;
  /** Only the teeth ticked in the form — the reference's selectedContent. */
  teeth: ToothSelectionDto[];
  imageUrls: string[];
  /** SL on the row, from the service line the source stage belongs to. */
  quantity: number;
  serviceName: string | null;
  staffName: string | null;
  subStaffName: string | null;
  secondStaffName: string | null;
  /** Ngày điều trị picked in the form, "YYYY-MM-DD"; creationTime is tracking only. */
  treatmentDate: string;
  creationTime: string;
}

export interface CreateReExaminationInput {
  patientId: string;
  clinicBranchId: string;
  patientStageId: string;
  staffId: string;
  subStaffId?: string;
  secondStaffId?: string;
  note?: string;
  /** Ngày điều trị, "YYYY-MM-DD"; today when omitted, never after today. */
  treatmentDate?: string;
  teeth: ToothSelectionDto[];
}

const RE_EXAMS = "/v1/app/patient-re-examinations";

export const reExaminationApi = {
  list: (params: {
    patientId?: string;
    clinicBranchId?: string;
    maxResultCount?: number;
  }): Promise<PagedResult<PatientReExaminationDto>> =>
    api.get<PagedResult<PatientReExaminationDto>>(RE_EXAMS, { params }).then((r) => r.data),

  create: (data: CreateReExaminationInput): Promise<PatientReExaminationDto> =>
    api.post<PatientReExaminationDto>(RE_EXAMS, data).then((r) => r.data),

  attachImage: (id: string, imageUrl: string): Promise<PatientReExaminationDto> =>
    api.post<PatientReExaminationDto>(`${RE_EXAMS}/${id}/images`, { imageUrl }).then((r) => r.data),
};

export const reExaminationKeys = {
  all: ["patient-re-examinations"] as const,
  list: (params: { patientId?: string; clinicBranchId?: string }) =>
    [...reExaminationKeys.all, "list", params] as const,
};

export const stageKeys = {
  all: ["treatment-stages"] as const,
  list: (params: StageListInput) => [...stageKeys.all, "list", params] as const,
  latest: (patientId: string) => [...stageKeys.all, "latest", patientId] as const,
  progress: (treatmentServiceId: string) =>
    [...stageKeys.all, "progress", treatmentServiceId] as const,
  changeLogs: (treatmentId: string) => [...stageKeys.all, "change-logs", treatmentId] as const,
};

export function useTreatmentStages(params: StageListInput, enabled = true) {
  return useQuery({
    queryKey: stageKeys.list(params),
    queryFn: () => stageApi.list(params),
    enabled: enabled && Boolean(params.patientId ?? params.treatmentServiceId),
    // A stage carries images, and an upload has to show up on the row.
    staleTime: 0,
  });
}

/** Read only while the dialog is open; every stage write refreshes it (stageKeys.all). */
export function useStageChangeLogs(treatmentId: string | undefined) {
  return useQuery({
    queryKey: stageKeys.changeLogs(treatmentId ?? ""),
    queryFn: () => stageApi.changeLogs(treatmentId ?? ""),
    enabled: Boolean(treatmentId),
    staleTime: 0,
  });
}

export function useLatestTreatmentStage(patientId: string) {
  return useQuery({
    queryKey: stageKeys.latest(patientId),
    queryFn: () => stageApi.latest(patientId),
    enabled: Boolean(patientId),
  });
}

export function useStageProgress(treatmentServiceId: string) {
  return useQuery({
    queryKey: stageKeys.progress(treatmentServiceId),
    queryFn: () => stageApi.progress(treatmentServiceId),
    enabled: Boolean(treatmentServiceId),
  });
}

/**
 * Every stage change moves the list, the progress and the "latest" card
 * together — and the patient account with them: the profile tab's treatment
 * table reads a line's công đoạn count and its Nội dung điều trị (the stage
 * note) off that rollup, so leaving it alone left the row a reload behind.
 * The "treatmentStage" entity lists those readers and the patient list.
 */
function useStageMutation<TVariables, TData>(fn: (variables: TVariables) => Promise<TData>) {
  return useMutation({
    mutationFn: fn,
    meta: { invalidates: ["treatmentStage"] },
  });
}

export function useCreateStage() {
  return useStageMutation(stageApi.create);
}

/** The follow-up list feeding the treatment table's own tái khám rows. */
export function useReExaminations(
  params: { patientId?: string; clinicBranchId?: string; maxResultCount?: number },
  enabled = true,
) {
  return useQuery({
    queryKey: reExaminationKeys.list(params),
    queryFn: () => reExaminationApi.list(params),
    enabled: enabled && Boolean(params.patientId),
    staleTime: 0,
  });
}

/**
 * Raising a follow-up moves three things: the follow-up list, the stage it was
 * raised from (its `hasReExamination` flips) and the slip the row hangs off.
 */
function useReExaminationMutation<TVariables, TData>(fn: (variables: TVariables) => Promise<TData>) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: reExaminationKeys.all });
      void queryClient.invalidateQueries({ queryKey: stageKeys.all });
      void queryClient.invalidateQueries({ queryKey: ["patient-treatments"] });
    },
  });
}

export function useCreateReExamination() {
  return useReExaminationMutation(reExaminationApi.create);
}

export function useAttachReExaminationImage() {
  return useReExaminationMutation((input: { id: string; imageUrl: string }) =>
    reExaminationApi.attachImage(input.id, input.imageUrl),
  );
}

export function useUpdateStage() {
  return useStageMutation((input: { id: string } & UpdateTreatmentStageInput) => {
    const { id, ...rest } = input;
    return stageApi.update(id, rest);
  });
}

export function useContinueStage() {
  return useStageMutation((input: { id: string } & ContinueTreatmentStageInput) => {
    const { id, ...rest } = input;
    return stageApi.continue(id, rest);
  });
}

export function useCompleteStage() {
  return useStageMutation((id: string) => stageApi.complete(id));
}

export function useRevertStage() {
  return useStageMutation((id: string) => stageApi.revert(id));
}

export function useUpdateStageServiceItems() {
  return useStageMutation(
    (input: { id: string; items: { catalogServiceStageId: string; isCompleted: boolean }[] }) =>
      stageApi.updateServiceItems(input.id, input.items),
  );
}

export function useUpdateStageRemark() {
  return useStageMutation((input: { id: string; remark: string | null }) =>
    stageApi.updateRemark(input.id, input.remark),
  );
}

export function useUpdateStageNote() {
  return useStageMutation((input: { id: string; note: string | null }) =>
    stageApi.updateNote(input.id, input.note),
  );
}

export function useUpdateStageStaff() {
  return useStageMutation((input: { id: string } & StageStaffInput) => {
    const { id, ...staff } = input;
    return stageApi.updateStaff(id, staff);
  });
}

export function useAttachStageImage() {
  return useStageMutation((input: { id: string; imageUrl: string }) =>
    stageApi.attachImage(input.id, input.imageUrl),
  );
}

export function useDeleteStage() {
  return useStageMutation((id: string) => stageApi.remove(id));
}
