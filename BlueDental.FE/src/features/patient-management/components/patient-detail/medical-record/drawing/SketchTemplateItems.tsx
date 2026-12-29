import { useMemo, useState } from "react";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import type { SketchTemplate, SketchTemplateActions, SketchTemplateListState } from "./SketchTemplateList";
import { SketchTemplateItem } from "./SketchTemplateItem";

interface Props {
  state: SketchTemplateListState;
  canManage: boolean;
  actions: SketchTemplateActions;
}

/**
 * The open tab's templates, top first, dragged into order by whoever manages
 * them (R-1398). A drop only ever lands inside the tab on screen.
 */
export function SketchTemplateItems({ state, canManage, actions }: Props) {
  /**
   * The order the drop just produced, held until the list agrees with it — the
   * drag's transform goes in the same commit as the drop, the cache a tick later,
   * and the template would snap back for a frame in between.
   */
  const [dropped, setDropped] = useState<string[] | null>(null);

  const templates = useMemo(() => {
    if (!dropped) return state.templates;
    const byId = new Map(state.templates.map((template) => [template.id, template]));
    // Added, deleted or another tab opened meanwhile: the list is the only truth.
    if (dropped.length !== byId.size || dropped.some((id) => !byId.has(id))) return state.templates;
    return dropped.map((id) => byId.get(id) as SketchTemplate);
  }, [dropped, state.templates]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const handleDragEnd = async ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const from = templates.findIndex((template) => template.id === active.id);
    const to = templates.findIndex((template) => template.id === over.id);
    if (from < 0 || to < 0) return;

    const order = arrayMove(templates, from, to).map((template) => template.id);
    setDropped(order);
    try {
      await actions.onReorder(order, String(active.id));
    } finally {
      setDropped(null);
    }
  };

  const activeId = state.editing?.template.id;
  return (
    <DndContext id="sketch-templates" sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
      <SortableContext items={templates.map((template) => template.id)} strategy={verticalListSortingStrategy}>
        <ul className="sketch-templates-list">
          {templates.map((template) => (
            <SketchTemplateItem
              key={template.id}
              template={template}
              active={template.id === activeId}
              edited={Boolean(state.editing?.edited)}
              busy={state.busy}
              canManage={canManage}
              actions={actions}
            />
          ))}
        </ul>
      </SortableContext>
    </DndContext>
  );
}
