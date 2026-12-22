import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/axios";

/**
 * "Mẫu lược đồ" (R-1395): pictures the drawing pad on Phiếu phẫu thuật/thủ
 * thuật can start from. One list for the whole system — not per branch, not
 * per doctor. Anyone who writes on a sheet picks one; only the holder of
 * `patientMedicalRecord.manage` (admin by default) saves, renames or deletes.
 *
 * Mirrors BlueDental.PatientManagement.MedicalRecordDrawingTemplateDto.
 */
export interface DrawingTemplateDto {
  id: string;
  name: string;
  /** Same-origin, read with the session cookie; changes whenever the picture is replaced. */
  imageUrl: string;
  creationTime: string;
}

interface ListResult<T> {
  items: T[];
}

const BASE = "/v1/app/medical-record-drawing-templates";

const drawingTemplateApi = {
  list: (): Promise<DrawingTemplateDto[]> =>
    api.get<ListResult<DrawingTemplateDto>>(BASE).then((r) => r.data.items),

  create: (input: { name: string; png: Blob }): Promise<DrawingTemplateDto> => {
    const form = new FormData();
    form.append("name", input.name);
    form.append("file", input.png, "template.png");
    return api.post<DrawingTemplateDto>(BASE, form).then((r) => r.data);
  },

  rename: (input: { id: string; name: string }): Promise<DrawingTemplateDto> =>
    api.put<DrawingTemplateDto>(`${BASE}/${input.id}`, { name: input.name }).then((r) => r.data),

  replaceImage: (input: { id: string; png: Blob }): Promise<DrawingTemplateDto> => {
    const form = new FormData();
    form.append("file", input.png, "template.png");
    return api.put<DrawingTemplateDto>(`${BASE}/${input.id}/image`, form).then((r) => r.data);
  },

  remove: (id: string): Promise<void> => api.delete(`${BASE}/${id}`).then(() => undefined),
};

export const drawingTemplateKeys = {
  all: ["medical-record-drawing-templates"] as const,
};

/** Kept a minute: templates change only when an admin saves one. */
const TEMPLATES_STALE_MS = 60_000;

export function useDrawingTemplates() {
  return useQuery({
    queryKey: drawingTemplateKeys.all,
    queryFn: drawingTemplateApi.list,
    staleTime: TEMPLATES_STALE_MS,
  });
}

function useTemplateMutation<TVariables, TData>(fn: (variables: TVariables) => Promise<TData>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: drawingTemplateKeys.all }),
  });
}

export function useCreateDrawingTemplate() {
  return useTemplateMutation(drawingTemplateApi.create);
}

export function useRenameDrawingTemplate() {
  return useTemplateMutation(drawingTemplateApi.rename);
}

/** "Cập nhật mẫu": the template keeps its name and place, and takes the page as it is now. */
export function useReplaceDrawingTemplateImage() {
  return useTemplateMutation(drawingTemplateApi.replaceImage);
}

export function useDeleteDrawingTemplate() {
  return useTemplateMutation(drawingTemplateApi.remove);
}
