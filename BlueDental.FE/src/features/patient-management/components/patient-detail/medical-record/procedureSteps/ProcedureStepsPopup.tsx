import { useEffect, useRef, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { Button, Spin } from "antd";
import { t } from "@/lib/i18n";
import type { ProcedureStepTemplateDto } from "../../../../api/procedureStepTemplateApi";
import type { StepsPopup } from "./useSheetProcedureSteps";

interface Props {
  popup: StepsPopup | null;
}

interface OptionProps {
  label: string;
  picked: boolean;
  onPick: () => void;
}

function StepsOption({ label, picked, onPick }: OptionProps) {
  return (
    <button
      type="button"
      className={["mr-steps-option", picked && "mr-steps-option--picked"].filter(Boolean).join(" ")}
      aria-pressed={picked}
      title={label}
      onClick={onPick}
    >
      {label}
    </button>
  );
}

/** What stands in the list after "Tự điền" while the saved ones are not there to show. */
function StepsListState({ popup }: { popup: StepsPopup }) {
  if (popup.loading) {
    return (
      <div className="mr-steps-state">
        <Spin size="small" />
      </div>
    );
  }
  if (popup.failed) {
    return (
      <div className="mr-steps-state">
        {t("Patient:MedRecord:ProcedureStepsLoadFailed")}{" "}
        <Button type="link" size="small" onClick={popup.onRetry}>
          {t("Patient:Misc:Retry")}
        </Button>
      </div>
    );
  }
  if (popup.templates.length === 0) {
    return <div className="mr-steps-state">{t("Patient:MedRecord:ProcedureStepsEmpty")}</div>;
  }
  return null;
}

/** "Lưu" with nothing picked; "Xoá" and "Cập nhật" for the one picked. */
function StepsFooter({ popup }: { popup: StepsPopup }) {
  if (!popup.canManage) return null;
  return (
    <div className="mr-steps-foot">
      {popup.pickedId ? (
        <>
          <Button danger onClick={popup.onDelete}>
            {t("Patient:MedRecord:ProcedureStepsDelete")}
          </Button>
          <Button type="primary" onClick={popup.onUpdate}>
            {t("Patient:MedRecord:ProcedureStepsUpdate")}
          </Button>
        </>
      ) : (
        <Button type="primary" onClick={popup.onSave}>
          {t("Patient:MedRecord:ProcedureStepsSave")}
        </Button>
      )}
    </div>
  );
}

/**
 * The saved sequences, under the button on the TRÌNH TỰ cell (R-1397). A press
 * outside it, Esc, or the page scrolling closes it; a press in the sheet is
 * caught by the sheet's own listener (useSheetProcedureSteps).
 */
export function ProcedureStepsPopup({ popup }: Props) {
  const boxRef = useRef<HTMLDivElement>(null);
  const onClose = popup?.onClose;

  useEffect(() => {
    if (!onClose) return;
    const onMouseDown = (event: MouseEvent) => {
      if (!boxRef.current?.contains(event.target as Node)) onClose();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    // Fixed on the page: once the page moves under it, it hangs off another line.
    const onScroll = (event: Event) => {
      if (!boxRef.current?.contains(event.target as Node)) onClose();
    };
    document.addEventListener("mousedown", onMouseDown);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onClose);
    return () => {
      document.removeEventListener("mousedown", onMouseDown);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onClose);
    };
  }, [onClose]);

  if (!popup) return null;

  const { anchor } = popup;
  const position = {
    "--mr-steps-right": `${anchor.right}px`,
    "--mr-steps-top": anchor.top === null ? "auto" : `${anchor.top}px`,
    "--mr-steps-bottom": anchor.bottom === null ? "auto" : `${anchor.bottom}px`,
    "--mr-steps-room": `${anchor.room}px`,
  } as CSSProperties;

  return createPortal(
    <div
      ref={boxRef}
      className="mr-steps"
      style={position}
      role="dialog"
      aria-label={t("Patient:MedRecord:ProcedureSteps")}
    >
      <div className="mr-steps-head">{t("Patient:MedRecord:ProcedureSteps")}</div>
      <div className="mr-steps-list">
        <StepsOption
          label={t("Patient:MedRecord:ProcedureStepsManual")}
          picked={popup.pickedId === null}
          onPick={popup.onManual}
        />
        <StepsListState popup={popup} />
        {popup.templates.map((template: ProcedureStepTemplateDto) => (
          <StepsOption
            key={template.id}
            label={template.name}
            picked={template.id === popup.pickedId}
            onPick={() => popup.onPick(template)}
          />
        ))}
      </div>
      <StepsFooter popup={popup} />
    </div>,
    document.body,
  );
}
