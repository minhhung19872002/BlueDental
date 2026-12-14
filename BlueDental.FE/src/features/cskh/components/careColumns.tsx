import type { ColumnsType } from "antd/es/table";
import dayjs from "dayjs";
import { t } from "@/lib/i18n";
import { formatDash, formatDate, formatDateTime } from "@/utils/format";
import {
  careAppointmentStatusLabels,
  careStatusLabels,
  type CareRecordDto,
} from "../api/careApi";
import type { CareTabConfig, CareTabKey } from "../careTabs";
import { PatientCell } from "./PatientCell";
import { CareNoteCell } from "./CareNoteCell";
import { CareRowActions } from "./CareRowActions";
import { CareContactStatusSelect } from "./CareContactStatusSelect";
import { TreatmentContentCell } from "./TreatmentContentCell";

export interface CareRowHandlers {
  onCall: (record: CareRecordDto) => void;
  /** Absent without "Gửi tin nhắn › Xem": the row then offers no SMS / Zalo button. */
  onSms?: (record: CareRecordDto) => void;
  onZalo?: (record: CareRecordDto) => void;
  onCare: (record: CareRecordDto) => void;
  onNote: (record: CareRecordDto, note: string) => void;
  onContactStatus: (record: CareRecordDto, contacted: boolean) => void;
}

/** Sau điều trị status dropdown: which row is saving, and whether the user may edit. */
export interface CareContactState {
  pendingId: string | null;
  canUpdate: boolean;
}

type CareColumn = ColumnsType<CareRecordDto>[number];

/** The columns every tab composes from; built fresh so t() stays live. */
interface SharedColumns {
  patient: CareColumn;
  phone: CareColumn;
  doctor: CareColumn;
  careStaff: CareColumn;
  upcoming: CareColumn;
  status: CareColumn;
  note: CareColumn;
  actions: CareColumn;
}

/** A Lịch tạm guest's row carries the empty id: there is no patient file to send to yet. */
const NO_PATIENT = "00000000-0000-0000-0000-000000000000";

function toCustomer(
  handler: ((record: CareRecordDto) => void) | undefined,
  record: CareRecordDto,
): (() => void) | undefined {
  return handler && record.patientId !== NO_PATIENT ? () => handler(record) : undefined;
}

/** 28px round buttons with a 2px gap, inside the last cell's 6px + 16px paddings. */
export function actionsColumnWidth(buttonCount: number): number {
  return 22 + buttonCount * 28 + (buttonCount - 1) * 2;
}

const careDateColumn = (): CareColumn => ({
  title: t("CSKH:Col:CareDate"),
  key: "careDate",
  width: 116,
  render: (_, record) => (record.dueAt ? formatDate(record.dueAt) : "—"),
});

/** Ngày điều trị — a date-only value, parsed as a local day so no timezone shifts it. */
const treatmentDateColumn = (): CareColumn => ({
  title: t("CSKH:Col:TreatmentDate"),
  key: "treatmentDate",
  width: 104,
  render: (_, record) =>
    record.treatmentDate ? formatDate(dayjs(record.treatmentDate).toDate()) : "—",
});

const appointmentColumn = (): CareColumn => ({
  title: t("CSKH:Col:Appointment"),
  key: "appointment",
  width: 128,
  render: (_, record) => (record.dueAt ? formatDateTime(record.dueAt) : "—"),
});

const appointmentContentColumn = (): CareColumn => ({
  title: t("CSKH:Col:AppointmentContent"),
  dataIndex: "appointmentContent",
  key: "appointmentContent",
  width: 180,
  render: formatDash,
});

const appointmentStatusColumn = (): CareColumn => ({
  title: t("CSKH:Col:AppointmentStatus"),
  key: "appointmentStatus",
  width: 148,
  render: (_, record) =>
    record.appointmentStatus
      ? careAppointmentStatusLabels()[record.appointmentStatus]
      : "—",
});

const cancelledAtColumn = (): CareColumn => ({
  title: t("CSKH:Col:CancelledAt"),
  key: "cancelledAt",
  width: 128,
  render: (_, record) =>
    record.appointmentCancelledAt ? formatDateTime(record.appointmentCancelledAt) : "—",
});

const cancelReasonColumn = (): CareColumn => ({
  title: t("CSKH:Col:CancelReason"),
  dataIndex: "appointmentCancelNote",
  key: "cancelReason",
  width: 180,
  render: formatDash,
});

/** Hẹn lại - Chưa chốt ngày — the booking note reception typed, kept as the task's Nội dung. */
const rebookContentColumn = (): CareColumn => ({
  title: t("CSKH:Col:RebookContent"),
  dataIndex: "subject",
  key: "rebookContent",
  width: 180,
  render: formatDash,
});

const careScheduleColumn = (): CareColumn => ({
  title: t("CSKH:Col:CareAppointment"),
  key: "careSchedule",
  width: 136,
  render: (_, record) =>
    record.scheduledStart ? formatDateTime(record.scheduledStart) : "—",
});

/** Nội dung điều trị — the công đoạn lines, right after Bác sĩ điều trị (R-1388). */
const treatmentContentColumn = (): CareColumn => ({
  title: t("CSKH:Col:TreatmentContent"),
  key: "treatmentContent",
  width: 240,
  render: (_, record) => <TreatmentContentCell lines={record.treatmentContent ?? []} />,
});

const periodicColumns = (c: SharedColumns): ColumnsType<CareRecordDto> => [
  careScheduleColumn(),
  c.patient, c.phone, c.doctor, c.careStaff, c.upcoming, c.status, c.note, c.actions,
];

/** Per-tab column sets of the care board (docs/clone/pages/cskh-grouping.md). */
const COLUMNS_BY_TAB: Record<CareTabKey, (c: SharedColumns) => ColumnsType<CareRecordDto>> = {
  "after-treatment": (c) => [
    careDateColumn(),
    treatmentDateColumn(),
    c.patient, c.phone, c.doctor, treatmentContentColumn(), c.upcoming, c.status, c.note, c.actions,
  ],
  birthday: (c) => [c.patient, c.phone, c.status, c.note, c.actions],
  "remind-appointment": (c) => [
    appointmentColumn(),
    c.patient, c.phone, c.doctor, treatmentContentColumn(), c.careStaff,
    appointmentContentColumn(),
    appointmentStatusColumn(),
    { ...c.status, title: t("CSKH:Col:CareStatus") },
    c.note, c.actions,
  ],
  "undated-rebook": (c) => [
    { ...careDateColumn(), title: t("CSKH:Col:ReceivedAt") },
    c.patient, c.phone, c.doctor, treatmentContentColumn(),
    rebookContentColumn(),
    c.upcoming, c.status, c.note, c.actions,
  ],
  "no-service": (c) => [
    careDateColumn(),
    c.patient, c.phone, c.doctor, treatmentContentColumn(),
    c.careStaff, c.upcoming, c.status, c.note, c.actions,
  ],
  "missed-appointment": (c) => [
    appointmentColumn(),
    c.patient, c.phone, c.doctor, treatmentContentColumn(),
    appointmentContentColumn(),
    appointmentStatusColumn(),
    c.upcoming, c.status, c.note, c.actions,
  ],
  "cancelled-appointment": (c) => [
    cancelledAtColumn(),
    appointmentColumn(),
    c.patient, c.phone, c.doctor, treatmentContentColumn(),
    appointmentContentColumn(),
    cancelReasonColumn(),
    c.upcoming, c.status, c.note, c.actions,
  ],
  periodic: periodicColumns,
  special: periodicColumns,
  complaint: (c) => [
    { ...careDateColumn(), title: t("CSKH:Col:ReceivedAt") },
    c.patient, c.phone, c.doctor, c.careStaff, c.upcoming,
    { ...c.status, title: t("CSKH:Col:HandlingResult") },
    { ...c.note, title: t("CSKH:Col:ComplaintContent") },
    c.actions,
  ],
};

export function buildCareColumns(
  tab: CareTabConfig,
  branchId: string,
  handlers: CareRowHandlers,
  contact: CareContactState,
): ColumnsType<CareRecordDto> {
  const shared: SharedColumns = {
    patient: {
      title: t("CSKH:Col:FullName"),
      key: "patient",
      width: 220,
      render: (_, record) => (
        <PatientCell
          patientId={record.patientId}
          code={record.patientCode}
          name={record.patientName}
          gender={record.patientGender}
          dateOfBirth={record.patientDateOfBirth}
          branchId={branchId}
        />
      ),
    },
    phone: {
      title: t("CSKH:Col:PhoneNumber"),
      dataIndex: "patientPhone",
      key: "phone",
      width: 108,
      render: formatDash,
    },
    doctor: {
      title: t("CSKH:Col:DoctorTreat"),
      dataIndex: "assignedStaffName",
      key: "doctor",
      width: 150,
      render: formatDash,
    },
    careStaff: {
      title: t("CSKH:Col:CareStaff"),
      dataIndex: "careStaffName",
      key: "careStaff",
      width: 150,
      // Who set the task to Đã liên hệ, and when (bug list item 13).
      render: (name: string | null, record) => (
        <>
          {formatDash(name)}
          {record.contactedAt ? <div className="cskh-cell-sub">{formatDateTime(record.contactedAt)}</div> : null}
        </>
      ),
    },
    upcoming: {
      title: t("CSKH:Col:NextAppointment"),
      key: "upcoming",
      width: 128,
      render: (_, record) =>
        record.nextAppointmentAt
          ? formatDateTime(record.nextAppointmentAt)
          : t("Common:NoSchedule"),
    },
    status: {
      title: t("CSKH:Col:Status"),
      key: "status",
      width: 136,
      render: (_, record) =>
        tab.statusModel === "contact" ? (
          <CareContactStatusSelect
            status={record.status}
            pending={contact.pendingId === record.id}
            disabled={!contact.canUpdate}
            onChange={(contacted) => handlers.onContactStatus(record, contacted)}
          />
        ) : (
          <span className="cskh-badge">{careStatusLabels()[record.status]}</span>
        ),
    },
    note: {
      title: t("CSKH:Col:Note"),
      key: "note",
      width: 200,
      render: (_, record) => (
        // The doctor's note stands in until the care staff writes their own;
        // editing saves the care note and leaves the công đoạn alone (R-1100).
        <CareNoteCell
          value={record.description || record.doctorNote}
          onSave={(text) => handlers.onNote(record, text)}
        />
      ),
    },
    actions: {
      title: t("CSKH:Col:Actions"),
      key: "actions",
      width: actionsColumnWidth([true, handlers.onSms, handlers.onZalo, tab.fileHeart].filter(Boolean).length),
      fixed: "right",
      render: (_, record) => (
        <CareRowActions
          onCall={() => handlers.onCall(record)}
          onSms={toCustomer(handlers.onSms, record)}
          onZalo={toCustomer(handlers.onZalo, record)}
          onCare={tab.fileHeart ? () => handlers.onCare(record) : undefined}
        />
      ),
    },
  };

  return COLUMNS_BY_TAB[tab.key](shared);
}
