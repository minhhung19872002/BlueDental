import { SearchIcon } from "lucide-react";
import { t } from "@/lib/i18n";
import { MedicalRecordIndexToggle } from "./MedicalRecordIndexToggle";

/**
 * Under the set picker of "Mục lục bệnh án": "Tìm mục hồ sơ, bản…" with its
 * "Xoá", then "12 mục · 16 bản" (or "3 mục khớp") beside "Mở hết / Thu gọn"
 * (R-1345, the clinic's Main.dc.html). The button that hides the index sits
 * right of the search, as it does there.
 */

interface Props {
  query: string;
  summary: string;
  onQueryChange: (query: string) => void;
  onExpandAll: () => void;
  onCollapseAll: () => void;
  onCollapse: () => void;
}

export function MedicalRecordIndexTools({
  query,
  summary,
  onQueryChange,
  onExpandAll,
  onCollapseAll,
  onCollapse,
}: Props) {
  return (
    <div className="pd-medical-index-tools">
      <div className="pd-medical-search-row">
        <label className="pd-medical-search">
          <SearchIcon size={14} strokeWidth={2} aria-hidden="true" />
          <input
            type="search"
            aria-label={t("Patient:MedRecord:IndexSearchAria")}
            placeholder={t("Patient:MedRecord:IndexSearch")}
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
          />
          {query && (
            <button
              type="button"
              className="pd-medical-link"
              aria-label={t("Patient:MedRecord:IndexSearchClearAria")}
              onClick={() => onQueryChange("")}
            >
              {t("Patient:MedRecord:IndexSearchClear")}
            </button>
          )}
        </label>
        <MedicalRecordIndexToggle collapsed={false} onToggle={onCollapse} />
      </div>
      <div className="pd-medical-index-summary">
        <span>{summary}</span>
        <span className="pd-medical-index-links">
          <button type="button" className="pd-medical-link" onClick={onExpandAll}>
            {t("Patient:MedRecord:ExpandAll")}
          </button>
          <button type="button" className="pd-medical-link" onClick={onCollapseAll}>
            {t("Patient:MedRecord:CollapseAll")}
          </button>
        </span>
      </div>
    </div>
  );
}
