import { useState } from "react";
import { t } from "@/lib/i18n";
import { foldForSearch, matchesSearch } from "@/utils/foldForSearch";
import type { PatientMedicalRecordDto } from "../../api/medicalRecordApi";
import type { MedicalRecordFormSpec } from "./medicalRecordForms";
import { copyLabel, sheetMeta } from "./MedicalRecordSheetCard";

/**
 * What "Mục lục bệnh án" lists and which form rows are open (R-1345, the
 * clinic's Main.dc.html):
 *
 * - a search over "N. form name", "Bản NN", its date line and a renamed title,
 *   blind to case and accents; a form whose name matches keeps all its copies,
 *   otherwise only the copies that match, and a form with neither drops out;
 * - every row starts open (BA, 2026-11-30, R-1350: folded rows cost a click
 *   to reach a copy); the user folds the ones they like, a sheet opened from
 *   anywhere opens its row again, and while searching every match is open.
 *
 * It keeps the rows folded rather than the ones open, so a form the list gains
 * later starts open too.
 */

type Form = MedicalRecordFormSpec["form"];

export interface IndexFormEntry {
  spec: MedicalRecordFormSpec;
  /** The copies the row nests: all of them, or the ones the search matched. */
  sheets: PatientMedicalRecordDto[];
  /** How many copies the index lists for the form — hidden cancelled ones are not counted. */
  count: number;
  open: boolean;
  /** The form of the sheet being shown. */
  active: boolean;
}

interface Input {
  forms: MedicalRecordFormSpec[];
  sheets: PatientMedicalRecordDto[];
  ordinalOf: (sheet: PatientMedicalRecordDto) => number;
  activeId: string | null;
}

function sheetText(sheet: PatientMedicalRecordDto, ordinal: number): string {
  return `${copyLabel(ordinal)} ${sheetMeta(sheet)} ${sheet.title}`;
}

export function useMedicalRecordIndex({ forms, sheets, ordinalOf, activeId }: Input) {
  const [query, setQuery] = useState("");
  const activeForm = sheets.find((sheet) => sheet.id === activeId)?.form ?? null;
  const [foldedForms, setFoldedForms] = useState<ReadonlySet<Form>>(() => new Set());
  // A sheet opened from anywhere (a click, "Thêm", the first load) opens its row.
  const [seenForm, setSeenForm] = useState(activeForm);
  if (activeForm !== seenForm) {
    setSeenForm(activeForm);
    if (activeForm !== null && foldedForms.has(activeForm)) {
      setFoldedForms((folded) => {
        const next = new Set(folded);
        next.delete(activeForm);
        return next;
      });
    }
  }

  const searching = foldForSearch(query) !== "";
  const entries: IndexFormEntry[] = forms.flatMap((spec) => {
    const own = sheets.filter((sheet) => sheet.form === spec.form);
    const nameHit = matchesSearch(`${spec.index}. ${spec.label}`, query);
    const shown = nameHit ? own : own.filter((sheet) => matchesSearch(sheetText(sheet, ordinalOf(sheet)), query));
    if (!nameHit && shown.length === 0) return [];
    return [
      {
        spec,
        sheets: shown,
        count: own.length,
        open: searching || !foldedForms.has(spec.form),
        active: spec.form === activeForm,
      },
    ];
  });

  const summary = searching
    ? t("Patient:MedRecord:IndexMatches", entries.length)
    : t("Patient:MedRecord:IndexSummary", forms.length, sheets.length);

  const toggle = (form: Form) =>
    setFoldedForms((folded) => {
      const next = new Set(folded);
      if (!next.delete(form)) next.add(form);
      return next;
    });

  return {
    query,
    setQuery,
    entries,
    summary,
    toggle,
    expandAll: () => setFoldedForms(new Set()),
    collapseAll: () => setFoldedForms(new Set(forms.map((spec) => spec.form))),
  };
}
