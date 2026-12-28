import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/axios";

/**
 * "Trình tự phẫu thuật/ thủ thuật" đã lưu (R-1397): the lines of the TRÌNH TỰ
 * cell on Phiếu phẫu thuật/ thủ thuật, kept under a name to fill a sheet with.
 * One list for the whole clinic — not per branch, not per doctor. Anyone who
 * writes on a sheet picks one; only the holder of `patientMedicalRecord.manage`
 * (admin by default) saves, updates or deletes, as for "Mẫu lược đồ".
 *
 * Mirrors BlueDental.PatientManagement.MedicalRecordProcedureStepTemplateDto.
 */
export interface ProcedureStepTemplateDto {
  id: string;
  name: string;
  /** One per line of the cell, in order; never ends on an empty one. */
  lines: string[];
  creationTime: string;
}

interface ListResult<T> {
  items: T[];
}

interface SaveInput {
  name: string;
  lines: string[];
}

const BASE = "/v1/app/medical-record-procedure-step-templates";

const procedureStepTemplateApi = {
  list: (): Promise<ProcedureStepTemplateDto[]> =>
    api.get<ListResult<ProcedureStepTemplateDto>>(BASE).then((r) => r.data.items),

  create: (input: SaveInput): Promise<ProcedureStepTemplateDto> =>
    api.post<ProcedureStepTemplateDto>(BASE, input).then((r) => r.data),

  update: ({ id, ...input }: SaveInput & { id: string }): Promise<ProcedureStepTemplateDto> =>
    api.put<ProcedureStepTemplateDto>(`${BASE}/${id}`, input).then((r) => r.data),

  remove: (id: string): Promise<void> => api.delete(`${BASE}/${id}`).then(() => undefined),
};

export const procedureStepTemplateKeys = {
  all: ["medical-record-procedure-step-templates"] as const,
};

/** Kept a minute: the list changes only when an admin saves one. */
const TEMPLATES_STALE_MS = 60_000;

export function useProcedureStepTemplates(enabled: boolean) {
  return useQuery({
    queryKey: procedureStepTemplateKeys.all,
    queryFn: procedureStepTemplateApi.list,
    staleTime: TEMPLATES_STALE_MS,
    enabled,
  });
}

function useTemplateMutation<TVariables, TData>(fn: (variables: TVariables) => Promise<TData>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: procedureStepTemplateKeys.all }),
  });
}

export function useCreateProcedureStepTemplate() {
  return useTemplateMutation(procedureStepTemplateApi.create);
}

/** "Cập nhật": the new name, and the cell's lines as they are now. */
export function useUpdateProcedureStepTemplate() {
  return useTemplateMutation(procedureStepTemplateApi.update);
}

export function useDeleteProcedureStepTemplate() {
  return useTemplateMutation(procedureStepTemplateApi.remove);
}
