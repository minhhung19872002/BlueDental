import { useMemo } from "react";
import { toast } from "sonner";
import { FloatingLabel } from "@/components/FloatingLabel";
import { SearchSelect } from "@/components/SearchSelect";
import {
  usePatientDesignatedDentist,
  useSetPatientDesignatedDentist,
} from "@/hooks/usePatientDesignatedDentist";
import { useDentistStaffOptions } from "@/hooks/useStaffOptions";
import { extractApiError } from "@/lib/apiError";
import { notifyError } from "@/lib/notify";
import { t } from "@/lib/i18n";

interface Props {
  patientId: string;
  /** Patient.Update — the same right as the card's pencil. */
  editable: boolean;
}

/**
 * "Bác sĩ chỉ định" under the nearest appointment (F-99): the doctor a new
 * Tạo lịch hẹn fills in for this patient. Only a default — the editor lets the
 * user pick someone else, and bookings already made keep their doctor.
 */
export function DesignatedDoctorPicker({ patientId, editable }: Props) {
  const designated = usePatientDesignatedDentist(patientId);
  // Every active doctor, not only those working today: the choice outlives any one day.
  const dentists = useDentistStaffOptions();
  const save = useSetPatientDesignatedDentist(patientId);

  const value = designated.data ?? undefined;
  const options = useMemo(() => {
    const listed = dentists.data ?? [];
    // A doctor since deactivated still shows, so the card never prints a raw id.
    if (!value || !dentists.data || listed.some((o) => o.value === value)) return listed;
    return [...listed, { value, label: t("Patient:DesignatedDoctorInactive") }];
  }, [dentists.data, value]);

  const handleChange = async (dentistId?: string) => {
    const next = dentistId ?? null;
    if (next === (designated.data ?? null)) return;
    try {
      await save.mutateAsync(next);
      toast.success(t(next ? "Patient:DesignatedDoctorSaved" : "Patient:DesignatedDoctorCleared"));
    } catch (error) {
      notifyError(extractApiError(error));
    }
  };

  return (
    <FloatingLabel
      label={t("Patient:DesignatedDoctorLabel")}
      floated={Boolean(value)}
      className="pd-designated-doctor-picker"
    >
      <SearchSelect
        value={value}
        options={options}
        allowClear
        disabled={!editable || save.isPending || designated.isLoading}
        emptyText={t("Patient:DoctorNotFound")}
        onChange={(dentistId) => void handleChange(dentistId)}
      />
    </FloatingLabel>
  );
}
