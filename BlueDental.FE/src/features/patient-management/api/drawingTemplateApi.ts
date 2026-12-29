import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/axios";

/**
 * "Mẫu lược đồ" (R-1395): pictures the drawing pad on Phiếu phẫu thuật/thủ
 * thuật can start from. One list for the whole system — not per branch, not
 * per doctor. Anyone who writes on a sheet picks one; only the holder of
 * `patientMedicalRecord.manage` (admin by default) saves, renames or deletes.
 *
 * R-1398: the list is split into two tabs, Trái and Phải, and each tab has its
 * own order (1 = top), dragged into place by the same admin.
 *
 * Mirrors BlueDental.PatientManagement.MedicalRecordDrawingTemplateDto.
 */
export const DRAWING_TEMPLATE_SIDE = { left: 1, right: 2 } as const;
export type DrawingTemplateSide = (typeof DRAWING_TEMPLATE_SIDE)[keyof typeof DRAWING_TEMPLATE_SIDE];

export interface DrawingTemplateDto {
  id: string;
  name: string;
  /** Same-origin, read with the session cookie; changes whenever the picture is replaced. */
  imageUrl: string;
  side: DrawingTemplateSide;
  /** Place in its tab, 1 = top. */
  ordering: number;
  creationTime: string;
}

interface ListResult<T> {
  items: T[];
}

const BASE = "/v1/app/medical-record-drawing-templates";

const drawingTemplateApi = {
  list: (): Promise<DrawingTemplateDto[]> =>
    api.get<ListResult<DrawingTemplateDto>>(BASE).then((r) => r.data.items),

  create: (input: { name: string; side: DrawingTemplateSide; png: Blob }): Promise<DrawingTemplateDto> => {
    const form = new FormData();
    form.append("name", input.name);
    form.append("side", String(input.side));
    form.append("file", input.png, "template.png");
    return api.post<DrawingTemplateDto>(BASE, form).then((r) => r.data);
  },

  /** Name and tab; a template moved to the other tab goes on top there. */
  rename: (input: { id: string; name: string; side: DrawingTemplateSide }): Promise<DrawingTemplateDto> =>
    api
      .put<DrawingTemplateDto>(`${BASE}/${input.id}`, { name: input.name, side: input.side })
      .then((r) => r.data),

  /** Puts one template at `ordering` in its tab; the server renumbers the rest. */
  reorder: (input: { id: string; ordering: number }): Promise<void> =>
    api.put(`${BASE}/reorder`, input).then(() => undefined),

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

export interface ReorderDrawingTemplateInput {
  id: string;
  /** New place in its tab, 1 = top. */
  ordering: number;
  /** The whole list as it looks after the drop, shown until the server answers. */
  arranged: DrawingTemplateDto[];
}

/** Drag-and-drop in a tab: the new order shows at once and is put right by the refetch. */
export function useReorderDrawingTemplate() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ordering }: ReorderDrawingTemplateInput) =>
      drawingTemplateApi.reorder({ id, ordering }),
    onMutate: async ({ arranged }: ReorderDrawingTemplateInput) => {
      await queryClient.cancelQueries({ queryKey: drawingTemplateKeys.all });
      queryClient.setQueryData(drawingTemplateKeys.all, arranged);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: drawingTemplateKeys.all }),
  });
}
