import { useMemo } from "react";
import { useTreatmentStages, type TreatmentStageDto } from "@/features/treatment-management/api/stageApi";
import {
  useTreatingPlans,
  type TreatmentPlanSlipDto,
  type TreatmentServiceDto,
} from "@/features/treatment-management/api/treatmentPlanApi";
import { byWorkedOrder } from "./stageModel";
import { byLineRun } from "./stageRuns";

interface Args {
  open: boolean;
  patientId: string;
  branchId: string;
  /** The slip the panel works on; its own copy wins over the list's. */
  plan: TreatmentPlanSlipDto | null;
}

/**
 * The công đoạn "Chi tiết phiếu" reads. The cards work on the open slip alone,
 * but LỊCH SỬ ĐIỀU TRỊ lists every service of the patient, whatever slip it is
 * on, and no longer narrows to the row picked above (BA 2026-12-07). The slips
 * are the ones the "Kế hoạch điều trị" tab shows the user (R-961), so the
 * history names no slip that tab hides.
 */
export function usePatientStageHistory({ open, patientId, branchId, plan }: Args) {
  const stagesQuery = useTreatmentStages(
    { patientId, clinicBranchId: branchId, maxResultCount: 1000 },
    open && Boolean(patientId) && Boolean(plan),
  );
  const plansQuery = useTreatingPlans(open ? patientId : "", branchId);

  const planById = useMemo(() => {
    const plans = new Map<string, TreatmentPlanSlipDto>();
    for (const each of plansQuery.data?.items ?? []) plans.set(each.id, each);
    if (plan) plans.set(plan.id, plan);
    return plans;
  }, [plansQuery.data, plan]);

  const lineById = useMemo(() => {
    const lines = new Map<string, TreatmentServiceDto>();
    for (const each of planById.values()) for (const line of each.services) lines.set(line.id, line);
    return lines;
  }, [planById]);

  /** Every công đoạn of the patient, newest first. */
  const allStages = useMemo(
    () => [...(stagesQuery.data?.items ?? [])].sort((a, b) => byWorkedOrder(b, a)),
    [stagesQuery.data],
  );
  /** The open slip's — what the cards, the forms and the warranty picks work on. */
  const planStages = useMemo(
    () => allStages.filter((stage) => stage.treatmentId === plan?.id),
    [allStages, plan?.id],
  );
  /** What LỊCH SỬ ĐIỀU TRỊ lists: the công đoạn of every slip the user sees. */
  const historyStages = useMemo(
    () => allStages.filter((stage) => stage.treatmentId !== null && planById.has(stage.treatmentId)),
    [allStages, planById],
  );
  const runs = useMemo(() => byLineRun(historyStages), [historyStages]);

  return {
    allStages,
    planStages,
    historyStages,
    runs,
    lineOf: (stage: TreatmentStageDto): TreatmentServiceDto | null =>
      lineById.get(stage.treatmentServiceId) ?? null,
    lineById,
    planOf: (stage: TreatmentStageDto): TreatmentPlanSlipDto | null =>
      (stage.treatmentId ? planById.get(stage.treatmentId) : undefined) ?? null,
  };
}
