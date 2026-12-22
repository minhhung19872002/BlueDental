import { ConfirmDeleteDialog } from "@/components/ConfirmDeleteDialog";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { t } from "@/lib/i18n";
import { SketchTemplateNameDialog } from "./SketchTemplateNameDialog";
import type { SketchTemplatesWorkflow } from "./useSketchTemplates";

interface Props {
  workflow: Pick<SketchTemplatesWorkflow, "replace" | "naming" | "deleting">;
}

/** The asks around the templates: replace what is drawn, name a template, delete one (R-1395). */
export function SketchTemplateDialogs({ workflow }: Props) {
  const { replace, naming, deleting } = workflow;
  return (
    <>
      <ConfirmDialog
        open={replace.open}
        title={t("Patient:MedRecord:ReplaceDrawingQuestion")}
        message={
          replace.unsavedTemplate
            ? t("Patient:MedRecord:ReplaceEditedTemplateNote", replace.unsavedTemplate)
            : t("Patient:MedRecord:ReplaceDrawingNote")
        }
        confirmLabel={t("Patient:MedRecord:Replace")}
        cancelLabel={t("Patient:Misc:CancelVN")}
        onConfirm={replace.onConfirm}
        onClose={replace.onClose}
      />
      {naming && <SketchTemplateNameDialog {...naming} />}
      <ConfirmDeleteDialog
        open={deleting !== null}
        noun={t("Patient:MedRecord:TemplateNoun")}
        question={deleting ? t("Patient:MedRecord:DeleteTemplateQuestion", deleting.template.name) : undefined}
        note={t("Patient:MedRecord:DeleteTemplateNote")}
        pending={deleting?.pending}
        onConfirm={() => deleting?.onConfirm()}
        onClose={() => deleting?.onClose()}
      />
    </>
  );
}
