import { useState } from "react";
import { Input, Radio, type RadioChangeEvent } from "antd";
import { AppDialog } from "@/components/AppDialog";
import { t } from "@/lib/i18n";
import { DRAWING_TEMPLATE_SIDE, type DrawingTemplateSide } from "../../../../api/drawingTemplateApi";
import { TEMPLATE_TABS, templateTabLabel } from "./sketchTemplateSides";

/** The server's limit (MedicalRecordDrawingTemplate.MaxNameLength). */
export const TEMPLATE_NAME_MAX = 128;

/** `side` is the tab it starts on: the open tab for a new template, its own tab for one being edited. */
export type TemplateNaming =
  | { mode: "create"; side: DrawingTemplateSide }
  | { mode: "rename"; id: string; name: string; side: DrawingTemplateSide };

interface Props {
  naming: TemplateNaming;
  saving: boolean;
  /** Resolves once saved; the dialog stays open when it throws, so the name can be fixed. */
  onSubmit: (name: string, side: DrawingTemplateSide) => void;
  onClose: () => void;
}

/**
 * Names a template and picks its tab, for "Lưu làm mẫu" or to edit one
 * (R-1395, tab R-1398). The name is trimmed; one already used by another
 * template is refused by the server. A template moved to the other tab goes on
 * top there. Mounted only while open, so it starts from the template's own name.
 */
export function SketchTemplateNameDialog({ naming, saving, onSubmit, onClose }: Props) {
  const [name, setName] = useState(naming.mode === "rename" ? naming.name : "");
  const [side, setSide] = useState<DrawingTemplateSide>(naming.side);
  const trimmed = name.trim();
  const unchanged = naming.mode === "rename" && trimmed === naming.name && side === naming.side;
  const canSave = trimmed.length > 0 && !unchanged && !saving;

  const handleSubmit = () => {
    if (canSave) onSubmit(trimmed, side);
  };
  const handleSide = (event: RadioChangeEvent) => setSide(event.target.value as DrawingTemplateSide);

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
      <div className="sketch-template-field sketch-template-field--side">
        <span className="sketch-template-label" id="sketch-template-side-label">
          {t("Patient:MedRecord:TemplateSide")}
        </span>
        <Radio.Group value={side} onChange={handleSide} aria-labelledby="sketch-template-side-label">
          {TEMPLATE_TABS.map((tab) => (
            <Radio key={tab} value={DRAWING_TEMPLATE_SIDE[tab]}>
              {templateTabLabel(tab)}
            </Radio>
          ))}
        </Radio.Group>
      </div>
      {naming.mode === "create" && <p className="sketch-template-note">{t("Patient:MedRecord:SaveTemplateNote")}</p>}
    </AppDialog>
  );
}
