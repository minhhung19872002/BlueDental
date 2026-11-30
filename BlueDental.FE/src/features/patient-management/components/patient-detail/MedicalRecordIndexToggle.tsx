import { t } from "@/lib/i18n";

/**
 * The button that hides "Mục lục bệnh án" and the one that brings it back
 * (R-1345, the clinic's Main.dc.html). Open, it sits right of the index's
 * search; folded, the whole index is gone and it sits left of `Bản NN` in the
 * sheet's head. The icon is the mockup's own panel drawing, its chevron
 * pointing the way the panel will move.
 */

interface Props {
  /** Whether the index is hidden — the button then opens it. */
  collapsed: boolean;
  onToggle: () => void;
}

export const MEDICAL_INDEX_ID = "pd-medical-index";

export function MedicalRecordIndexToggle({ collapsed, onToggle }: Props) {
  return (
    <button
      type="button"
      className="pd-medical-index-toggle"
      aria-label={t(
        collapsed
          ? "Patient:MedicalRecord:ExpandIndexAria"
          : "Patient:MedicalRecord:CollapseIndexAria",
      )}
      aria-expanded={!collapsed}
      aria-controls={MEDICAL_INDEX_ID}
      title={t(collapsed ? "Patient:MedicalRecord:Expand" : "Patient:MedRecord:CollapseIndex")}
      onClick={onToggle}
    >
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        aria-hidden="true"
      >
        <rect x="3" y="4" width="18" height="16" rx="2" />
        <path d={collapsed ? "M9 4v16M14 10l2 2-2 2" : "M9 4v16M16 10l-2 2 2 2"} />
      </svg>
    </button>
  );
}
