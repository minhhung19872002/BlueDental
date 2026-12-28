import { ConfirmDeleteDialog } from "@/components/ConfirmDeleteDialog";
import { t } from "@/lib/i18n";
import { ProcedureStepsNameDialog } from "./ProcedureStepsNameDialog";
import { ProcedureStepsPopup } from "./ProcedureStepsPopup";
import type { SheetProcedureSteps as Steps } from "./useSheetProcedureSteps";
import "./procedure-steps.css";

interface Props {
  steps: Pick<Steps, "popup" | "naming" | "deleting">;
}

/** The list under the TRÌNH TỰ button and the asks it leads to: name, delete (R-1397). */
export function SheetProcedureSteps({ steps }: Props) {
  const { popup, naming, deleting } = steps;
  return (
    <>
      <ProcedureStepsPopup popup={popup} />
      {naming && <ProcedureStepsNameDialog dialog={naming} />}
      <ConfirmDeleteDialog
        open={deleting !== null}
        noun={t("Patient:MedRecord:ProcedureStepsNoun")}
        question={deleting ? t("Patient:MedRecord:ProcedureStepsDeleteQuestion", deleting.template.name) : undefined}
        note={t("Patient:MedRecord:ProcedureStepsDeleteNote")}
        pending={deleting?.pending}
        onConfirm={() => deleting?.onConfirm()}
        onClose={() => deleting?.onClose()}
      />
    </>
  );
}
