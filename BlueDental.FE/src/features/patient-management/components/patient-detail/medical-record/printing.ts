import { holdLines } from "./holdLines";
import { fitOutpatientRecords } from "./outpatientPageFit";
import { fitProcedureRecords } from "./procedurePageFit";
import { PRINT_COPY_CSS } from "./sheetCss";
import { typeReady } from "./sheetFont";
import { hideUnwrittenSpareLines } from "./spareLines";

/**
 * Getting a record onto paper.
 *
 * A sheet is drawn in its own document, inside an iframe, and that document
 * already knows how to print itself: A4 with no printer margin, a page break at
 * every `<hr>`, and rows that may not be split. None of that reaches the
 * printer when the *app's* page is what is printed — to the printer an iframe
 * is a single box, sliced wherever the outer page happens to end, straight
 * through the middle of a row.
 *
 * So the sheets are copied into the app's own document for the duration of the
 * print — the reference does the same, into a hidden block off the left of the
 * page — and the copy is what goes to the printer. The iframe itself is never
 * moved: moving it reloads it and what has been typed is gone.
 */

/** On the body while a record is going to the printer. */
export const PRINTING_CLASS = "mr-printing";

/** The block holding the copies. It is a direct child of `<body>`. */
export const COPY_CLASS = "mr-print-copy";

/** The sheet inside a frame's document — the form itself, not its chrome. */
const SHEET_SELECTOR = ".nfc-tpl";

/**
 * `cloneNode` copies the markup, and the markup is where a blank's text lives,
 * so the writing comes across on its own. A tick box is different: `checked` is
 * a property the clone does not inherit, and the attribute is what the copy
 * will be drawn from.
 */
function carryTickBoxes(from: Element, to: Element): void {
  const live = from.querySelectorAll("input");
  const copies = to.querySelectorAll("input");

  live.forEach((input, at) => {
    const copy = copies[at];
    if (!copy) return;
    if (input.type === "checkbox" || input.type === "radio") {
      if (input.checked) copy.setAttribute("checked", "");
      else copy.removeAttribute("checked");
      return;
    }
    copy.setAttribute("value", input.value);
  });
}

/**
 * Copies these sheets into the app's document, hides everything else, and
 * returns the call that puts the page back.
 *
 * The caller prints between the two.
 */
export function copySheetsForPrint(frames: readonly HTMLIFrameElement[]): () => void {
  const holder = document.createElement("div");
  holder.className = COPY_CLASS;

  const style = document.createElement("style");
  style.textContent = PRINT_COPY_CSS;
  holder.append(style);

  for (const frame of frames) {
    const sheet = frame.contentDocument?.querySelector(SHEET_SELECTOR);
    if (!sheet) continue;
    // What has been written since the sheet opened keeps to its lines too.
    holdLines(sheet.ownerDocument);
    // From another document, so it has to be imported rather than adopted.
    const copy = document.importNode(sheet, true);
    carryTickBoxes(sheet, copy);
    // An answer written on paper keeps no empty lines under it (spareLines).
    hideUnwrittenSpareLines(copy);
    holder.append(copy);
  }

  // First, so that nothing the app cannot hide stands before the sheets — a
  // block there would sit a page name away from the first one and open the
  // job with a blank page (R-1070, medical-record.css).
  document.body.prepend(holder);
  document.body.classList.add(PRINTING_CLASS);

  return () => {
    document.body.classList.remove(PRINTING_CLASS);
    holder.remove();
  };
}

/**
 * Settles once every picture in the copies has loaded — the drawing on Phiếu
 * phẫu thuật/thủ thuật. A copy is a new document's worth of `<img>` that starts
 * loading only when it is made, and printing straight away put an empty cell on
 * paper. A picture that fails is printed without, rather than holding the print.
 *
 * The letters likewise: on a machine without Times New Roman the copy is set in
 * the face the app carries (sheetFont), fetched into this document only now.
 *
 * Then, set in its type, mẫu 7 is fitted to its page (procedurePageFit), and
 * mẫu 2's signatures to theirs (outpatientPageFit).
 */
export async function copiesReadyToPrint(within = 4000): Promise<void> {
  const pictures = Array.from(document.querySelectorAll<HTMLImageElement>(`.${COPY_CLASS} img`));
  const loaded = Promise.all([
    ...pictures.map((picture) => picture.decode().catch(() => undefined)),
    typeReady(document, within),
  ]);
  await Promise.race([loaded, new Promise((settle) => window.setTimeout(settle, within))]);
  document.querySelectorAll(`.${COPY_CLASS}`).forEach((copy) => {
    fitProcedureRecords(copy);
    fitOutpatientRecords(copy);
  });
}

/**
 * The frames drawing these sheets, once each of them has a form in it.
 *
 * Printing usually follows a click that opens the sheet, and React has not
 * drawn it yet when the handler runs — let alone loaded the document inside.
 * Whoever asked to print waits here for the paper to exist.
 */
export async function framesForSheets(
  ids: readonly string[],
  within = 4000,
): Promise<HTMLIFrameElement[]> {
  const deadline = performance.now() + within;

  for (;;) {
    const frames = ids.map((id) =>
      document.querySelector<HTMLIFrameElement>(`[data-sheet-id="${CSS.escape(id)}"] iframe`),
    );
    const ready = frames.filter(
      (frame): frame is HTMLIFrameElement =>
        frame !== null && Boolean(frame.contentDocument?.querySelector(SHEET_SELECTOR)),
    );

    if (ready.length === ids.length) return ready;
    if (performance.now() > deadline) return ready;
    await new Promise((settle) => requestAnimationFrame(settle));
  }
}
