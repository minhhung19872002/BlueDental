import { useState } from "react";
import { Input } from "antd";
import { AppDialog } from "@/components/AppDialog";
import { t } from "@/lib/i18n";
import type { StepsNamingDialog } from "./useSheetProcedureSteps";

/** The server's limit (MedicalRecordProcedureStepTemplate.MaxNameLength). */
export const PROCEDURE_STEPS_NAME_MAX = 128;

interface Props {
  dialog: StepsNamingDialog;
}

/**
 * "Tên trình tự phẫu thuật/ thủ thuật" (R-1397): names the cell's lines for
 * "Lưu", or names them again for "Cập nhật" — which keeps the lines as they
 * are now even when the name stays. A name another one already has is refused
 * by the server, and the dialog stays open to change it. Mounted only while
 * open, so it starts from the picked one's name.
 */
export function ProcedureStepsNameDialog({ dialog }: Props) {
  const { naming, saving, onSubmit, onClose } = dialog;
  const [name, setName] = useState(naming.mode === "update" ? naming.template.name : "");
  const trimmed = name.trim();
  const canSave = trimmed.length > 0 && !saving;

  const handleSubmit = () => {
    if (canSave) onSubmit(trimmed);
  };

  return (
    <AppDialog
      open
      centered
      width={440}
      title={t("Patient:MedRecord:ProcedureStepsNameTitle")}
      canSave={canSave}
      saving={saving}
      cancelLabel={t("Patient:Misc:CancelVN")}
      onSave={handleSubmit}
      onClose={onClose}
    >
      <label className="mr-steps-field">
        <span className="mr-steps-field-label">
          {t("Patient:MedRecord:ProcedureStepsName")} <span className="bd-required-mark">*</span>
        </span>
        <Input
          autoFocus
          value={name}
          maxLength={PROCEDURE_STEPS_NAME_MAX}
          showCount
          placeholder={t("Patient:MedRecord:ProcedureStepsNamePlaceholder")}
          status={name && !trimmed ? "error" : undefined}
          onChange={(event) => setName(event.target.value)}
          onPressEnter={handleSubmit}
        />
      </label>
      {name && !trimmed && <p className="mr-steps-field-error">{t("Patient:MedRecord:ProcedureStepsNameRequired")}</p>}
      <p className="mr-steps-field-note">{t("Patient:MedRecord:ProcedureStepsSaveNote")}</p>
    </AppDialog>
  );
}
