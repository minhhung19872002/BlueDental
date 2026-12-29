import { useRef, type ChangeEvent } from "react";
import { Spin } from "antd";
import { ImagePlus, Save } from "lucide-react";
import { SegmentedTabs } from "@/components/SegmentedTabs/SegmentedTabs";
import { t } from "@/lib/i18n";
import type { DrawingTemplateSide } from "../../../../api/drawingTemplateApi";
import { SketchTemplateEditing, type TemplateEditing } from "./SketchTemplateEditing";
import { SketchTemplateItems } from "./SketchTemplateItems";
import { PICTURE_ACCEPT } from "./sketchPicture";
import { TEMPLATE_TABS, templateTabLabel, type TemplateTab } from "./sketchTemplateSides";

export interface SketchTemplate {
  id: string;
  name: string;
  imageUrl: string;
  side: DrawingTemplateSide;
}

export interface SketchTemplateListState {
  /** The open tab, and its templates top first. */
  tab: TemplateTab;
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
  onTabChange: (tab: TemplateTab) => void;
  /** The open tab as it looks after a drop; resolves once the server has answered. */
  onReorder: (order: string[], movedId: string) => Promise<void>;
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
 *
 * R-1398: the saved templates are split into two tabs, Trái and Phải, each in
 * its own order, which whoever manages templates drags into place.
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
      <div role="group" aria-label={t("Patient:MedRecord:TemplateTabs")}>
        <SegmentedTabs
          className="sketch-template-tabs"
          items={TEMPLATE_TABS.map((tab) => ({ key: tab, label: templateTabLabel(tab) }))}
          activeKey={state.tab}
          onChange={actions.onTabChange}
        />
      </div>
      {/* Only the list scrolls, never the dialog. */}
      <div className="sketch-templates-scroll">
        <Spin spinning={loading}>
          <SketchTemplateItems state={state} canManage={canManage} actions={actions} />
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
