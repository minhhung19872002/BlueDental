import { t } from "@/lib/i18n";
import { WORK_SCHEDULE_SHIFT, type WorkScheduleShift } from "../../api/workScheduleApi";
import type { ScheduleDay, ScheduleGroupVm } from "../../types/workSchedule";
import { dowShort, groupName } from "../../utils/workScheduleText";

/** The marks of the clinic's paper form: X a whole day off, S / C a half day. */
const PRINT_MARK: Record<WorkScheduleShift, string> = {
  [WORK_SCHEDULE_SHIFT.None]: "",
  [WORK_SCHEDULE_SHIFT.Morning]: "S",
  [WORK_SCHEDULE_SHIFT.Afternoon]: "C",
  [WORK_SCHEDULE_SHIFT.FullDay]: "X",
};

interface Props {
  month: number;
  days: readonly ScheduleDay[];
  /** The groups as filtered on screen; empty ones are left out. */
  groups: readonly ScheduleGroupVm[];
  logoUrl: string;
}

function TeamTable({ group, days }: { group: ScheduleGroupVm; days: readonly ScheduleDay[] }) {
  return (
    <section className="dop-team">
      <h2>{groupName(group).toLocaleUpperCase("vi")}</h2>
      <table className="dop-table">
        <colgroup>
          <col className="dop-col-name" />
          {days.map((day) => (
            <col key={day.date} />
          ))}
        </colgroup>
        <thead>
          <tr>
            <th rowSpan={2} aria-hidden="true" />
            {days.map((day) => (
              <th key={day.date}>{day.day}</th>
            ))}
          </tr>
          <tr>
            {days.map((day) => (
              <th key={day.date}>{dowShort(day.dow)}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {group.members.map((member) => (
            <tr key={member.staffId}>
              <th scope="row">{member.fullName}</th>
              {days.map((day) => (
                <td key={day.date}>{PRINT_MARK[member.saved.get(day.date) ?? WORK_SCHEDULE_SHIFT.None]}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

/**
 * "DANH SÁCH ĐĂNG KÝ LỊCH NGHỈ THÁNG {M}" on A4 landscape, laid out as the
 * clinic's paper form (BA 2026-12-01): the logo, the title, then one table per
 * team — a name column, a column per day headed by its number and weekday —
 * with the saved days off marked X / S / C.
 */
export function DayOffPrintSheet({ month, days, groups, logoUrl }: Props) {
  return (
    <article className="dop-sheet">
      <header className="dop-head">
        <img className="dop-logo" src={logoUrl} alt="" />
        <h1>{t("Timekeeping:Board:Print:Title", month)}</h1>
      </header>
      {groups
        .filter((g) => g.members.length > 0)
        .map((g) => (
          <TeamTable key={g.key} group={g} days={days} />
        ))}
    </article>
  );
}
