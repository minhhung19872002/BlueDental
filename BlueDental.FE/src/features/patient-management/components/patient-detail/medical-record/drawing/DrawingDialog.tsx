import { useCallback, useEffect, useState } from "react";
import { Alert, Spin } from "antd";
import { CheckOutlined } from "@ant-design/icons";
import { AppDialog } from "@/components/AppDialog";
import { t } from "@/lib/i18n";
import { SketchColors } from "./SketchColors";
import { SketchSelectionBar } from "./SketchSelectionBar";
import { SketchTemplateDialogs } from "./SketchTemplateDialogs";
import { SketchTemplateList } from "./SketchTemplateList";
import { SketchTextBox } from "./SketchTextBox";
import { SketchTextToolbar } from "./SketchTextToolbar";
import { SketchToolbar } from "./SketchToolbar";
import { DEFAULT_SKETCH_SETTINGS, SKETCH_HEIGHT, SKETCH_WIDTH, runStyleOf, type SketchSettings } from "./sketch";
import { useSketchCanvas } from "./useSketchCanvas";
import { useSketchFormatting } from "./useSketchFormatting";
import { useSketchShortcuts } from "./useSketchShortcuts";
import { useSketchTemplates } from "./useSketchTemplates";
import "./drawing.css";

interface Props {
  /** The drawing the cell holds now; empty for a fresh one. */
  source: string;
  /** The finished PNG, or "" when the page was left bare. */
  onApply: (png: string) => void;
  onClose: () => void;
}

/**
 * The page at the size the window's height allows (--sketch-page-width, see
 * drawing.css), the templates column at its widest (200px), the gap (16px)
 * and the body's padding (2 × 20px) — at least 1100px (the tools in one row),
 * at most the window.
 */
const DIALOG_WIDTH = "min(calc(100vw - 32px), max(1100px, calc(var(--sketch-page-width) + 256px)))";

/**
 * Drawing "Lược đồ phẫu thuật/thủ thuật": the tools and the shared colour box
 * along the top, "Tải ảnh lên" and the saved templates in a column on the
 * left (R-1395), Paint's text bar docked over the page while the text tool is
 * in use, the page in the cell's own proportions, and "Áp dụng" to put the
 * picture on the sheet. It is kept with the sheet when the sheet is saved —
 * this dialog stores nothing on its own.
 *
 * Mounted only while open, so every opening starts from the cell's picture.
 */
export function DrawingDialog({ source, onApply, onClose }: Props) {
  const [settings, setSettings] = useState(DEFAULT_SKETCH_SETTINGS);
  const [custom, setCustom] = useState<string[]>([]);
  const adopt = useCallback((patch: Partial<SketchSettings>) => setSettings((now) => ({ ...now, ...patch })), []);
  const pad = useSketchCanvas(settings, source, adopt);
  const format = useSketchFormatting(pad, settings, adopt);
  useSketchShortcuts(pad);
  const templates = useSketchTemplates(pad);

  // Words still being typed are put down first; the picture is taken once they are on the page.
  const [applying, setApplying] = useState(false);
  const handleApply = () => {
    if (!pad.typing) return onApply(pad.toPng());
    pad.commitText();
    setApplying(true);
  };
  const { toPng, updateSelected } = pad;
  useEffect(() => {
    if (applying) onApply(toPng());
  }, [applying, onApply, toPng]);

  const handleAddCustom = useCallback(
    (color: string) => setCustom((now) => (now.includes(color) ? now : [...now, color].slice(-10))),
    [],
  );

  return (
    <AppDialog
      open
      centered
      width={DIALOG_WIDTH}
      className="sketch-dialog"
      title={t("Patient:MedRecord:DrawingTitle")}
      subtitle={t("Patient:MedRecord:DrawingHint")}
      canSave={(pad.changed || Boolean(pad.typing)) && !pad.loading}
      saving={applying}
      saveLabel={t("Patient:MedRecord:ApplyDrawing")}
      saveIcon={<CheckOutlined />}
      cancelLabel={t("Patient:Misc:CancelVN")}
      onSave={handleApply}
      onClose={onClose}
    >
      <SketchToolbar
        settings={settings}
        onChange={setSettings}
        history={{ canUndo: pad.canUndo, canRedo: pad.canRedo, onUndo: pad.undo, onRedo: pad.redo, onClear: pad.clear }}
      >
        <SketchColors color={format.color} custom={custom} onPick={format.pickColor} onAddCustom={handleAddCustom} />
      </SketchToolbar>

      {/* Kept in place with any tool, so the page does not jump when the text tool is picked. */}
      <div className="sketch-text-strip">
        {(settings.tool === "text" || pad.typing) && (
          <SketchTextToolbar style={format.textStyle} onChange={format.changeTextStyle} />
        )}
      </div>

      {pad.loadFailed && (
        <Alert className="sketch-alert" type="warning" showIcon message={t("Patient:MedRecord:DrawingLoadFailed")} />
      )}

      <div className="sketch-body">
        <SketchTemplateList
          state={templates.state}
          canManage={templates.canManage}
          canSave={!pad.blank}
          actions={templates.actions}
        />
        <Spin spinning={pad.loading} className="sketch-main">
          <div className="sketch-page">
            <canvas ref={pad.pageRef} className="sketch-canvas" width={SKETCH_WIDTH} height={SKETCH_HEIGHT} />
            <canvas
              ref={pad.inkRef}
              className="sketch-canvas sketch-canvas--ink"
              width={SKETCH_WIDTH}
              height={SKETCH_HEIGHT}
              aria-hidden="true"
            />
            <canvas
              ref={pad.overlayRef}
              className={`sketch-canvas sketch-canvas--input sketch-canvas--${settings.tool}`}
              width={SKETCH_WIDTH}
              height={SKETCH_HEIGHT}
              role="img"
              aria-label={t("Patient:MedRecord:DrawingArea")}
              {...pad.handlers}
            />
            {pad.typing && (
              <SketchTextBox
                key={pad.typing.id}
                draft={pad.typing}
                look={{ color: settings.color, style: runStyleOf(settings.text) }}
                editorRef={pad.textEditor}
                onFrame={pad.setTypingBox}
                onLook={format.onLook}
                onCommit={pad.commitText}
                onCancel={pad.cancelText}
              />
            )}
            {pad.selected && (
              <SketchSelectionBar
                key={pad.selected.id}
                item={pad.selected}
                onResize={(size) => updateSelected({ size })}
                onEditText={() => pad.selected && pad.startEditing(pad.selected)}
                onFlip={pad.flipSelected}
                onDelete={pad.deleteSelected}
              />
            )}
          </div>
        </Spin>
      </div>
      <SketchTemplateDialogs workflow={templates} />
    </AppDialog>
  );
}
