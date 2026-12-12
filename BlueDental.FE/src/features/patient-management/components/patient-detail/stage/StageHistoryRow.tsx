import { useState, type ReactNode } from "react";
import { Button } from "antd";
import { t } from "@/lib/i18n";
import { formatShortDate } from "@/utils/format";
import type { StageStaffInput, TreatmentStageDto } from "@/features/treatment-management/api/stageApi";
import type { PatientImageDto } from "../../../api/patientImageApi";
import { StageEditPencil } from "./StageEditPencil";
import { NOTE_LIMIT } from "./StageForm";
import { StageHistoryShots } from "./StageHistoryShots";
import { StageHistoryTeeth } from "./StageHistoryTeeth";
import { StageLaboChip } from "./StageLaboParts";
import { StageNoteBullets } from "./StageNoteBullets";
import { StageNoteInput } from "./StageNoteInput";
import { StageRemarkCell } from "./StageRemarkCell";
import { StageStaffCell } from "./StageStaffCell";
import { StageRowActions, type StageHistoryLeaves, type StageRowHandlers } from "./StageRowActions";
import type { HistoryTooth, WarrantyState } from "./stageModel";

/** What every history row reads and calls, handed down once by the table. */
export interface StageRowKit extends StageRowHandlers {
  imagesOf: (stageId: string) => PatientImageDto[];
  savingNoteFor: string | null;
  savingRemarkFor: string | null;
  completingId: string | null;
  onSaveNote: (stage: TreatmentStageDto, note: string) => void;
  /** Ghi chú; resolves true once the server took it. */
  onSaveRemark: (stage: TreatmentStageDto, remark: string) => Promise<boolean>;
  savingStaffFor: string | null;
  /** Bác sĩ / Phụ tá / Bác sĩ hỗ trợ (R-1386); resolves true once the server took them. */
  onSaveStaff: (stage: TreatmentStageDto, staff: StageStaffInput) => Promise<boolean>;
  /** The red × on a công đoạn picture: asks before it goes. */
  onDeleteImage: (image: PatientImageDto) => void;
  /** Which of the reference's warranty controls a finished row shows. */
  warrantyOf: (stage: TreatmentStageDto) => WarrantyState;
  /** Every tooth of the row's service, each marked worked, done or neither. */
  historyTeethOf: (stage: TreatmentStageDto) => HistoryTooth[];
  /** The patient's Labo tab, behind "+n phiếu trước · Xem tất cả ›". */
  laboListHref: string;
}

/** The pencil that swaps a stage's note for an editor, in place. */
function NoteCell({
  stage,
  saving,
  editable,
  onSave,
  staff,
  children,
}: {
  stage: TreatmentStageDto;
  saving: boolean;
  editable: boolean;
  onSave: (note: string) => void;
  /** Bác sĩ / Phụ tá under the content, with their own pencil. */
  staff: ReactNode;
  /** The row's Labo chip and pictures, under the doctors. */
  children: ReactNode;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const editing = draft !== null;

  const handleSave = () => {
    if (draft === null) return;
    onSave(draft);
    setDraft(null);
  };

  return (
    <div>
      <div className="pd-stage-noteblock">
        <div className="pd-stage-notebar">
          {/* Open on continued rows, every edit logged (BA 2026-11-02; the
              reference drops the pencil there), shut once Hoàn thành is ticked
              (owner 2026-12-12, R-1386). */}
          {editable && !editing && (
            <StageEditPencil label={t("Patient:Misc:EditNote")} onClick={() => setDraft(stage.note ?? "")} />
          )}
        </div>

        {editing ? (
          <div className="pd-stage-noteedit">
            <StageNoteInput rows={4} value={draft} maxLength={NOTE_LIMIT} onChange={setDraft} />
            <div>
              <Button onClick={() => setDraft(null)}>{t("Patient:Misc:Cancel")}</Button>
              <Button type="primary" loading={saving} onClick={handleSave}>
                {t("Patient:Misc:Save")}
              </Button>
            </div>
          </div>
        ) : (
          <div className="pd-stage-note">
            <StageNoteBullets note={stage.note} />
          </div>
        )}
      </div>

      {staff}
      {children}
    </div>
  );
}

interface Props {
  stage: TreatmentStageDto;
  /**
   * The day's date, count and one jaw for all its công đoạn — on the day's
   * first row only; the rest leave Ngày empty (BA 2026-12-07).
   */
  day: { date: string; count: number; teeth: HistoryTooth[] } | null;
  /** The row's line was converted or cancelled; `can` is already cut down for it. */
  closed: boolean;
  can: StageHistoryLeaves;
  kit: StageRowKit;
}

/**
 * One công đoạn of LỊCH SỬ ĐIỀU TRỊ: Ngày (the day's first row carries the
 * date and the day's one jaw button), Nội dung điều trị, Ghi chú and Hành
 * động. Its service is written once, left of its run.
 */
export function StageHistoryRow({ stage, day, closed, can, kit }: Props) {
  // A công đoạn continued by a later one is history: its controls lock one by
  // one and Tạo Labo goes. The reference also fades the row; the owner dropped
  // that (2026-10-29), and data-superseded marks it, as aria-disabled would
  // announce its jaw button and pictures as disabled too.
  const { labo } = stage;
  // Hoàn thành ticked shuts the content, doctors and Ghi chú — admin too; un-
  // ticking opens them again (owner 2026-12-12, R-1386). The server refuses too.
  const editable = can.update && stage.completedAt === null;
  return (
    <div
      className="pd-stage-histrow"
      data-superseded={stage.isSuperseded}
      data-line-closed={closed}
      // A slip holds several lines and the history every slip's, so a row says
      // which line it belongs to, as the treatment table's data-row-key does.
      data-line-id={stage.treatmentServiceId}
      data-stage-id={stage.id}
    >
      <div className="pd-stage-histdate">
        {day && (
          <>
            <b>{formatShortDate(day.date)}</b>
            <small>{t("Patient:Stage:StageCount", day.count)}</small>
            <StageHistoryTeeth teeth={day.teeth} serviceName={stage.serviceName ?? stage.name} />
          </>
        )}
      </div>

      <NoteCell
        stage={stage}
        saving={kit.savingNoteFor === stage.id}
        editable={editable}
        onSave={(note) => kit.onSaveNote(stage, note)}
        staff={
          <StageStaffCell
            stage={stage}
            saving={kit.savingStaffFor === stage.id}
            editable={editable}
            onSave={(staff) => kit.onSaveStaff(stage, staff)}
          />
        }
      >
        {labo && (
          <StageLaboChip labo={labo} onView={can.laboRead ? () => kit.onOpenLabo(labo.orderId) : undefined} />
        )}
        <StageHistoryShots images={kit.imagesOf(stage.id)} canDelete={can.imageDelete} onDelete={kit.onDeleteImage} />
      </NoteCell>

      <StageRemarkCell
        stage={stage}
        saving={kit.savingRemarkFor === stage.id}
        editable={editable}
        onSave={(remark) => kit.onSaveRemark(stage, remark)}
      />

      <StageRowActions
        stage={stage}
        can={can}
        completing={kit.completingId === stage.id}
        warranty={kit.warrantyOf(stage)}
        handlers={kit}
        laboListHref={kit.laboListHref}
      />
    </div>
  );
}
