/**
 * The dotted lines a form leaves under a heading for the answer to run on to
 * — "4. Tóm tắt bệnh án:" and the five lines under it — are there for a hand
 * that has not written yet. Once the answer is written, the clinic prints it
 * without the lines left over (BA 2026-11-30: "khi đã fill data đủ rồi thì khi
 * preview in và in thì bỏ luôn những dòng trống chấm đi"); a heading nothing
 * was written under keeps all its lines, to be filled in by hand.
 *
 * Only the copy made for the printer (printing.ts): on screen every line stays,
 * to write more. The lines are hidden, not removed, so the forms' own rules
 * that count siblings still find theirs.
 */

const TEXT_BLANK_SELECTOR = '[data-medical-record-field][data-field-type="text"]';
/** On the block a blank's overflowing text was drawn on to (flowLines). */
const FLOW_LINE_SELECTOR = "[data-flow-line]";

const written = (node: Element) => (node.textContent ?? "").trim() !== "";

/** A paragraph that is nothing but one blank running the width of the line. */
function isSpareLine(block: Element): boolean {
  if (block.tagName !== "P" || block.matches(FLOW_LINE_SELECTOR)) return false;
  const blanks = block.querySelectorAll(TEXT_BLANK_SELECTOR);
  if (blanks.length !== 1 || blanks[0].getAttribute("data-field-full-width") !== "true") return false;
  if (block.querySelector("input, img")) return false;
  const label = Array.from(block.childNodes).reduce(
    (text, node) => (node.contains(blanks[0]) ? text : text + (node.textContent ?? "")),
    "",
  );
  return label.trim() === "";
}

/** The lines under a heading: its spare lines and the lines its text flowed on to. */
function linesUnder(heading: Element): Element[] {
  const lines: Element[] = [];
  let next = heading.nextElementSibling;
  while (next && (isSpareLine(next) || next.matches(FLOW_LINE_SELECTOR))) {
    lines.push(next);
    next = next.nextElementSibling;
  }
  return lines;
}

/** Whether the heading's own last blank — the one its lines continue — has been written in. */
function headingWritten(heading: Element): boolean {
  const blanks = heading.querySelectorAll(TEXT_BLANK_SELECTOR);
  const last = blanks[blanks.length - 1];
  return last !== undefined && written(last);
}

/** Hides, in every sheet under `root`, the empty spare lines of an answer already written. */
export function hideUnwrittenSpareLines(root: ParentNode): void {
  root.querySelectorAll("p").forEach((heading) => {
    if (isSpareLine(heading) || heading.matches(FLOW_LINE_SELECTOR)) return;
    const lines = linesUnder(heading);
    const spare = lines.filter(isSpareLine);
    if (!spare.length) return;
    if (!headingWritten(heading) && !lines.some(written)) return;
    for (const line of spare) {
      if (!written(line)) (line as HTMLElement).style.setProperty("display", "none", "important");
    }
  });
}
