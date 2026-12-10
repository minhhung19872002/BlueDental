import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import dayjs, { type Dayjs } from "dayjs";

export type ViewMode = "day" | "week" | "month";
export type CalendarTab = "customer" | "work";

export function useCalendarState() {
  const [searchParams, setSearchParams] = useSearchParams();

  // PROD-HIDE-LICH-NGHI (BA 2026-12-10, main only): an old ?tab=timekeeping link
  // opens Lịch khách hàng instead of the hidden Lịch nghỉ board.
  const topTab: CalendarTab = "customer";
  // const topTab: CalendarTab =
  //   searchParams.get("tab") === "timekeeping" ? "work" : "customer";

  const setTopTab = (key: CalendarTab) => {
    setSearchParams((params) => {
      if (key === "work") params.set("tab", "timekeeping");
      else params.delete("tab");
      return params;
    });
  };

  const [viewMode, setViewModeRaw] = useState<ViewMode>("day");

  const setViewMode = (next: ViewMode) => {
    if (next === "day") {
      setSearchParams((params) => {
        params.delete("date");
        return params;
      });
    }
    setViewModeRaw(next);
  };

  const currentDate = dayjs(searchParams.get("date") ?? undefined);

  const setCurrentDate = (updater: (d: Dayjs) => Dayjs) => {
    setSearchParams((params) => {
      params.set(
        "date",
        updater(dayjs(params.get("date") ?? undefined)).format("YYYY-MM-DD"),
      );
      return params;
    });
  };

  const navigateDate = (dir: -1 | 1) => {
    const unit = viewMode === "day" ? "day" : viewMode === "week" ? "week" : "month";
    setCurrentDate((d) => d.add(dir, unit));
  };

  const workSchedule = searchParams.get("workSchedule") as "builder" | null;

  const setWorkSchedule = (v: "builder" | null) => {
    setSearchParams((params) => {
      if (v) params.set("workSchedule", v);
      else params.delete("workSchedule");
      return params;
    });
  };

  return {
    topTab,
    setTopTab,
    viewMode,
    setViewMode,
    currentDate,
    setCurrentDate,
    navigateDate,
    workSchedule,
    setWorkSchedule,
  };
}
