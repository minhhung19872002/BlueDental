import type { PatientDto } from "../../types/patient";
import { TreatmentPlanPanel } from "@/features/treatment-management/components/TreatmentPlanPanel";
import { PatientAppointmentTab } from "./PatientAppointmentTab";
import { PatientConsultingTab } from "./PatientConsultingTab";
import { PatientImageTab } from "./image/PatientImageTab";
import { PatientDebtTab } from "./PatientDebtTab";
import { PatientPaymentSlipsTab } from "./PatientPaymentSlipsTab";
import { PatientProfileTab } from "./PatientProfileTab";
import { PatientCareTab } from "./care/PatientCareTab";
import { PatientLaboTab } from "./labo/PatientLaboTab";
import { PatientInvoiceTab, PatientPrescriptionTab } from "./PatientRecordTabs";

interface Props {
  activeTab: string;
  patient: PatientDto;
}

export function PatientDetailContent({ activeTab, patient }: Props) {
  const id = patient.id;
  switch (activeTab) {
    case "consulting":
      return <PatientConsultingTab patient={patient} />;
    case "treatment-plan":
      return (
        <section className="pd-pane pd-pane--fill">
          <TreatmentPlanPanel patientId={id} patient={patient} />
        </section>
      );
    case "payment-slips":
      return <PatientPaymentSlipsTab patientId={id} />;
    case "appointment":
      return <PatientAppointmentTab patientId={id} />;
    case "image":
      return (
        <section className="pd-pane">
          <PatientImageTab patientId={id} patientCode={patient.patientCode} />
        </section>
      );
    case "labo":
      return <PatientLaboTab patient={patient} />;
    case "prescription":
      return <PatientPrescriptionTab patient={patient} />;
    case "care":
      return <PatientCareTab patient={patient} />;
    case "invoice":
      return <PatientInvoiceTab patientId={id} />;
    case "debt-history":
      return <PatientDebtTab patientId={id} />;
    default:
      return <PatientProfileTab patient={patient} />;
  }
}
