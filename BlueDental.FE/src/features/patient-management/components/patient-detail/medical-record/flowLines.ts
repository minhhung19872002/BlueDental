/**
 * A blank whose text runs past its line goes on to dotted lines of its own
 * under it, as the paper form is written, rather than wrapping inside one tall
 * box (clinic, 2026-10-19). In a table cell the lines stay in the cell.
 *
 * Only how the sheet is drawn: the blank still holds the one value. The lines
 * it flowed onto carry no field id of their own — they point back at it — so
 * reading the sheet back joins them again (`flowedText`), and nothing stored
 * or answered by the record changes shape. Drawn once the sheet is laid out,
 * because only then is a blank's width known.
 */

import { hasFixedLines, isFixedBlank, spillToLines } from "./fixedLines";
import { isEditableBlank } from "./heldBlanks";
import { drawnLetterSize } from "./lineFit";

const FIELD_SELECTOR = "[data-medical-record-field]";
const TEXT_BLANK_SELECTOR = `${FIELD_SELECTOR}[data-field-type="text"]`;
const BLOCK_SELECTOR = "p, h1, h2, h3, h4, li";

/** On a flowed line's blank: the id of the blank it continues. */
const FLOW_OF = "data-flow-of";
/** "hard" where the text itself broke the line, "soft" where only the width did. */
export const FLOW_BREAK = "data-flow-break";
/** On the block a flowed line sits in — what a cloned table row must leave behind. */
export const FLOW_LINE_ATTR = "data-flow-line";

const COPIED_BLOCK_ATTRIBUTES = ["style", "data-block-align"];
const COPIED_ATTRIBUTES = [
  "class",
  "data-field-type",
  "data-field-width",
  "data-field-full-width",
  "data-placeholder",
  "style",
];

interface Line {
  text: string;
  hard: boolean;
}

function flowedLines(field: Element): Element[] {
  const id = field.getAttribute("data-medical-record-field");
  if (!id) return [];
  return Array.from(field.ownerDocument.querySelectorAll(`[${FLOW_OF}="${CSS.escape(id)}"]`));
}

/** The blank and the lines it flowed onto, in order: where its one value is drawn. */
export function flowParts(field: Element): Element[] {
  return [field, ...flowedLines(field)];
}

/** The blank a line belongs to: the blank itself, or the one a flowed line continues. */
export function flowOwner(blank: Element): Element | null {
  const continued = blank.getAttribute(FLOW_OF);
  if (!continued) return blank;
  return blank.ownerDocument.querySelector(`[data-medical-record-field="${CSS.escape(continued)}"]`);
}

/** The blank's whole text: its own line and the lines it flowed onto, joined as they broke. */
export function flowedText(field: Element): string {
  return flowedLines(field).reduce(
    (text, line) => `${text}${line.getAttribute(FLOW_BREAK) === "hard" ? "\n" : " "}${line.textContent ?? ""}`,
    field.textContent ?? "",
  );
}

/** Whether `node` is the blank or one of the lines it flowed onto — where a caret may be. */
export function isPartOf(field: Element, node: Element | null): boolean {
  if (!node) return false;
  return node === field || node.getAttribute(FLOW_OF) === field.getAttribute("data-medical-record-field");
}

/** Greedy word wrap of each of the text's own lines to `width`, in the blank's type. */
function wrap(text: string, width: number, context: CanvasRenderingContext2D): Line[] {
  const lines: Line[] = [];
  text.split("\n").forEach((part, at) => {
    let line = "";
    let hard = at > 0;
    for (const word of part.split(/ +/)) {
      const next = line ? `${line} ${word}` : word;
      if (line && context.measureText(next).width > width) {
        lines.push({ text: line, hard });
        line = word;
        hard = false;
      } else {
        line = next;
      }
    }
    lines.push({ text: line, hard });
  });
  return lines;
}

function flowLine(field: Element, block: Element, line: Line): HTMLElement {
  const doc = field.ownerDocument;
  const paragraph = doc.createElement("p");
  for (const name of COPIED_BLOCK_ATTRIBUTES) {
    const value = block.getAttribute(name);
    if (value !== null) paragraph.setAttribute(name, value);
  }
  paragraph.setAttribute(FLOW_LINE_ATTR, "true");

  const blank = doc.createElement("span");
  for (const name of COPIED_ATTRIBUTES) {
    const value = field.getAttribute(name);
    if (value !== null) blank.setAttribute(name, value);
  }
  // Flowed while a selection holds the sheet still: the line takes writing once it lets go.
  if (isEditableBlank(field)) blank.setAttribute("contenteditable", "true");
  blank.setAttribute(FLOW_OF, field.getAttribute("data-medical-record-field") ?? "");
  blank.setAttribute(FLOW_BREAK, line.hard ? "hard" : "soft");
  blank.textContent = line.text;

  paragraph.append(blank);
  return paragraph;
}

/**
 * The size the letters are drawn at. A canvas knows no font-size-adjust, and
 * the sheets enlarge their letters with it (sheetCss, R-1234): measured at the
 * bare size, a line held a tenth too many words and wrapped inside its blank
 * instead of flowing on to the next line.
 */
function drawnSize(style: CSSStyleDeclaration): number {
  const size = parseFloat(style.fontSize) || 16;
  const adjust = parseFloat(style.fontSizeAdjust.match(/\d*\.?\d+/)?.[0] ?? "");
  return Number.isFinite(adjust) && adjust > 0 ? drawnLetterSize(size, adjust) : size;
}

/** Breaks one blank's text over lines of its own, if it wraps or breaks at all. */
function flow(field: Element, context: CanvasRenderingContext2D) {
  const text = field.textContent ?? "";
  const block = field.closest(BLOCK_SELECTOR);
  // A row of boxes holds one character to a box, never a line more (mẫu 2).
  if (!text.trim() || !block || field.children.length > 0 || field.hasAttribute("data-boxes")) return;

  const view = field.ownerDocument.defaultView;
  const style = view?.getComputedStyle(field);
  if (!style) return;
  const lineHeight = parseFloat(style.lineHeight) || parseFloat(style.fontSize) * 1.2;
  if (!text.includes("\n") && field.getBoundingClientRect().height < lineHeight * 1.6) return;

  const width = field.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) - 2;
  if (width <= 0) return;
  context.font = `${style.fontStyle} ${style.fontWeight} ${drawnSize(style)}px ${style.fontFamily}`;

  const [first, ...rest] = wrap(text, width, context);
  if (rest.length === 0) return;

  field.textContent = first.text;
  let after: Element = block;
  for (const line of rest) {
    const next = flowLine(field, block, line);
    after.insertAdjacentElement("afterend", next);
    after = next;
  }
}

/** Takes back the lines a blank flowed onto, and writes `text` into it whole. */
function unflow(field: Element, text: string) {
  for (const line of flowedLines(field)) line.closest(`[${FLOW_LINE_ATTR}]`)?.remove();
  field.textContent = text;
}

function contextFor(doc: Document): CanvasRenderingContext2D | null {
  return doc.createElement("canvas").getContext("2d");
}

/**
 * Flows every blank on the laid-out sheet whose text runs past its line. Not
 * on a sheet whose lines are fixed: fitWrittenToLines lays its values out.
 */
export function flowLongBlanks(doc: Document) {
  if (hasFixedLines(doc)) return;
  const context = contextFor(doc);
  if (!context) return;
  doc.querySelectorAll(TEXT_BLANK_SELECTOR).forEach((field) => flow(field, context));
}

/**
 * The last block of the line a blank is written on: its own block, or the last
 * line flowed on under it. What goes on after the blank goes after this.
 */
export function lineEnd(field: Element): Element {
  let end = field.closest(BLOCK_SELECTOR);
  if (!end) return field;
  let next = end.nextElementSibling;
  while (next?.hasAttribute(FLOW_LINE_ATTR)) {
    end = next;
    next = end.nextElementSibling;
  }
  return end;
}

/**
 * Gives blanks new ids, and the lines they flowed onto with them. All found
 * first, then all renamed: one blank may take the id another gives up.
 */
export function renameFlowed(renames: ReadonlyArray<{ field: Element; id: string }>) {
  const found = renames.map(({ field, id }) => ({ field, id, lines: flowedLines(field) }));
  for (const { field, id, lines } of found) {
    field.setAttribute("data-medical-record-field", id);
    lines.forEach((line) => line.setAttribute(FLOW_OF, id));
  }
}

/**
 * Writes a value from outside the sheet into a blank, flowing it again — or,
 * on a sheet whose lines are fixed, laying it on the lines the form prints
 * under the blank (fixedLines.spillToLines): no line is added there.
 */
export function writeFlowed(field: Element, text: string) {
  unflow(field, text);
  if (hasFixedLines(field.ownerDocument)) {
    // A free blank of a fixed sheet keeps it whole, wrapping in its own box.
    if (isFixedBlank(field)) spillToLines(field as HTMLElement);
    return;
  }
  const context = contextFor(field.ownerDocument);
  if (context) flow(field, context);
}
