import { useCallback, useMemo, useState } from "react";
import { notifyApiError } from "@/lib/notify";
import {
  DRAWING_TEMPLATE_SIDE,
  useReorderDrawingTemplate,
  type DrawingTemplateDto,
  type DrawingTemplateSide,
} from "../../../../api/drawingTemplateApi";

/**
 * The Trái / Phải tabs of saved templates and their order (R-1398).
 *
 * The dialog always opens on Trái. A drop is sent as the place the dragged
 * template now has in its tab; the server renumbers the rest of that tab, and
 * the other tab is never touched.
 */
export function useSketchTemplateTabs(templates: DrawingTemplateDto[]) {
  const [side, setSide] = useState<DrawingTemplateSide>(DRAWING_TEMPLATE_SIDE.left);
  const reorder = useReorderDrawingTemplate();

  // The server lists each tab in its stored order.
  const tabTemplates = useMemo(() => templates.filter((template) => template.side === side), [templates, side]);

  /** `order` is the tab as it looks after the drop, `movedId` the template dragged. */
  const moveTemplate = useCallback(
    async (order: string[], movedId: string) => {
      const byId = new Map(templates.map((template) => [template.id, template]));
      const arrangedTab = order.flatMap((id) => byId.get(id) ?? []);
      // Deleted elsewhere mid-drag: the refetch shows the truth, nothing is sent.
      if (arrangedTab.length !== order.length) return;
      const others = templates.filter((template) => !order.includes(template.id));
      try {
        await reorder.mutateAsync({
          id: movedId,
          ordering: order.indexOf(movedId) + 1,
          arranged: [...arrangedTab, ...others],
        });
      } catch (error) {
        notifyApiError(error);
      }
    },
    [templates, reorder],
  );

  return { side, setSide, tabTemplates, moveTemplate };
}
