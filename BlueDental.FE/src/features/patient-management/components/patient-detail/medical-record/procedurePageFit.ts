/**
 * Phiếu phẫu thuật/thủ thuật (mẫu 7) is one page, and its signature stays on
 * it (owner, 2026-11-30: "cố gắng không để chỗ ký tên rơi xuống trang phía
 * sau"). The blank form leaves about two lines to spare under the signature;
 * when more is written above — a long Chẩn đoán trước runs on to lines of its
 * own — the TRÌNH TỰ rows give up the room around their line, evenly, down to
 * the line itself, before the signature is carried over. Past that the sheet
 * runs on, and the signature goes over whole (sheetCss keeps it together).
 *
 * Measured on the copy made for the printer, which is laid out in the app's
 * document at the paper's width, with the page's margins as its padding: the
 * copy is one page while it is no taller than a sheet of A4.
 */

/** The written TRÌNH TỰ rows, Word's 23pt each by default (sheetCss). */
const ROW_SELECTOR =
  ':scope > table:not([data-borderless]) td:not(.nfc-medical-record-drawing-cell) > p';

/** The room above and below a row's line, which sheetCss reads. */
const ROW_PAD_PROPERTY = "--procedure-row-pad";

const A4_HEIGHT_MM = 297;

/** A hair under the page, so a sub-pixel difference on paper does not carry the signature over. */
const SAFETY_PX = 4;

function millimetres(element: Element, value: number): number {
  const probe = element.ownerDocument.createElement("div");
  probe.style.height = `${value}mm`;
  element.append(probe);
  const px = probe.getBoundingClientRect().height;
  probe.remove();
  return px;
}

function fitSheet(sheet: HTMLElement): void {
  sheet.style.removeProperty(ROW_PAD_PROPERTY);

  const overflow = sheet.getBoundingClientRect().height - millimetres(sheet, A4_HEIGHT_MM) + SAFETY_PX;
  if (overflow <= 0) return;

  const rows = Array.from(sheet.querySelectorAll<HTMLElement>(ROW_SELECTOR));
  if (!rows.length) return;
  const pad = parseFloat(getComputedStyle(rows[0]).paddingTop);
  const room = rows.length * 2 * pad;
  if (!(room >= overflow)) return;

  sheet.style.setProperty(ROW_PAD_PROPERTY, `${pad - overflow / (2 * rows.length)}px`);
}

/** Fits every mẫu 7 under `root` to its page. Call once the copies' type has loaded. */
export function fitProcedureRecords(root: ParentNode): void {
  root.querySelectorAll<HTMLElement>('.nfc-tpl[data-form="7"]').forEach(fitSheet);
}
