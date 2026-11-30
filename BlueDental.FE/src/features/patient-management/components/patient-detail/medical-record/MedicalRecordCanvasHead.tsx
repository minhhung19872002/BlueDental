import type { ReactNode } from "react";
import { DatePicker } from "antd";
import type { Dayjs } from "dayjs";
import { FloatingLabel } from "@/components/FloatingLabel";
import { t } from "@/lib/i18n";
import { DATE_INPUT_FORMAT } from "@/utils/dateInput";

/** The copy that is open. */
export interface CanvasHeadCopy {
  /** Position among the sheets of this same form: 1 reads as `Bản 01`. */
  ordinal: number;
  title: string;
  /** Says why the sheet is read-only — a cancelled sheet or set. */
  notice?: string;
}

/**
 * Set on the five forms that are filled in for a particular day. The label is
 * the form's own — "Ngày tư vấn" on the consent sheet, "Ngày thực hiện" on the
 * rest — as an i18n key.
 */
export interface CanvasHeadDate {
  label: string;
  value: Dayjs | null;
  /** Absent on a sheet that can no longer change. */
  onChange?: (date: Dayjs | null) => void;
}

interface Props {
  /** Absent while no sheet is open; the head then carries only `lead`. */
  copy?: CanvasHeadCopy;
  date?: CanvasHeadDate;
  /** More tools before the date — mẫu 5's "Dịch vụ của phiếu" (R-1326). */
  tools?: ReactNode;
  /** Before `Bản NN` — the button that opens the folded index (R-1345). */
  lead?: ReactNode;
}

/**
 * The line above the sheet: which copy is open and the day it is filled in for.
 *
 * The reference also puts a doctor picker at the far end of it; the clinic
 * asked for it to be hidden (save/P1710.drawio, 2026-10-17), so it is gone.
 *
 * UNKNOWN_REFERENCE_BEHAVIOR — the other half of what the date does. On the
 * reference the date also fetches that day's diagnoses and treatment stages and
 * writes them onto the sheet; confirming that means picking on a live record,
 * which would write. See docs/clone/unknowns.md.
 */
export function MedicalRecordCanvasHead({ copy, date, tools, lead }: Props) {
  return (
    <header className="pd-medical-canvas-head">
      <div className="pd-medical-canvas-lead">
        {lead}
        {copy && (
          <div className="pd-medical-canvas-title">
            <small>
              {t("Patient:Misc:SlipCopy")} {String(copy.ordinal).padStart(2, "0")}
              {copy.notice && <span className="pd-medical-readonly">{copy.notice}</span>}
            </small>
            <strong>{copy.title}</strong>
          </div>
        )}
      </div>

      <div className="pd-medical-canvas-tools">
        {tools}
        {date && (
          <FloatingLabel label={t(date.label)} floated className="pd-medical-date">
            <DatePicker
              value={date.value}
              onChange={date.onChange}
              disabled={!date.onChange}
              format={DATE_INPUT_FORMAT}
              allowClear={false}
            />
          </FloatingLabel>
        )}
      </div>
    </header>
  );
}
