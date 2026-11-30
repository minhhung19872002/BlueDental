import type { ReactNode } from "react";
import { t } from "@/lib/i18n";
import type { PatientMedicalRecordDto } from "../../api/medicalRecordApi";
import type { MedicalRecordFormSpec } from "./medicalRecordForms";
import { MedicalRecordFormRow } from "./MedicalRecordFormRow";
import { MEDICAL_INDEX_ID } from "./MedicalRecordIndexToggle";
import { MedicalRecordIndexTools } from "./MedicalRecordIndexTools";
import { useMedicalRecordIndex } from "./useMedicalRecordIndex";

/**
 * "Mục lục bệnh án" — the left panel of the Bệnh án view.
 *
 * Its head is the bộ hồ sơ being shown (`head`), kept as it was when the BA
 * redrew the rest (R-1345, Main.dc.html): below it a search and "Mở hết / Thu
 * gọn", then one folding row per form the set shows, its copies nested under
 * it while it is open.
 *
 * Folded, the panel is hidden whole and the sheet takes the width; the button
 * that brings it back is in the sheet's head (MedicalRecordIndexToggle). It
 * stays mounted meanwhile, so the search and the open rows survive the fold.
 */

/** What a sheet row can be asked to do; an absent action is not offered. */
export interface SheetCardActions {
  onSelect: (sheet: PatientMedicalRecordDto) => void;
  onPrint: (sheet: PatientMedicalRecordDto) => void;
  onRename?: (sheet: PatientMedicalRecordDto) => void;
  onCancel?: (sheet: PatientMedicalRecordDto) => void;
}

interface Props {
  /** The set picker and its tools, laid out by the caller. */
  head: ReactNode;
  /** The forms the set shows ("Mục hiển thị"), in index order. */
  forms: MedicalRecordFormSpec[];
  /** The set's sheets the index lists — without the cancelled ones when the set hides them. */
  sheets: PatientMedicalRecordDto[];
  /** `Bản NN` of a sheet, counted over every sheet of its form, hidden ones too (R-1331). */
  ordinalOf: (sheet: PatientMedicalRecordDto) => number;
  activeId: string | null;
  collapsed: boolean;
  adding: boolean;
  onCollapse: () => void;
  onAdd?: (spec: MedicalRecordFormSpec) => void;
  actions: SheetCardActions;
}

export function MedicalRecordIndex({
  head,
  forms,
  sheets,
  ordinalOf,
  activeId,
  collapsed,
  adding,
  onCollapse,
  onAdd,
  actions,
}: Props) {
  const index = useMedicalRecordIndex({ forms, sheets, ordinalOf, activeId });

  return (
    <aside
      id={MEDICAL_INDEX_ID}
      className={["pd-medical-index", collapsed && "pd-medical-index--collapsed"]
        .filter(Boolean)
        .join(" ")}
    >
      <header className="pd-medical-index-head">
        <div className="pd-medical-index-title">{head}</div>
      </header>

      <MedicalRecordIndexTools
        query={index.query}
        summary={index.summary}
        onQueryChange={index.setQuery}
        onExpandAll={index.expandAll}
        onCollapseAll={index.collapseAll}
        onCollapse={onCollapse}
      />

      <ul id="pd-medical-forms" className="pd-medical-forms">
        {index.entries.map((entry) => (
          <MedicalRecordFormRow
            key={entry.spec.form}
            entry={entry}
            ordinalOf={ordinalOf}
            activeId={activeId}
            adding={adding}
            onToggle={() => index.toggle(entry.spec.form)}
            onAdd={onAdd && (() => onAdd(entry.spec))}
            actions={actions}
          />
        ))}
        {index.entries.length === 0 && index.query && (
          <li className="pd-medical-no-match">
            {t("Patient:MedRecord:IndexNoMatch", index.query.trim())}
          </li>
        )}
      </ul>
    </aside>
  );
}
