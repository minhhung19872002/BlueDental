import { useMemo } from "react";
import { todayIsoDate } from "@/utils/todayIsoDate";
import { useAdvisorDentistSearch, useAssistantSearch, useDentistSearch, useStaffSearch } from "./useStaffOptions";
import { CATALOG_GROUP, useCatalogOptionSearch } from "./useCatalogOptions";
import type { ServerSearchOption } from "@/components/ServerSearchSelect";

/**
 * The option sources the plan dialogs hand to {@link ServerSearchSelect}.
 *
 * Each sends the typed term to its own endpoint rather than matching a
 * prefetched page in the browser, so a clinic whose staff or catalog outgrows
 * one page can still be searched.
 */

interface OptionSource {
  options: ServerSearchOption[];
  loading: boolean;
}

export function useDentistOptions(search: string, enabled: boolean): OptionSource {
  const query = useDentistSearch(search, enabled);
  return { options: query.data ?? [], loading: query.isFetching };
}

/**
 * Dentists who are not registered OFF today (Chấm công), for forms that record
 * work done today — Thêm công đoạn and its follow-ups.
 */
export function useDentistOptionsToday(search: string, enabled: boolean): OptionSource {
  const query = useDentistSearch(search, enabled, todayIsoDate());
  return { options: query.data ?? [], loading: query.isFetching };
}

/** Phụ tá and Y sĩ who are not registered OFF today (Chấm công). */
export function useAssistantOptionsToday(search: string, enabled: boolean): OptionSource {
  const query = useAssistantSearch(search, enabled, todayIsoDate());
  return { options: query.data ?? [], loading: query.isFetching };
}

type DaySearch = (
  search: string,
  enabled: boolean,
  availableOn?: string,
) => { data?: ServerSearchOption[]; isFetching: boolean };

/**
 * Staff not registered OFF on `day`, with `kept` — who the record names now —
 * always offered too, even off that day or beyond the first page (owner
 * 2026-12-12, R-1386: "vẫn hiện người cũ và danh sách người đi làm ngày hôm đó").
 * Returns a hook for {@link ServerSearchSelect}; build it once per day/person.
 */
function workingOnWithKept(useSearch: DaySearch, day: string, kept: ServerSearchOption | null) {
  return function useOptions(search: string, enabled: boolean): OptionSource {
    const query = useSearch(search, enabled, day);
    const term = search.trim().toLocaleLowerCase();
    const options = useMemo(() => {
      const list = query.data ?? [];
      const offer =
        kept !== null &&
        !list.some((option) => option.value === kept.value) &&
        kept.label.toLocaleLowerCase().includes(term);
      return offer ? [kept, ...list] : list;
    }, [query.data, term]);
    return { options, loading: query.isFetching };
  };
}

/** Dentists working on `day`, plus the one already named. */
export function dentistOptionsOn(day: string, kept: ServerSearchOption | null) {
  return workingOnWithKept(useDentistSearch, day, kept);
}

/** Phụ tá and Y sĩ working on `day`, plus the one already named. */
export function assistantOptionsOn(day: string, kept: ServerSearchOption | null) {
  return workingOnWithKept(useAssistantSearch, day, kept);
}

/** Any member of staff, for the consulting and diagnosing columns. */
export function useStaffOptionsSearch(search: string, enabled: boolean): OptionSource {
  const query = useStaffSearch(search, enabled);
  return { options: query.data ?? [], loading: query.isFetching };
}

/** Dentists the signed-in user may name as "Bác sĩ tư vấn" (Sơ đồ tổ chức, R-954). */
export function useAdvisorDentistOptions(search: string, enabled: boolean): OptionSource {
  const query = useAdvisorDentistSearch(search, enabled);
  return { options: query.data ?? [], loading: query.isFetching };
}

/** Staff filtered to Phụ tá and Y sĩ (`isAssistant` or `isHygienist`). */
export function useAssistantOptionsSearch(search: string, enabled: boolean): OptionSource {
  const query = useAssistantSearch(search, enabled);
  return { options: query.data ?? [], loading: query.isFetching };
}

export function useDiagnosisOptions(search: string, enabled: boolean): OptionSource {
  const query = useCatalogOptionSearch(CATALOG_GROUP.Diagnosis, { search, enabled });
  const options = useMemo(
    () =>
      (query.data?.pages ?? [])
        .flatMap((page) => page.items)
        .map((entry) => ({ value: entry.id, label: entry.name })),
    [query.data],
  );
  return { options, loading: query.isFetching };
}
