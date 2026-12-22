import { LoadingOutlined } from "@ant-design/icons";
import { RefreshCw, X } from "lucide-react";
import { t } from "@/lib/i18n";
import type { SketchTemplate } from "./SketchTemplateList";

export interface TemplateEditing {
  template: SketchTemplate;
  /** The page has moved on from the template since it was picked, saved or last updated. */
  edited: boolean;
  updating: boolean;
}

interface Props {
  editing: TemplateEditing;
  /** Something is on the page, and nothing is being read or saved. */
  canSave: boolean;
  onUpdate: () => void;
  onUnlink: () => void;
}

/**
 * "Đang sửa mẫu" (R-1395), for whoever manages templates: which template the
 * page came from, whether it has been changed since, "Cập nhật mẫu" to put the
 * page back into that template, and × to stop — so a new template is started
 * from what is drawn without clearing the page.
 */
export function SketchTemplateEditing({ editing, canSave, onUpdate, onUnlink }: Props) {
  const { template, edited, updating } = editing;
  const stateClass = edited ? "sketch-editing-state sketch-editing-state--edited" : "sketch-editing-state";

  return (
    <section className="sketch-editing" aria-label={t("Patient:MedRecord:EditingTemplate")}>
      <div className="sketch-editing-head">
        <span className="sketch-editing-label">{t("Patient:MedRecord:EditingTemplate")}</span>
        <button
          type="button"
          className="sketch-template-tool sketch-editing-close"
          title={t("Patient:MedRecord:StopEditingTemplate")}
          aria-label={t("Patient:MedRecord:StopEditingTemplate")}
          disabled={updating}
          onClick={onUnlink}
        >
          <X size={14} />
        </button>
      </div>
      <strong className="sketch-editing-name" title={template.name}>
        {template.name}
      </strong>
      <span className={stateClass} role="status">
        {t(edited ? "Patient:MedRecord:UnsavedChanges" : "Patient:MedRecord:NoTemplateChanges")}
      </span>
      <button
        type="button"
        className="sketch-template-btn sketch-template-btn--primary"
        disabled={!edited || !canSave || updating}
        onClick={onUpdate}
      >
        {updating ? <LoadingOutlined /> : <RefreshCw size={16} />}
        {t("Patient:MedRecord:UpdateTemplate")}
      </button>
    </section>
  );
}
