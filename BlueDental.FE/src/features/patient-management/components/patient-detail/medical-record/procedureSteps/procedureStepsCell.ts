import { t } from "@/lib/i18n";
import { flowedText, lineEnd, writeFlowed } from "../flowLines";
import { addLineAfter, renumberLines } from "../lineEditing";
import { GENERATED_ROW_ATTR } from "../rowEditing";

/**
 * The TRÌNH TỰ PHẪU THUẬT/ THỦ THUẬT cell of Phiếu phẫu thuật/ thủ thuật
 * (mẫu 7), and the button on it that opens the saved sequences (BA
 * 2026-12-28, R-1397).
 *
 * The cell is the one beside Lược đồ: eleven printed lines, and any the
 * clinic added under them with Enter. The button sits on its top right corner
 * as Lược đồ's does — the sheet's own, inside its document, so it stays on the
 * cell at every zoom — and never prints (sheetCss). It carries no field id:
 * collecting the sheet never sees it.
 */

/** The first printed line of the cell: how the cell is found. */
const FIRST_LINE_ID = "procedure-record.text.21";
const TEXT_BLANK = '[data-medical-record-field][data-field-type="text"]';
const CELL_CLASS = "nfc-medical-record-steps-cell";
const TOOLS_CLASS = "nfc-medical-record-steps-tools";
const BUTTON_ATTR = "data-procedure-steps";

/** Lucide's list-ordered: a numbered list, for a sequence of steps. */
const LIST_ICON = [
  "M10 12h11",
  "M10 18h11",
  "M10 6h11",
  "M4 10h2",
  "M4 6h1v4",
  "M6 18H4c0-1 2-2 2-3s-1-1.5-2-1",
];

const SVG_NS = "http://www.w3.org/2000/svg";

export function stepsCellOf(doc: Document): HTMLTableCellElement | null {
  return doc.querySelector(`[data-medical-record-field="${FIRST_LINE_ID}"]`)?.closest("td") ?? null;
}

function listIcon(doc: Document): SVGSVGElement {
  const svg = doc.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  for (const d of LIST_ICON) {
    const path = doc.createElementNS(SVG_NS, "path");
    path.setAttribute("d", d);
    svg.append(path);
  }
  return svg;
}

/**
 * Puts the button on the cell, and returns the call that takes it off again.
 * Prepended, not appended: the cell's
 * last line is the one drawn without a dotted rule under it.
 */
export function showStepsButton(cell: HTMLTableCellElement): () => void {
  const doc = cell.ownerDocument;
  const label = t("Patient:MedRecord:ProcedureSteps");
  const button = doc.createElement("button");
  button.type = "button";
  button.className = "nfc-medical-record-drawing-btn";
  button.setAttribute(BUTTON_ATTR, "");
  button.setAttribute("aria-label", label);
  button.setAttribute("aria-haspopup", "dialog");
  button.setAttribute("data-tooltip", label);
  button.append(listIcon(doc));

  const tools = doc.createElement("span");
  tools.className = TOOLS_CLASS;
  tools.append(button);
  cell.classList.add(CELL_CLASS);
  cell.prepend(tools);
  return () => {
    tools.remove();
    cell.classList.remove(CELL_CLASS);
  };
}

/** The button a click landed on, if it is the cell's. */
export function stepsButtonAt(target: EventTarget | null): HTMLElement | null {
  const element = target && "nodeType" in target ? (target as Node) : null;
  const node = element?.nodeType === Node.ELEMENT_NODE ? (element as Element) : (element?.parentElement ?? null);
  return node?.closest<HTMLElement>(`[${BUTTON_ATTR}]`) ?? null;
}

/** The cell's blanks in order: the printed lines and the ones added among them. */
function blanksOf(cell: Element): Element[] {
  return Array.from(cell.querySelectorAll(TEXT_BLANK));
}

/**
 * What is written in the cell, a line to each — a line broken inside its
 * blank counts as two — without the empty lines it ends on.
 */
export function readStepLines(cell: Element): string[] {
  const lines = blanksOf(cell).flatMap((blank) => flowedText(blank).split("\n").map((line) => line.trimEnd()));
  while (lines.length > 0 && lines[lines.length - 1].trim() === "") lines.pop();
  return lines;
}

/**
 * Writes `lines` into the cell in place of what it holds: the lines the
 * clinic added go, the printed ones take the first eleven, and lines are added
 * under the last one for the rest, as Enter adds them. Nothing given clears
 * the cell ("Tự điền").
 */
export function writeStepLines(cell: Element, lines: readonly string[]) {
  cell.querySelectorAll(`p[${GENERATED_ROW_ATTR}]`).forEach((line) => {
    line.querySelectorAll(TEXT_BLANK).forEach((blank) => writeFlowed(blank, ""));
    line.remove();
  });

  const printed = blanksOf(cell);
  printed.forEach((blank, at) => writeFlowed(blank, lines[at] ?? ""));

  let last = printed[printed.length - 1];
  if (!last) return;
  let grown: Element | null = null;
  for (const text of lines.slice(printed.length)) {
    const added = addLineAfter(last, lineEnd(last));
    if (!added) break;
    writeFlowed(added, text);
    grown ??= added;
    last = added;
  }
  if (grown) renumberLines(grown);
}

/**
 * Takes the button, and the room kept for it, off a copy of the sheet. The
 * copy made for the printer is measured on screen to fit its page
 * (procedurePageFit), where the print rules that hide the button do not hold.
 */
export function stripStepsButton(root: ParentNode) {
  root.querySelectorAll(`.${TOOLS_CLASS}`).forEach((tools) => tools.remove());
  root.querySelectorAll(`.${CELL_CLASS}`).forEach((cell) => cell.classList.remove(CELL_CLASS));
}
