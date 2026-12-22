import { useRef, type ChangeEvent } from "react";
import { Spin } from "antd";
import { ImagePlus, Pencil, Save, Trash2 } from "lucide-react";
import { t } from "@/lib/i18n";
import { SketchTemplateEditing, type TemplateEditing } from "./SketchTemplateEditing";
import { PICTURE_ACCEPT } from "./sketchPicture";

export interface SketchTemplate {
  id: string;
  name: string;
  imageUrl: string;
}

export interface SketchTemplateListState {
  templates: SketchTemplate[];
  loading: boolean;
  failed: boolean;
  /** The page is still opening, or a picture is being read: nothing new goes on it yet. */
  busy: boolean;
  /** The template the page came from or was last saved as, if it is still in the list. */
  editing: TemplateEditing | null;
}

export interface SketchTemplateActions {
  onUpload: (file: File) => void;
  onSave: () => void;
  onUse: (template: SketchTemplate) => void;
  /** "Cập nhật mẫu": the template being edited takes the page as it is now. */
  onUpdate: () => void;
  /** The page is no longer tied to the template it came from. */
  onUnlink: () => void;
  onRename: (template: SketchTemplate) => void;
  onDelete: (template: SketchTemplate) => void;
}

interface Props {
  state: SketchTemplateListState;
  /** "Quản lý mẫu lược đồ" — save, rename and delete; everyone else only picks. */
  canManage: boolean;
  /** Something is on the page to save. */
  canSave: boolean;
  actions: SketchTemplateActions;
}

/**
 * The column on the left of the drawing pad (R-1395): "Tải ảnh lên"; for
 * whoever manages templates, the template being edited with "Cập nhật mẫu",
 * and "Lưu làm mẫu" (or "Lưu thành mẫu mới" while one is being edited); then
 * the saved templates — one click puts one on the page, and the one it came
 * from stays picked out.
 */
export function SketchTemplateList({ state, canManage, canSave, actions }: Props) {
  const fileInput = useRef<HTMLInputElement>(null);
  const { templates, loading, failed, busy, editing } = state;

  // Reset, so the same file picked again is read again.
  const handleFile = (event: ChangeEvent<HTMLInputElement>) => {
    const [file] = event.target.files ?? [];
    event.target.value = "";
    if (file) actions.onUpload(file);
  };

  return (
    <aside className="sketch-templates" aria-label={t("Patient:MedRecord:Templates")}>
      <div className="sketch-templates-actions">
        <button type="button" className="sketch-template-btn" disabled={busy} onClick={() => fileInput.current?.click()}>
          <ImagePlus size={16} />
          {t("Patient:MedRecord:UploadImage")}
        </button>
        <input ref={fileInput} type="file" hidden accept={PICTURE_ACCEPT} onChange={handleFile} />
        {canManage && editing && (
          <SketchTemplateEditing editing={editing} canSave={canSave && !busy} onUpdate={actions.onUpdate} onUnlink={actions.onUnlink} />
        )}
        {canManage && (
          <button type="button" className="sketch-template-btn" disabled={busy || !canSave} onClick={actions.onSave}>
            <Save size={16} />
            {t(editing ? "Patient:MedRecord:SaveAsNewTemplate" : "Patient:MedRecord:SaveAsTemplate")}
          </button>
        )}
      </div>

      <h3 className="sketch-templates-title">{t("Patient:MedRecord:Templates")}</h3>
      {/* Only the list scrolls, never the dialog. */}
      <div className="sketch-templates-scroll">
        <Spin spinning={loading}>
          <TemplateItems state={state} canManage={canManage} actions={actions} />
        </Spin>
        {failed && <p className="sketch-templates-empty">{t("Patient:MedRecord:TemplatesLoadFailed")}</p>}
        {!loading && !failed && templates.length === 0 && (
          <div className="sketch-templates-empty">
            <strong>{t("Patient:MedRecord:NoTemplates")}</strong>
            <span>{t(canManage ? "Patient:MedRecord:NoTemplatesHintAdmin" : "Patient:MedRecord:NoTemplatesHint")}</span>
          </div>
        )}
      </div>
    </aside>
  );
}

function TemplateItems({ state, canManage, actions }: Omit<Props, "canSave">) {
  const active = state.editing?.template.id;
  return (
    <ul className="sketch-templates-list">
      {state.templates.map((template) => (
        <li key={template.id} className={template.id === active ? "sketch-template sketch-template--active" : "sketch-template"}>
          <button
            type="button"
            className="sketch-template-pick"
            disabled={state.busy}
            title={template.name}
            aria-label={t("Patient:MedRecord:UseTemplate", template.name)}
            aria-current={template.id === active || undefined}
            onClick={() => actions.onUse(template)}
          >
            <img className="sketch-template-thumb" src={template.imageUrl} alt="" loading="lazy" draggable={false} />
            <span className="sketch-template-name">
              {template.id === active && state.editing?.edited && (
                <span className="sketch-template-dot" title={t("Patient:MedRecord:UnsavedChanges")} />
              )}
              {template.name}
            </span>
          </button>
          {canManage && (
            <div className="sketch-template-tools">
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
      ))}
    </ul>
  );
}
