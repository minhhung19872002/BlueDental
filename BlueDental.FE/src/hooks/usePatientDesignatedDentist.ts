import { useMutation, useQuery } from "@tanstack/react-query";
import { api } from "@/lib/axios";

export const patientDesignatedDentistKeys = {
  all: ["patient-designated-dentist"] as const,
  detail: (patientId: string) => ["patient-designated-dentist", patientId] as const,
};

interface PatientRow {
  designatedDentistId?: string | null;
}

/**
 * Bác sĩ chỉ định (F-99) — the doctor a new Tạo lịch hẹn fills in for this
 * patient, or null. Shared: the patient card sets it, the appointment editor
 * reads it, and features do not import each other.
 */
export function usePatientDesignatedDentist(patientId: string | undefined) {
  return useQuery({
    queryKey: patientDesignatedDentistKeys.detail(patientId ?? ""),
    queryFn: async (): Promise<string | null> => {
      const row = await api.get<PatientRow>(`/v1/app/patients/${patientId}`).then((r) => r.data);
      return row.designatedDentistId ?? null;
    },
    enabled: Boolean(patientId),
  });
}

/** Sets the record's Bác sĩ chỉ định, or takes it off with null. */
export function useSetPatientDesignatedDentist(patientId: string) {
  return useMutation({
    mutationFn: async (dentistId: string | null): Promise<string | null> => {
      const response = await api.put<PatientRow>(`/v1/app/patients/${patientId}/designated-dentist`, {
        dentistId,
      });
      return response.data.designatedDentistId ?? null;
    },
    // The editor and the Tiếp nhận follow-up read it under the patient entity.
    meta: { invalidates: ["patient"] },
  });
}
