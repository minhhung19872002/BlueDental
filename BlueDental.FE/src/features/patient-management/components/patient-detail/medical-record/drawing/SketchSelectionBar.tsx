import { useState, type CSSProperties } from "react";
import { Slider } from "antd";
import { FlipHorizontal2, FlipVertical2, PencilLine, Trash2 } from "lucide-react";
import { t } from "@/lib/i18n";
import { SIZE_RANGE, SKETCH_HEIGHT, SKETCH_WIDTH, type Item } from "./sketch";
import { boundsOf } from "./sketchPaint";

interface Props {
  item: Item;
  onResize: (size: number) => void;
  onEditText: () => void;
  onFlip: (axis: "x" | "y") => void;
  onDelete: () => void;
}

/** Where the bar goes: under the item while there is room, else over it — or, for a picture filling the page, inside its foot. */
function placementOf(item: Item): "below" | "above" | "inside" {
  const box = boundsOf(item);
  if ((box.y + box.height) / SKETCH_HEIGHT < 0.82) return "below";
  if (item.kind === "picture" && box.y / SKETCH_HEIGHT < 0.12) return "inside";
  return "above";
}

const clamp = (share: number) => Math.min(1, Math.max(0, share));

/**
 * What can be done to the item picked out with the select tool, on a small bar
 * under it: a stroke or shape can be made thicker or thinner, words opened for
 * typing again, a picture mirrored (R-1395), and any of them deleted. Moving
 * is a drag — sizing and turning a picture too, by its frame; recolouring is
 * a click on the colour box.
 */
export function SketchSelectionBar({ item, onResize, onEditText, onFlip, onDelete }: Props) {
  const [size, setSize] = useState(item.kind === "stroke" || item.kind === "shape" ? item.size : 0);
  const box = boundsOf(item);
  const range = item.kind === "stroke" ? SIZE_RANGE[item.tool] : SIZE_RANGE.shape;

  return (
    <div
      className={`sketch-selection-bar sketch-selection-bar--${placementOf(item)}`}
      role="toolbar"
      aria-label={t("Patient:MedRecord:Selection")}
      style={
        {
          "--sel-x": clamp((box.x + box.width / 2) / SKETCH_WIDTH),
          "--sel-top": clamp(box.y / SKETCH_HEIGHT),
          "--sel-bottom": clamp((box.y + box.height) / SKETCH_HEIGHT),
        } as CSSProperties
      }
    >
      {item.kind === "text" && (
        <button type="button" className="sketch-selection-btn" onClick={onEditText}>
          <PencilLine size={14} />
          {t("Patient:MedRecord:EditText")}
        </button>
      )}
      {item.kind === "picture" && (
        <>
          <button type="button" className="sketch-selection-btn" onClick={() => onFlip("x")}>
            <FlipHorizontal2 size={14} />
            {t("Patient:MedRecord:FlipHorizontal")}
          </button>
          <button type="button" className="sketch-selection-btn" onClick={() => onFlip("y")}>
            <FlipVertical2 size={14} />
            {t("Patient:MedRecord:FlipVertical")}
          </button>
        </>
      )}
      {(item.kind === "stroke" || item.kind === "shape") && (
        <Slider
          className="sketch-selection-size"
          min={range.min}
          max={range.max}
          value={size}
          onChange={setSize}
          onChangeComplete={onResize}
          aria-label={t("Patient:MedRecord:StrokeSize")}
          tooltip={{ formatter: (value) => `${value}px` }}
        />
      )}
      <button
        type="button"
        className="sketch-selection-btn sketch-selection-btn--danger"
        aria-label={t("Patient:MedRecord:DeleteSelection")}
        title={`${t("Patient:MedRecord:DeleteSelection")} (Delete)`}
        onClick={onDelete}
      >
        <Trash2 size={14} />
      </button>
    </div>
  );
}
