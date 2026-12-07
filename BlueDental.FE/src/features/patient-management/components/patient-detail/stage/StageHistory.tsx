import type { Ref } from "react";
import { Button } from "antd";
import { HistoryOutlined, LockOutlined, PrinterOutlined } from "@ant-design/icons";
import { t } from "@/lib/i18n";
import {
  SERVICE_LINE_STATUS,
  type TreatmentServiceDto,
  type TreatmentServiceStatus,
} from "@/features/treatment-management/api/treatmentPlanApi";
import { StageHistoryRow, type StageRowKit } from "./StageHistoryRow";
import type { StageHistoryLeaves } from "./StageRowActions";
import { dayTeeth, isLineClosed } from "./stageModel";
import type { StageRun } from "./stageRuns";

export type { StageHistoryLeaves } from "./StageRowActions";
export type { StageRowKit } from "./StageHistoryRow";

interface Props {
  runs: StageRun[];
  total: number;
  /** Which leaves of Công đoạn (and Labo) the user holds; a missing one hides its control. */
  can: StageHistoryLeaves;
  /** What every row reads and calls. */
  kit: StageRowKit;
  /** The service line a run is of, on whatever slip — its code, name and status. */
  lineById: ReadonlyMap<string, TreatmentServiceDto>;
  /** "Lịch sử chỉnh sửa" of the whole slip; shown with can.delete. */
  onOpenChangeLog: () => void;
  /** "In lịch sử điều trị", left of Lịch sử chỉnh sửa (R-1369); left out without the print leaf. */
  onPrint?: () => void;
  /** The slip page watches the block to show its "back to top" button. */
  ref?: Ref<HTMLDivElement>;
}

/**
 * What a row of a converted or cancelled line still offers (BA 2026-11-10,
 * R-1186): looking — the Labo slip, the pictures, the jaw — and the admin's
 * "Xóa công đoạn" for a row written by mistake (owner's call). Nothing that
 * writes the treatment: no note or Ghi chú pencil, no Hoàn thành,
 * no Tạo Labo, no warranty.
 */
function closedLineLeaves(can: StageHistoryLeaves): StageHistoryLeaves {
  return {
    update: false,
    complete: false,
    warranty: false,
    labo: false,
    laboRead: can.laboRead,
    imageDelete: false,
    delete: can.delete,
  };
}

/** Why a row of a closed line is read-only, under its service's name. */
function ClosedLineNote({ status }: { status: TreatmentServiceStatus | null }) {
  return (
    <p className="pd-stage-date-lock pd-stage-line-lock">
      <LockOutlined aria-hidden="true" />
      {status === SERVICE_LINE_STATUS.Replaced
        ? t("Patient:Stage:LineReplacedLocked")
        : t("Patient:Stage:LineCancelledLocked")}
    </p>
  );
}

/** One run: the service written once, left of its days and their công đoạn. */
function StageHistoryRunBlock({
  run,
  line,
  can,
  kit,
}: {
  run: StageRun;
  line: TreatmentServiceDto | null;
  can: StageHistoryLeaves;
  kit: StageRowKit;
}) {
  const first = run.days[0].stages[0];
  const status = line?.status ?? null;
  const closed = isLineClosed(status);
  const rowCan = closed ? closedLineLeaves(can) : can;

  return (
    <div className="pd-stage-histrun" data-line-id={run.lineId}>
      <div className="pd-stage-histline">
        <p className="pd-stage-histservice">{first.serviceName ?? first.name}</p>
        {closed && <ClosedLineNote status={status} />}
      </div>
      <div className="pd-stage-histdays">
        {run.days.map((day) => (
          <div className="pd-stage-histday" key={day.key}>
            {day.stages.map((stage, index) => (
              <StageHistoryRow
                key={stage.id}
                stage={stage}
                day={
                  index === 0
                    ? { date: day.date, count: day.stages.length, teeth: dayTeeth(day.stages.map(kit.historyTeethOf)) }
                    : null
                }
                closed={closed}
                can={rowCan}
                kit={kit}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * "LỊCH SỬ ĐIỀU TRỊ" — every công đoạn of the patient, whatever slip (BA
 * 2026-12-07). Back-to-back công đoạn of one service share its cell, and the
 * date shows once over a day's rows, which is why the run is a grid inside a
 * grid rather than one flat table.
 */
export function StageHistory({ runs, total, can, kit, lineById, onOpenChangeLog, onPrint, ref }: Props) {
  return (
    <div className="pd-stage-history" ref={ref}>
      <header>
        <h4>{t("Patient:Tab:TreatmentHistory")}</h4>
        {(onPrint || can.delete) && (
          <div className="pd-stage-history-tools">
            {onPrint && (
              <Button icon={<PrinterOutlined />} onClick={onPrint}>
                {t("Patient:MedRecord:PrintHistory")}
              </Button>
            )}
            {can.delete && (
              <Button className="stage-log-open" icon={<HistoryOutlined />} onClick={onOpenChangeLog}>
                {t("Patient:StageLog:Title")}
              </Button>
            )}
          </div>
        )}
        <span>{t("Patient:Stage:StageCount", total)}</span>
      </header>
      {runs.length === 0 ? (
        <p className="pd-stage-history--empty">{t("Patient:Stage:Empty")}</p>
      ) : (
        <div className="pd-stage-histscroll">
          <div className="pd-stage-histgrid">
            <div className="pd-stage-histhead">
              <div>{t("Patient:Plan:ServiceAndTooth")}</div>
              <div>{t("Patient:Misc:Date")}</div>
              <div>{t("Patient:Stage:TreatmentContent")}</div>
              <div>{t("Patient:Stage:Remark")}</div>
              <div>{t("Patient:Misc:Actions")}</div>
            </div>

            {runs.map((run) => (
              <StageHistoryRunBlock
                key={run.key}
                run={run}
                line={lineById.get(run.lineId) ?? null}
                can={can}
                kit={kit}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
