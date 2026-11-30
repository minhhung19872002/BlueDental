import type { CSSProperties } from "react";
import { Button } from "antd";
import { ChevronRightIcon, PlusIcon } from "lucide-react";
import { t } from "@/lib/i18n";
import type { PatientMedicalRecordDto } from "../../api/medicalRecordApi";
import type { SheetCardActions } from "./MedicalRecordIndex";
import { MedicalRecordSheetCard } from "./MedicalRecordSheetCard";
import type { IndexFormEntry } from "./useMedicalRecordIndex";

/**
 * One form of "Mục lục bệnh án": a caret, the form's colour square, "N. name",
 * how many copies it has and its own "+", then — while open — its copies
 * nested under a soft rule in the form's colour (R-1345).
 */

interface Props {
  entry: IndexFormEntry;
  ordinalOf: (sheet: PatientMedicalRecordDto) => number;
  activeId: string | null;
  adding: boolean;
  onToggle: () => void;
  onAdd?: () => void;
  actions: SheetCardActions;
}

export function MedicalRecordFormRow({ entry, ordinalOf, activeId, adding, onToggle, onAdd, actions }: Props) {
  const { spec, sheets, count, open, active } = entry;
  const title = `${spec.index}. ${spec.label}`;

  return (
    <li
      className={["pd-medical-form", active && "pd-medical-form--active"].filter(Boolean).join(" ")}
      style={
        {
          "--form-tint": spec.tint,
          "--form-accent": spec.accent,
          "--form-icon-bg": spec.iconBg,
        } as CSSProperties
      }
    >
      <div className="pd-medical-form-head">
        <button
          type="button"
          className="pd-medical-form-toggle"
          aria-expanded={open}
          title={title}
          onClick={onToggle}
        >
          <ChevronRightIcon className="pd-medical-form-caret" size={12} strokeWidth={2.5} aria-hidden="true" />
          <span className="pd-medical-form-dot" aria-hidden="true" />
          <span className="pd-medical-form-name">{title}</span>
          <span className="pd-medical-form-count" title={t("Patient:MedRecord:CopyCount", count)}>
            {count}
          </span>
        </button>
        {onAdd && (
          <Button
            type="text"
            className="pd-medical-add"
            icon={<PlusIcon size={17} strokeWidth={2.5} aria-hidden="true" />}
            loading={adding}
            aria-label={t("Patient:MedRecord:AddCopyLabel", title)}
            title={t("Patient:MedRecord:AddCopy")}
            onClick={onAdd}
          />
        )}
      </div>

      {open && sheets.length > 0 && (
        <div className="pd-medical-form-sheets">
          {sheets.map((sheet) => (
            <MedicalRecordSheetCard
              key={sheet.id}
              sheet={sheet}
              spec={spec}
              ordinal={ordinalOf(sheet)}
              active={sheet.id === activeId}
              actions={actions}
            />
          ))}
        </div>
      )}
    </li>
  );
}
