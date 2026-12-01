import { useEffect, useMemo, useRef } from "react";
import { usePatientDesignatedDentist } from "@/hooks/usePatientDesignatedDentist";
import { useDentistList } from "@/features/staff/api/staffQueries";

interface Args {
  /** Only a new booking is filled in; an existing one keeps its doctor. */
  active: boolean;
  patientId: string;
  doctorId: string;
  /** "YYYY-MM-DD" — the day being booked. */
  date: string;
  setDoctor: (doctorId: string) => void;
}

interface DesignatedDoctor {
  id: string;
  name: string;
}

/**
 * Bác sĩ chỉ định in Tạo lịch hẹn and Tạo tiếp nhận (F-99, BA 2026-12-01).
 *
 * Picking a patient fills Bác sĩ with the record's designated doctor when the
 * field is still empty — a doctor the user or the calendar column chose stays.
 * The user may change it. A doctor the editor itself filled in follows the
 * patient: switching patient swaps it for the new one's, or empties it.
 *
 * The day's list leaves out doctors OFF that day, which would silently blank
 * the filled-in name; instead `kept` keeps it listed and `offOnDate` tells the
 * editor to refuse Lưu until another doctor or day is picked.
 */
export function useDesignatedDoctorAutofill({ active, patientId, doctorId, date, setDoctor }: Args) {
  const designatedQuery = usePatientDesignatedDentist(active ? patientId || undefined : undefined);
  // Every active doctor: a designated doctor since deactivated is never filled in.
  const { data: allDentists } = useDentistList();
  const dayList = useDentistList(active && date ? date : undefined);

  const designated = useMemo<DesignatedDoctor | null>(() => {
    const id = designatedQuery.data;
    if (!id || !allDentists) return null;
    const dentist = allDentists.find((d) => d.id === id);
    return dentist ? { id, name: dentist.name } : null;
  }, [designatedQuery.data, allDentists]);

  const filled = useRef<{ patientId: string; doctorId: string } | null>(null);
  const loaded = designatedQuery.isSuccess && Boolean(allDentists);

  useEffect(() => {
    if (!active) {
      filled.current = null;
      return;
    }
    if (!patientId || !loaded || filled.current?.patientId === patientId) return;

    const ownFill = filled.current && filled.current.doctorId === doctorId;
    if (doctorId && !ownFill) {
      // Someone else chose this doctor: leave it, and do not fill later either.
      filled.current = { patientId, doctorId: "" };
      return;
    }
    const next = designated?.id ?? "";
    filled.current = { patientId, doctorId: next };
    if (next !== doctorId) setDoctor(next);
  }, [active, patientId, loaded, designated, doctorId, setDoctor]);

  const dayChecked = dayList.isSuccess && !dayList.isPlaceholderData && !dayList.isFetching;
  const isDesignatedPick = active && Boolean(designated) && doctorId === designated?.id;
  const offOnDate =
    isDesignatedPick && dayChecked && !(dayList.data ?? []).some((d) => d.id === designated?.id);

  return {
    /** Listed in the picker even on a day the doctor is OFF, so the name stays. */
    kept: isDesignatedPick ? designated : null,
    offOnDate,
  };
}
