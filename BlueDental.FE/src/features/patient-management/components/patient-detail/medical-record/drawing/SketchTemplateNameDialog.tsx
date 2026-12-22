import { useState } from "react";
import { Input } from "antd";
import { AppDialog } from "@/components/AppDialog";
import { t } from "@/lib/i18n";

/** The server's limit (MedicalRecordDrawingTemplate.MaxNameLength). */
export const TEMPLATE_NAME_MAX = 128;

export type TemplateNaming = { mode: "create" } | { mode: "rename"; id: string; name: string };

interface Props {
  naming: TemplateNaming;
  saving: boolean;
  /** Resolves once saved; the dialog stays open when it throws, so the name can be fixed. */
  onSubmit: (name: string) => void;
  onClose: () => void;
}

/**
 * Names a template, for "Lưu làm mẫu" or to rename one (R-1395). The name is
 * trimmed; one already used by another template is refused by the server.
 * Mounted only while open, so it starts from the template's own name.
 */
export function SketchTemplateNameDialog({ naming, saving, onSubmit, onClose }: Props) {
  const [name, setName] = useState(naming.mode === "rename" ? naming.name : "");
  const trimmed = name.trim();
  const unchanged = naming.mode === "rename" && trimmed === naming.name;
  const canSave = trimmed.length > 0 && !unchanged && !saving;

  const handleSubmit = () => {
    if (canSave) onSubmit(trimmed);
  };

  return (
    <AppDialog
      open
      centered
      width={440}
      title={t(naming.mode === "create" ? "Patient:MedRecord:SaveTemplateTitle" : "Patient:MedRecord:RenameTemplateTitle")}
      canSave={canSave}
      saving={saving}
      cancelLabel={t("Patient:Misc:CancelVN")}
      onSave={handleSubmit}
      onClose={onClose}
    >
      <label className="sketch-template-field">
        <span className="sketch-template-label">
          {t("Patient:MedRecord:TemplateName")} <span className="bd-required-mark">*</span>
        </span>
        <Input
          autoFocus
          value={name}
          maxLength={TEMPLATE_NAME_MAX}
          showCount
          status={name && !trimmed ? "error" : undefined}
          onChange={(event) => setName(event.target.value)}
          onPressEnter={handleSubmit}
        />
      </label>
      {name && !trimmed && <p className="sketch-template-error">{t("Patient:MedRecord:TemplateNameRequired")}</p>}
      {naming.mode === "create" && <p className="sketch-template-note">{t("Patient:MedRecord:SaveTemplateNote")}</p>}
    </AppDialog>
  );
}
