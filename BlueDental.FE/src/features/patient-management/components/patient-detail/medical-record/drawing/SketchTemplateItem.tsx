import { memo, type CSSProperties } from "react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, Pencil, Trash2 } from "lucide-react";
import { t } from "@/lib/i18n";
import type { SketchTemplate, SketchTemplateActions } from "./SketchTemplateList";

interface Props {
  template: SketchTemplate;
  /** The template the page came from, and whether the page has moved on from it. */
  active: boolean;
  edited: boolean;
  busy: boolean;
  /** "Quản lý mẫu lược đồ": drag, rename and delete. */
  canManage: boolean;
  actions: Pick<SketchTemplateActions, "onUse" | "onRename" | "onDelete">;
}

/**
 * One saved template: a click puts it on the page. For whoever manages
 * templates, the grip, pencil and bin sit over the thumbnail's corner; the grip
 * is the only drag handle (R-1398), so picking a template never starts a drag.
 */
export const SketchTemplateItem = memo(function SketchTemplateItem({
  template,
  active,
  edited,
  busy,
  canManage,
  actions,
}: Props) {
  const sortable = useSortable({ id: template.id, disabled: !canManage });
  const style = {
    "--sketch-drag-transform": CSS.Translate.toString(sortable.transform) ?? "none",
    "--sketch-drag-transition": sortable.transition ?? "none",
  } as CSSProperties;
  const className = [
    "sketch-template",
    active && "sketch-template--active",
    sortable.isDragging && "sketch-template--dragging",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <li ref={sortable.setNodeRef} className={className} style={style} data-template-id={template.id}>
      <button
        type="button"
        className="sketch-template-pick"
        disabled={busy}
        title={template.name}
        aria-label={t("Patient:MedRecord:UseTemplate", template.name)}
        aria-current={active || undefined}
        onClick={() => actions.onUse(template)}
      >
        <img className="sketch-template-thumb" src={template.imageUrl} alt="" loading="lazy" draggable={false} />
        <span className="sketch-template-name">
          {active && edited && <span className="sketch-template-dot" title={t("Patient:MedRecord:UnsavedChanges")} />}
          {template.name}
        </span>
      </button>
      {canManage && (
        <div className="sketch-template-tools">
          <button
            type="button"
            ref={sortable.setActivatorNodeRef}
            className="sketch-template-tool sketch-template-tool--grip"
            title={t("Patient:MedRecord:DragToSort")}
            {...sortable.attributes}
            {...sortable.listeners}
            aria-label={`${t("Patient:MedRecord:DragToSort")} ${template.name}`}
          >
            <GripVertical size={14} />
          </button>
          <button
            type="button"
            className="sketch-template-tool"
            title={t("Patient:MedRecord:RenameTemplate")}
            aria-label={`${t("Patient:MedRecord:RenameTemplate")} ${template.name}`}
            onClick={() => actions.onRename(template)}
          >
            <Pencil size={14} />
          </button>
          <button
            type="button"
            className="sketch-template-tool sketch-template-tool--danger"
            title={t("Patient:MedRecord:DeleteTemplate")}
            aria-label={`${t("Patient:MedRecord:DeleteTemplate")} ${template.name}`}
            onClick={() => actions.onDelete(template)}
          >
            <Trash2 size={14} />
          </button>
        </div>
      )}
    </li>
  );
});
