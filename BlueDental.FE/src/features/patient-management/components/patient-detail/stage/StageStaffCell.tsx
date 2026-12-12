import { useMemo, useState } from "react";
import { Button } from "antd";
import { FloatingLabel } from "@/components/FloatingLabel";
import { ServerSearchSelect, type ServerSearchOption } from "@/components/ServerSearchSelect";
import { assistantOptionsOn, dentistOptionsOn } from "@/hooks/usePickerOptions";
import { t } from "@/lib/i18n";
import type { StageStaffInput, TreatmentStageDto } from "@/features/treatment-management/api/stageApi";
import { StageEditPencil } from "./StageEditPencil";

interface Props {
  stage: TreatmentStageDto;
  saving: boolean;
  /** treatmentStage.update and Hoàn thành not ticked — otherwise it only reads. */
  editable: boolean;
  /** Resolves true once saved; a refused save keeps the editor and its picks. */
  onSave: (staff: StageStaffInput) => Promise<boolean>;
}

function kept(id: string | null, name: string | null): ServerSearchOption | null {
  return id && name ? { value: id, label: name } : null;
}

/**
 * Bác sĩ, Bác sĩ hỗ trợ and Phụ tá under Nội dung điều trị, with the pencil
 * that edits them in place (owner 2026-12-12, R-1386). The pickers offer staff
 * working on the công đoạn's Ngày điều trị, plus whoever the row names now.
 */
export function StageStaffCell({ stage, saving, editable, onSave }: Props) {
  const [draft, setDraft] = useState<StageStaffInput | null>(null);
  const day = stage.treatmentDate.slice(0, 10);
  const pickers = useMemo(
    () => ({
      doctor: dentistOptionsOn(day, kept(stage.staffId, stage.staffName)),
      assisting: dentistOptionsOn(day, kept(stage.secondStaffId, stage.secondStaffName)),
      assistant: assistantOptionsOn(day, kept(stage.subStaffId, stage.subStaffName)),
    }),
    [day, stage.staffId, stage.staffName, stage.secondStaffId, stage.secondStaffName, stage.subStaffId, stage.subStaffName],
  );

  const handleEdit = () =>
    setDraft({ staffId: stage.staffId, secondStaffId: stage.secondStaffId, subStaffId: stage.subStaffId });

  const handleSave = async () => {
    if (draft === null || !draft.staffId) return;
    if (await onSave(draft)) setDraft(null);
  };

  if (draft !== null) {
    return (
      <div className="pd-stage-noteedit pd-stage-staffedit">
        <FloatingLabel label={t("Patient:Staff:Doctor")} required floated={Boolean(draft.staffId)}>
          <ServerSearchSelect
            value={draft.staffId || undefined}
            valueLabel={draft.staffId === stage.staffId ? stage.staffName : null}
            useOptions={pickers.doctor}
            allowClear={false}
            aria-label={t("Patient:Staff:Doctor")}
            onChange={(value) => setDraft({ ...draft, staffId: value ?? "" })}
          />
        </FloatingLabel>
        <FloatingLabel label={t("Patient:Staff:Assistant")} floated={Boolean(draft.subStaffId)}>
          <ServerSearchSelect
            value={draft.subStaffId ?? undefined}
            valueLabel={draft.subStaffId === stage.subStaffId ? stage.subStaffName : null}
            useOptions={pickers.assistant}
            aria-label={t("Patient:Staff:Assistant")}
            onChange={(value) => setDraft({ ...draft, subStaffId: value ?? null })}
          />
        </FloatingLabel>
        <FloatingLabel label={t("Patient:Staff:AssistingDoctor")} floated={Boolean(draft.secondStaffId)}>
          <ServerSearchSelect
            value={draft.secondStaffId ?? undefined}
            valueLabel={draft.secondStaffId === stage.secondStaffId ? stage.secondStaffName : null}
            useOptions={pickers.assisting}
            aria-label={t("Patient:Staff:AssistingDoctor")}
            onChange={(value) => setDraft({ ...draft, secondStaffId: value ?? null })}
          />
        </FloatingLabel>
        <div>
          <Button disabled={saving} onClick={() => setDraft(null)}>
            {t("Patient:Misc:Cancel")}
          </Button>
          <Button type="primary" loading={saving} disabled={!draft.staffId} onClick={handleSave}>
            {t("Patient:Misc:Save")}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="pd-stage-staff">
      {editable && (
        <div className="pd-stage-notebar">
          <StageEditPencil label={t("Patient:Stage:EditStaff")} onClick={handleEdit} />
        </div>
      )}
      <div className="pd-stage-notemeta">
        <div>
          <p>
            {t("Patient:Staff:Doctor")}: <span>{stage.staffName ?? t("Patient:QuoteSheet:Empty")}</span>
          </p>
          {/* Bác sĩ hỗ trợ / Phụ tá only when someone is named (owner 2026-12-04, R-1370). */}
          {stage.secondStaffName && (
            <p>
              {t("Patient:Staff:AssistingDoctor")}: <span>{stage.secondStaffName}</span>
            </p>
          )}
        </div>
        {stage.subStaffName && (
          <p>
            {t("Patient:Staff:Assistant")}: <span>{stage.subStaffName}</span>
          </p>
        )}
      </div>
    </div>
  );
}
