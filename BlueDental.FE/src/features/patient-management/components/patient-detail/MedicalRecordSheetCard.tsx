import { Tooltip } from "antd";
import { PencilIcon, PrinterIcon, Trash2Icon } from "lucide-react";
import { t } from "@/lib/i18n";
import type { PatientMedicalRecordDto } from "../../api/medicalRecordApi";
import type { SheetCardActions } from "./MedicalRecordIndex";
import type { MedicalRecordFormSpec } from "./medicalRecordForms";

/**
 * One copy of a form, nested under its row in "Mục lục bệnh án".
 *
 * The clinic's redrawn index (Main.dc.html, R-1345): a compact row reading
 * `Bản NN` over "Tạo: dd/MM/yyyy HH:mm", then print / rename / cancel. The
 * form's name is already on the row above, so a copy's title shows only once
 * it has been renamed to something else; it stays in the row for screen
 * readers either way. No chips besides "Đã hủy" — the BA dropped the
 * "Tất cả phiếu" / "DT01 +2" tags of the mockup.
 *
 * A cancelled copy keeps its number, struck through, reads "Đã hủy" and
 * "Hủy: …", and can only be opened and printed (save/P1710.drawio).
 */

interface Props {
  sheet: PatientMedicalRecordDto;
  spec: MedicalRecordFormSpec;
  /** Position among the sheets of this same form: 1 renders as `Bản 01`. */
  ordinal: number;
  active: boolean;
  actions: SheetCardActions;
}

/** `Bản 01` — the reference pads the ordinal to two digits. */
export function copyLabel(ordinal: number): string {
  return `${t("Patient:Misc:SlipCopy")} ${String(ordinal).padStart(2, "0")}`;
}

export function sheetTime(iso: string | null): string {
  if (!iso) return "";
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(at.getDate())}/${pad(at.getMonth() + 1)}/${at.getFullYear()} ${pad(at.getHours())}:${pad(at.getMinutes())}`;
}

/** "Tạo: 21/11/2026 13:17", or "Hủy: …" for a cancelled copy. */
export function sheetMeta(sheet: PatientMedicalRecordDto): string {
  if (sheet.cancelledAt) return t("Patient:MedRecord:CancelledAt", sheetTime(sheet.cancelledAt));
  const created = sheetTime(sheet.creationTime);
  return created ? `${t("Patient:Misc:Create")}: ${created}` : "";
}

export function MedicalRecordSheetCard({ sheet, spec, ordinal, active, actions }: Props) {
  const cancelled = Boolean(sheet.cancelledAt);
  const copy = copyLabel(ordinal);
  const meta = sheetMeta(sheet);
  const renamed = sheet.title.trim() !== spec.label;

  return (
    <div
      className={["pd-sheet-card", active && "pd-sheet-card--active", cancelled && "pd-sheet-card--cancelled"]
        .filter(Boolean)
        .join(" ")}
    >
      <button
        type="button"
        className="pd-sheet-open"
        aria-pressed={active}
        title={`${sheet.title} – ${copy} · ${meta}`}
        onClick={() => actions.onSelect(sheet)}
      >
        <span className="pd-sheet-line">
          <em className="pd-sheet-copy">{copy}</em>
          {cancelled && <span className="pd-sheet-status">{t("Patient:MedRecord:StatusCancelled")}</span>}
        </span>
        <span className={renamed ? "pd-sheet-title" : "pd-sheet-title bd-sr-only"}>{sheet.title}</span>
        {cancelled ? (
          <Tooltip
            title={t("Patient:MedRecord:CancelledBy", sheet.cancellerName ?? "—", sheetTime(sheet.cancelledAt), sheet.cancelReason ?? "")}
          >
            <span className="pd-sheet-meta">{meta}</span>
          </Tooltip>
        ) : (
          meta && <span className="pd-sheet-meta">{meta}</span>
        )}
      </button>

      <div className="pd-sheet-actions">
        <Tooltip title={t("Patient:MedRecord:QuickPrint")}>
          <button
            type="button"
            aria-label={t("Patient:MedRecord:QuickPrintLabel", sheet.title)}
            onClick={() => actions.onPrint(sheet)}
          >
            <PrinterIcon size={16} strokeWidth={2} aria-hidden="true" />
          </button>
        </Tooltip>
        {!cancelled && actions.onRename && (
          <Tooltip title={t("Patient:MedRecord:RenameShort")}>
            <button
              type="button"
              aria-label={t("Patient:MedicalRecord:RenameLabel", sheet.title)}
              onClick={() => actions.onRename?.(sheet)}
            >
              <PencilIcon size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          </Tooltip>
        )}
        {!cancelled && actions.onCancel && (
          <Tooltip title={t("Patient:MedRecord:CancelTitle")}>
            <button
              type="button"
              aria-label={t("Patient:MedRecord:CancelLabel", sheet.title)}
              onClick={() => actions.onCancel?.(sheet)}
            >
              <Trash2Icon size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          </Tooltip>
        )}
      </div>
    </div>
  );
}
