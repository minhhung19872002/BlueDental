import { useCallback } from "react";
import { createPortal } from "react-dom";
import { Button } from "antd";
import { PrinterOutlined } from "@ant-design/icons";
import { toast } from "sonner";
import { usePrintSheet } from "@/hooks/usePrintSheet";
import { t } from "@/lib/i18n";
import type { ScheduleDay, ScheduleGroupVm } from "../../types/workSchedule";
import { DayOffPrintSheet } from "./DayOffPrintSheet";
import "./day-off-print.css";

/** The stacked Đức Hạnh logo (tooth over "ĐỨC HẠNH / PREMIUM DENTAL CENTER"), as on the paper form. */
const FORM_LOGO = "/logo-full.png";

interface Props {
  month: number;
  days: readonly ScheduleDay[];
  /** The groups as filtered on screen — what is shown is what prints. */
  groups: readonly ScheduleGroupVm[];
  pendingCount: number;
}

/**
 * "In lịch nghỉ" (BA 2026-12-01): prints the month's saved days off as the
 * clinic's paper form. Unsaved changes are not on it, and the user is told so.
 */
export function DayOffPrintButton({ month, days, groups, pendingCount }: Props) {
  const print = usePrintSheet();
  const nobody = groups.every((g) => g.members.length === 0);

  const handlePrint = useCallback(() => {
    if (pendingCount > 0) {
      toast.warning(t("Timekeeping:Board:Print:PendingNote", pendingCount), { id: "ws-print-pending" });
    }
    print();
  }, [pendingCount, print]);

  return (
    <>
      <Button icon={<PrinterOutlined />} disabled={nobody} onClick={handlePrint}>
        {t("Timekeeping:Board:Print")}
      </Button>
      {/* The copy that reaches the printer sits on <body>: the print rule hides everything else. */}
      {createPortal(
        <div className="pd-print-sheet dop-print-sheet">
          <DayOffPrintSheet month={month} days={days} groups={groups} logoUrl={FORM_LOGO} />
        </div>,
        document.body,
      )}
    </>
  );
}
