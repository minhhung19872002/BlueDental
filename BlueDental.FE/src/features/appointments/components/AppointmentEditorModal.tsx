import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import dayjs from "dayjs";
import { useQueryClient } from "@tanstack/react-query";
import { AppDialog } from "@/components/AppDialog";
import { DentistOverlapDialog } from "@/components/DentistOverlapDialog";
import { useDentistOverlapConfirm } from "@/hooks/useDentistOverlapConfirm";
// The dialog carries its own styling: it opens from the calendar *and* from a
// patient's record, and the record's page does not import the calendar's CSS.
// Without this the modal renders full-width with its two columns collapsed.
import "./calendar.css";
import { useAppointment } from "../api/appointmentQueries";
import { useAppointmentSeriesDialog } from "../hooks/useAppointmentSeriesDialog";
import { useBookableDoctorOptions } from "../hooks/useBookableDoctorOptions";
import { useDesignatedDoctorAutofill } from "@/hooks/useDesignatedDoctorAutofill";
import { useSaveAppointment } from "../hooks/useSaveAppointment";
import { useSlotPickHandler } from "../hooks/useSlotPickHandler";
import { APPOINTMENT_STATUSES, type AppointmentStatus } from "../types/appointment";
import type { AppointmentEditorValues } from "../types/appointmentEditor";
import { useClinicBranches } from "@/features/organizations/api";
import { useCurrentBranchId } from "@/lib/clinicBranch";
import { t } from "@/lib/i18n";
import { PatientEditorDialog } from "@/features/patient-management/components/PatientEditorDialog";
import type { PatientDto, PatientPrefill } from "@/features/patient-management/types/patient";
import { AppointmentEditorForm } from "./AppointmentEditorForm";
import { buildSeriesSlots } from "./appointmentSeriesSlots";
import { isWaitingPatient } from "./day-timeline/blockState";
import { STATUS_GROUP } from "./appointmentStatusOptions";

/**
 * `storedStatus` is the edited booking's group: moving it to Đã huỷ needs a
 * written reason (bug list #16), one already cancelled keeps the one it has.
 */
const buildSchema = (storedStatus?: AppointmentStatus) =>
  z.object({
    patientId: z.string().min(1, t("Appointment:Form:SelectPatientRequired")),
    branchId: z.string().min(1, t("Appointment:Form:SelectBranchRequired")),
    doctorId: z.string().min(1, t("Appointment:Form:SelectDoctorRequired")),
    date: z.string().min(1, t("Appointment:Form:SelectDateRequired")),
    startTime: z.string().min(1, t("Appointment:Form:SelectTimeRequired")),
    durationMinutes: z.number().int().min(15),
    // Plain strings, not `.optional().default()`: that makes zod's input type
    // differ from its output type, and react-hook-form's resolver generics then
    // refuse the form values. The form always supplies all three.
    content: z.string(),
    star: z.string().nullable(),
    notes: z.string(),
    status: z.enum(APPOINTMENT_STATUSES),
    cancelNote: z.string(),
  }).superRefine((values, ctx) => {
    if (values.status === "cancelled" && storedStatus !== "cancelled" && !values.cancelNote.trim()) {
      ctx.addIssue({ code: "custom", path: ["cancelNote"], message: t("Common:CancelReasonRequired") });
    }
  });

interface Props {
  open: boolean;
  appointmentId?: string | null;
  initialDate?: string;
  initialTime?: string;
  initialDoctorId?: string;
  /**
   * Opened from a patient's own record: the patient is already known, so the
   * form seeds it and `lockPatient` stops it being changed — the reference
   * greys the field out in exactly that case.
   */
  initialPatientId?: string;
  initialReason?: string;
  lockPatient?: boolean;
  /** What the "+" beside Bệnh nhân fills into a new record — the Zalo customer's name and phone (R-1030). */
  newPatientPrefill?: PatientPrefill;
  onClose: () => void;
  /** `patientId` is the patient the booking was saved for — the Zalo inbox links its conversation to it. */
  onSuccess?: (saved: { patientId: string }) => void;
}

export function AppointmentEditorModal({
  open,
  appointmentId,
  initialDate,
  initialTime,
  initialDoctorId,
  initialPatientId,
  initialReason,
  lockPatient,
  newPatientPrefill,
  onClose,
  onSuccess,
}: Props) {
  const [newPatientOpen, setNewPatientOpen] = useState(false);
  const isEdit = Boolean(appointmentId);
  const { save, saving } = useSaveAppointment(appointmentId);
  const overlap = useDentistOverlapConfirm();
  const currentBranchId = useCurrentBranchId();

  const { data: existingAppt } = useAppointment(appointmentId ?? "");
  const { data: branches } = useClinicBranches(true);

  const storedStatus = existingAppt ? STATUS_GROUP[existingAppt.status] : undefined;
  const resolver = useMemo(() => zodResolver(buildSchema(storedStatus)), [storedStatus]);
  const { control, handleSubmit, reset, setValue, setError, clearErrors, formState: { errors, isValid } } = useForm<AppointmentEditorValues>({
    resolver,
    defaultValues: {
      patientId: "",
      branchId: currentBranchId,
      doctorId: "",
      date: initialDate ?? dayjs().format("YYYY-MM-DD"),
      startTime: "",
      durationMinutes: 15,
      content: "",
      star: null,
      notes: "",
      status: "scheduled",
      cancelNote: "",
    },
  });

  const branchOptions = useMemo(
    () => (branches ?? []).map((b) => ({ value: b.id, label: b.name })),
    [branches],
  );

  const watchedDoctorId = useWatch({ control, name: "doctorId" });
  const watchedDate = useWatch({ control, name: "date" });
  const watchedPatientId = useWatch({ control, name: "patientId" });
  const watchedStartTime = useWatch({ control, name: "startTime" });
  const watchedDuration = useWatch({ control, name: "durationMinutes" });

  // "Lặp lại lịch hẹn" (F-65): the rule's sessions are previewed against the
  // booking as it is filled in, and saved together.
  const series = useAppointmentSeriesDialog({
    open,
    editing: appointmentId ? { id: appointmentId, seriesId: existingAppt?.seriesId ?? null } : undefined,
    booking: {
      patientId: watchedPatientId,
      doctorId: watchedDoctorId,
      date: watchedDate,
      startTime: watchedStartTime,
      durationMinutes: watchedDuration,
    },
  });
  const seriesSlots = buildSeriesSlots(series, watchedDate, isEdit);
  const creatingSeries = series.active && !isEdit;

  const handleDoctorOff = useCallback(() => {
    setValue("doctorId", "", { shouldValidate: false });
    setError("doctorId", { type: "manual", message: t("Appointment:Form:DoctorOffOnDate") });
  }, [setValue, setError]);

  // An existing booking keeps its doctor on its own day even if that doctor
  // has since gone OFF; moved to another day, the doctor must be free there.
  const keptDoctor = useMemo(() => {
    if (!existingAppt?.doctorId) return null;
    if (dayjs(existingAppt.startTime).format("YYYY-MM-DD") !== watchedDate) return null;
    return { id: existingAppt.doctorId, name: existingAppt.doctorName };
  }, [existingAppt, watchedDate]);

  const setPicked = useCallback(
    (field: "date" | "startTime" | "doctorId", value: string) =>
      setValue(field, value, { shouldValidate: true, shouldDirty: true }),
    [setValue],
  );
  const setDoctor = useCallback((doctorId: string) => setPicked("doctorId", doctorId), [setPicked]);

  // Bác sĩ chỉ định (F-99): a new booking opens with the patient's doctor.
  const designated = useDesignatedDoctorAutofill({
    active: open && !isEdit,
    patientId: watchedPatientId,
    doctorId: watchedDoctorId,
    date: watchedDate,
    setDoctor,
  });

  const doctorOptions = useBookableDoctorOptions({
    date: watchedDate,
    doctorId: watchedDoctorId,
    kept: isEdit ? keptDoctor : designated.kept,
    onUnavailable: handleDoctorOff,
  });

  // A doctor picked clears the field's error — unless it is the filled-in
  // Bác sĩ chỉ định OFF that day: that stays said under Bác sĩ, and Lưu refuses it.
  useEffect(() => {
    if (designated.offOnDate) {
      setError("doctorId", { type: "manual", message: t("Appointment:Form:DesignatedDoctorOff") });
    } else if (watchedDoctorId) {
      // Moved to a day the doctor works: the warning goes.
      clearErrors("doctorId");
    }
  }, [designated.offOnDate, watchedDoctorId, setError, clearErrors]);
  const handleSlotPick = useSlotPickHandler({ formDate: watchedDate, doctorOptions, set: setPicked });
  const handleCalendarDate = useCallback((date: string) => setPicked("date", date), [setPicked]);

  // The create seed runs once per opening. Anything that settles late — the
  // branch store, an option list — must not reset the form under a user who
  // has already picked a date.
  const seeded = useRef(false);

  useEffect(() => {
    if (!open) {
      seeded.current = false;
      setNewPatientOpen(false);
      reset();
      return;
    }
    if (isEdit) {
      if (!existingAppt) return;
      const start = dayjs(existingAppt.startTime);
      const end = dayjs(existingAppt.endTime);
      reset({
        patientId: existingAppt.patientId,
        branchId: currentBranchId,
        doctorId: existingAppt.doctorId,
        date: start.format("YYYY-MM-DD"),
        startTime: start.format("HH:mm"),
        durationMinutes: end.diff(start, "minute"),
        content: existingAppt.reason ?? "",
        star: existingAppt.star ?? null,
        notes: existingAppt.notes ?? "",
        status: STATUS_GROUP[existingAppt.status],
        cancelNote: existingAppt.cancellationNote ?? "",
      });
      return;
    }

    // Creating: seed whatever the caller already knows. A patient screen knows
    // the patient, a diagnosis row knows what the visit is for, and the
    // calendar knows the slot and the doctor whose column was clicked.
    if (seeded.current) return;
    seeded.current = true;
    reset({
      patientId: initialPatientId ?? "",
      branchId: currentBranchId,
      doctorId: initialDoctorId ?? "",
      date: initialDate ?? dayjs().format("YYYY-MM-DD"),
      startTime: initialTime ?? "",
      durationMinutes: 15,
      content: initialReason ?? "",
      star: null,
      notes: "",
      status: "scheduled",
      cancelNote: "",
    });
  }, [
    open,
    isEdit,
    existingAppt,
    reset,
    currentBranchId,
    initialPatientId,
    initialReason,
    initialDate,
    initialTime,
    initialDoctorId,
  ]);

  const queryClient = useQueryClient();

  const handlePatientCreated = useCallback(
    (created: PatientDto) => {
      setNewPatientOpen(false);
      setValue("patientId", created.id);
      queryClient.invalidateQueries({ queryKey: ["patient-options"] });
    },
    [setValue, queryClient],
  );

  const handleOpenNewPatient = useCallback(() => setNewPatientOpen(true), []);

  // Khách đang chờ is already in the clinic: their time may stay on, or move
  // to, one that has passed (R-1354). The server holds the same rule.
  const waitingPatient = existingAppt ? isWaitingPatient(existingAppt) : false;

  const onSubmit = async (data: AppointmentEditorValues) => {
    if (designated.offOnDate) {
      const message = t("Appointment:Form:DesignatedDoctorOff");
      setError("doctorId", { type: "manual", message });
      toast.error(message);
      return;
    }
    if (!waitingPatient && data.date && data.startTime) {
      const slot = dayjs(`${data.date} ${data.startTime}`);
      if (slot.isBefore(dayjs().startOf("minute"))) {
        toast.error(t("Appointment:Form:CannotCreatePast"));
        return;
      }
    }
    if (creatingSeries) {
      await saveSeries(data);
      return;
    }
    await saveOne(data);
  };

  const finish = (message: string, patientId: string) => {
    toast.success(message);
    reset();
    onSuccess?.({ patientId });
    onClose();
  };

  // The dentist already holding a visit then is only a warning: Xác nhận
  // resends with `allowDentistOverlap`, Hủy leaves the form as it is.
  const saveOne = async (data: AppointmentEditorValues, allowDentistOverlap = false) => {
    try {
      await save(data, allowDentistOverlap);
    } catch (error) {
      // Anything else queryClient has already reported; the dialog stays open.
      overlap.intercept(error, () => void saveOne(data, true));
      return;
    }
    finish(isEdit ? t("Appointment:Toast:UpdateSuccess") : t("Appointment:Toast:CreateSuccess"), data.patientId);
  };

  const saveSeries = async (data: AppointmentEditorValues, allowDentistOverlap = false) => {
    // A clash other than the dentist's refuses the whole series; the rows already show which.
    if (series.hasConflict) {
      toast.error(t("BlueDental:Appointment:0012"));
      return;
    }
    let created: number;
    try {
      created = await series.saveSeries(data, allowDentistOverlap);
    } catch (error) {
      if (overlap.intercept(error, () => void saveSeries(data, true))) return;
      void series.refreshPreview(); // someone booked under us: show the new clash
      return;
    }
    finish(t("Appointment:Series:Created", created), data.patientId);
  };

  const seriesBlocksSave = creatingSeries
    ? series.loading || series.sessions.length === 0
    : series.currentFinished;

  return (
    <>
      <AppDialog
        open={open && !newPatientOpen}
        // The reference titles the two differently: "Tạo" for a new booking,
        // "Cập nhật" once it exists.
        title={isEdit ? t("Appointment:Modal:EditTitle") : t("Appointment:Modal:CreateTitle")}
        width="calc(100vw - 80px)"
        className="appt-editor-dialog"
        canSave={isValid && !saving && !series.savingSeries && !seriesBlocksSave}
        saving={saving || series.savingSeries}
        saveLabel={seriesSlots.saveLabel}
        footerLeft={seriesSlots.footerLeft}
        onSave={handleSubmit(onSubmit)}
        onClose={onClose}
      >
        <AppointmentEditorForm
          control={control}
          errors={errors}
          setValue={setValue}
          branchOptions={branchOptions}
          doctorOptions={doctorOptions}
          watchedDoctorId={watchedDoctorId}
          watchedDate={watchedDate}
          stored={existingAppt && { status: existingAppt.status, arrived: !!existingAppt.checkedInAt }}
          lockPatient={lockPatient}
          onOpenNewPatient={handleOpenNewPatient}
          series={seriesSlots}
          onSlotPick={handleSlotPick}
          onCalendarDateChange={handleCalendarDate}
        />
      </AppDialog>

      <DentistOverlapDialog {...overlap.dialog} />

      {newPatientOpen && (
        <PatientEditorDialog
          open
          patient={null}
          prefill={newPatientPrefill}
          onClose={() => setNewPatientOpen(false)}
          onCreated={handlePatientCreated}
        />
      )}
    </>
  );
}
