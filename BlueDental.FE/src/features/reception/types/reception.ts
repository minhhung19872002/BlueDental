export type ReceptionStatus =
  | "All"
  /** Tab "Đã đến": arrived, not yet seen (R-1047). */
  | "WaitingForExam"
  | "InProgress"
  | "Completed";

export type AppointmentCounterType =
  | "Scheduled"
  | "Arrived"
  | "Cancelled"
  | "Late"
  | "Temporary"
  | "Converted";

export type PatientType = "New" | "Returning";

export type RefType = "Medical" | "Self" | "Referral" | "Marketing";

export type AppointmentOutcome =
  | "EndTreatment"
  | "FollowUp"
  | "TransferDoctor"
  | "Revisit"
  | null;

/**
 * A move of the reception card's progress bar, named as its endpoint. The
 * undo moves take a step back (R-1061, R-1143).
 */
export type StatusAction = "check-in" | "start" | "complete" | "undo-check-in" | "undo-start" | "undo-complete";

/** The outcomes saved only together with a booked next appointment. */
export type BookedOutcome = Extract<AppointmentOutcome, "FollowUp" | "Revisit">;

export interface ReceptionItem {
  id: string;
  voucherCode: string;
  patientId: string;
  patientName: string;
  patientYearOfBirth?: number;
  /** Thẻ hồ sơ on the patient's record; empty for a Lịch tạm. */
  patientTagIds: string[];
  /** Bác sĩ chỉ định on the record (F-99) — Hẹn tái khám opens with it; null when none. */
  patientDesignatedDentistId: string | null;
  patientPhone: string;
  patientType: PatientType;
  doctorId: string;
  doctorName: string;
  /** The doctor's "Màu nhãn"; null = the staff default (R-1155). */
  doctorLabelColor?: string | null;
  adviseDoctorName?: string;
  /** The visit's branch — also the patient's, so its Thẻ hồ sơ catalog. */
  branchId: string;
  refType: RefType;
  status: ReceptionStatus;
  counterStatus?: AppointmentCounterType;
  /**
   * The visit's own status, ignoring "Lịch tạm": the card shows that one next
   * to the ticket and flags a temporary booking with a tab of its own.
   */
  visitStatus?: AppointmentCounterType;
  totalDue: number;
  expectedRevenue: number;
  services: string[];
  notes?: string;
  appointmentTime?: string;
  /** ISO instant. Callers format it; see `clockOf` in ReceptionGrid. */
  arrivalTime: string;
  step1Time?: string;
  step2Time?: string;
  step3Time?: string;
  /** ISO instants behind step 1 and step 2: the wait clock runs between them. */
  checkedInAt?: string;
  startedAt?: string;
  /** ISO instant behind step 3: tab "Hoàn thành" lists the latest on top (R-1066). */
  completedAt?: string;
  /** HH:mm the visit was cancelled — the red last step of the bar. */
  cancelTime?: string;
  selectedOutcome?: AppointmentOutcome;
  /** ISO instant of the appointment booked through "Đã hẹn tiếp". */
  followUpAt?: string;
  createdAt: string;
  isTemporary?: boolean;
  /** "Đặt cờ": the card runs a rainbow border, and so do its booking and panel row. */
  isFlagged: boolean;
  /** True when "Late" badge is derived from time, not from backend NoShow status. */
  isTimeLate?: boolean;
  color?: string | null;
}

export interface ReceptionFilter {
  status?: ReceptionStatus;
  counterFilter?: keyof ReceptionCounters;
  keyword?: string;
  /** The Bác sĩ filter, highest priority first: the board lists their visits in this order. */
  doctorIds?: string[];
  /** The Nhóm bác sĩ filter: visits of that Team bác sĩ's members. Never set with `doctorIds`. */
  doctorTeamId?: string;
  branchId?: string;
  date?: string;
  /** Which window around `date` the board is showing. Defaults to one day. */
  viewMode?: "day" | "week" | "month";
  page?: number;
  pageSize?: number;
}

export interface ReceptionCounters {
  scheduledCount: number;
  arrivedCount: number;
  cancelledCount: number;
  lateCount: number;
  temporaryCount: number;
  /** Đã hẹn tái khám — visits closed with Hẹn tái khám (R-1039, renamed by P2710_01). */
  revisitCount: number;
  /** Đổi lịch hẹn — visits moved before the patient began (P2710_01). */
  rescheduledCount: number;
}

export interface ReceptionMetrics {
  totalCount: number;
  waitingCount: number;
  inProgressCount: number;
  completedCount: number;
  newPatientsCount?: number;
  oldPatientsCount?: number;
  scheduledCount?: number;
  arrivedCount?: number;
  counters: ReceptionCounters;
}

/** "Đã hẹn tiếp": the next appointment, booked from the card. */
export interface BookFollowUpInput {
  slotStart: string;
  slotEnd: string;
  /** Left out, the follow-up goes to the card's own doctor. */
  dentistId?: string;
  chiefComplaint?: string;
  /** Set after the user confirmed booking the dentist into an overlap (Appointment:0002). */
  allowDentistOverlap?: boolean;
}

/**
 * "Hẹn lại - Chưa chốt ngày": the outcome saved with no date, handed to CSKH.
 * The note is the care task's Nội dung, which holds {@link REBOOK_NOTE_MAX}.
 */
export interface RebookUndatedInput {
  dentistId?: string;
  note?: string;
}

export const REBOOK_NOTE_MAX = 300;

/** A span a doctor is already booked for, as epoch milliseconds. */
export interface BusySpan {
  start: number;
  end: number;
}

/** A stretch of the clinic's wall clock, as minutes from midnight. */
export interface MinuteSpan {
  start: number;
  end: number;
}

/**
 * One day of a doctor's Lịch làm việc: the planned morning and afternoon the
 * timeline is drawn over, and the windows a follow-up may be booked in — the
 * shifts less any leave, empty on a day off.
 */
export interface DoctorWorkDay {
  /** "YYYY-MM-DD". */
  date: string;
  morning: MinuteSpan;
  afternoon: MinuteSpan;
  windows: MinuteSpan[];
}

export interface CreateReceptionInput {
  patientId?: string;
  patientName: string;
  phoneNumber: string;
  dateOfBirth?: string;
  doctorId: string;
  refType: RefType;
  /** Nội dung đặt lịch — the appointment's chief complaint. */
  content?: string;
  /** Ghi chú — the note the card shows beside the 📄 icon. */
  notes?: string;
  services?: string[];
  scheduledAt?: string;
  estimatedDurationMinutes?: number;
  overrideBranchId?: string;
  /** Set after the user confirmed booking the dentist into an overlap (Appointment:0002). */
  allowDentistOverlap?: boolean;
}

/** A Team bác sĩ of the org chart whose head is ticked "Bác sĩ". */
export interface ReceptionDoctorTeam {
  id: string;
  code: string;
  name: string;
  headName: string;
}
