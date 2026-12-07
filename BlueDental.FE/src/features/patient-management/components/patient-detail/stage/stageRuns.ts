import type { TreatmentStageDto } from "@/features/treatment-management/api/stageApi";

/** One Ngày điều trị of a run — the date shows once over its công đoạn. */
export interface StageDay {
  key: string;
  date: string;
  stages: TreatmentStageDto[];
}

/**
 * Back-to-back công đoạn of one service line, newest first. LỊCH SỬ ĐIỀU TRỊ
 * writes the service once over them (BA 2026-12-07); the same line comes back
 * as a new run when another line was worked in between.
 */
export interface StageRun {
  key: string;
  lineId: string;
  days: StageDay[];
}

/** `stages` must already be in history order, newest first. */
export function byLineRun(stages: TreatmentStageDto[]): StageRun[] {
  const runs: StageRun[] = [];

  for (const stage of stages) {
    const run = runs[runs.length - 1];
    if (run?.lineId !== stage.treatmentServiceId) {
      runs.push({
        key: stage.id,
        lineId: stage.treatmentServiceId,
        days: [{ key: stage.treatmentDate, date: stage.treatmentDate, stages: [stage] }],
      });
      continue;
    }

    const day = run.days[run.days.length - 1];
    if (day.key === stage.treatmentDate) day.stages.push(stage);
    else run.days.push({ key: stage.treatmentDate, date: stage.treatmentDate, stages: [stage] });
  }

  return runs;
}
