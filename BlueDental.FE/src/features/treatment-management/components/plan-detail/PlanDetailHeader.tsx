import type { ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import type { PatientDto } from "@/features/patient-management/types/patient";
import { withBranch } from "@/lib/clinicBranch";
import { t } from "@/lib/i18n";
import type { TreatmentPlanSlipDto } from "../../api/treatmentPlanApi";

interface Props {
  patient: PatientDto;
  plan: TreatmentPlanSlipDto;
  branchId: string;
  /** "Hôm nay: dd/mm/yyyy" on Bảo hành (m366), just before the tabs. */
  today?: ReactNode;
  /** The slip's tabs, at the right end of the row (R-1369). */
  children: ReactNode;
}

/**
 * The round back arrow and the three-step breadcrumb the reference draws
 * above the slip: [code] - name › Kế hoạch điều trị › slip code, with the
 * slip's tabs at the right end of the same row (owner 2026-12-04, R-1369).
 */
export function PlanDetailHeader({ patient, plan, branchId, today, children }: Props) {
  const navigate = useNavigate();
  const patientPath = withBranch(`/patient/${patient.id}?tab=profile`, branchId);
  const plansPath = withBranch(`/patient/${patient.id}?tab=treatment-plan`, branchId);

  return (
    <div className="pdt-header">
      <button
        type="button"
        className="pdt-back"
        aria-label={t("Treatment:Common:GoBack")}
        onClick={() => navigate(plansPath)}
      >
        <ArrowLeft size={16} aria-hidden="true" />
      </button>
      <nav className="pdt-crumbs" aria-label={t("Treatment:Common:Breadcrumb")}>
        <Link className="pdt-crumb pdt-crumb--strong" to={patientPath}>
          [{patient.patientCode}] - {patient.fullName}
        </Link>
        <span className="pdt-crumb-sep" aria-hidden="true">
          &gt;
        </span>
        <Link className="pdt-crumb" to={plansPath}>
          {t("Treatment:Plan:TreatmentPlan")}
        </Link>
        <span className="pdt-crumb-sep" aria-hidden="true">
          &gt;
        </span>
        <span className="pdt-crumb pdt-crumb--strong pdt-crumb--current" aria-current="page">
          {plan.code}
        </span>
      </nav>
      <div className="pdt-header-aside">
        {today && <span className="pdt-header-today">{today}</span>}
        {children}
      </div>
    </div>
  );
}
