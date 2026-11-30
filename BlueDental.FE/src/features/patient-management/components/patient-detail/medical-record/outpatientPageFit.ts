/**
 * Bệnh án ngoại trú (mẫu 2) signs its second page under "7. Điều trị ngoại
 * trú", and the signatures are one row that is never split. Once the written
 * answers lose their empty lines (spareLines) the row usually fits under them,
 * but at times by a hair less than the gap Word leaves above it — and then it
 * goes over alone, onto a page of its own (BA 2026-11-30). So when the row
 * runs past its page by no more than that gap, the gap gives way, just enough;
 * when it runs further, nothing changes and the row goes over whole.
 *
 * Measured on the copy made for the printer, laid out at the paper's width:
 * a page begins at each of the sheet's `<hr>`, and holds 275mm — A4 less
 * `@page outpatient-dental`'s 15mm above and 7mm below (sheetCss).
 */

const SIGNATURE_SELECTOR = 'table[data-record-section="signature"]';
const PAGE_HEIGHT_MM = 297 - 15 - 7;
/** A hair under the page, so a sub-pixel difference on paper does not carry the row over. */
const SAFETY_PX = 4;

function millimetres(element: Element, value: number): number {
  const probe = element.ownerDocument.createElement("div");
  probe.style.height = `${value}mm`;
  element.append(probe);
  const px = probe.getBoundingClientRect().height;
  probe.remove();
  return px;
}

/** The page break the signatures' page begins at. */
function pageStart(sheet: HTMLElement, signature: Element): Element | undefined {
  return Array.from(sheet.querySelectorAll(":scope > hr"))
    .filter((hr) => hr.compareDocumentPosition(signature) & Node.DOCUMENT_POSITION_FOLLOWING)
    .pop();
}

function fitSheet(sheet: HTMLElement): void {
  const signature = sheet.querySelector<HTMLElement>(SIGNATURE_SELECTOR);
  if (!signature) return;
  signature.style.removeProperty("margin-top");
  const start = pageStart(sheet, signature);
  if (!start) return;

  const used = signature.getBoundingClientRect().bottom - start.getBoundingClientRect().bottom;
  const overflow = used - millimetres(sheet, PAGE_HEIGHT_MM) + SAFETY_PX;
  if (overflow <= 0) return;
  const gap = parseFloat(getComputedStyle(signature).marginTop);
  if (!(overflow <= gap)) return;

  signature.style.setProperty("margin-top", `${gap - overflow}px`, "important");
}

/** Keeps every mẫu 2 under `root` signed on its page. Call once the copies' type has loaded. */
export function fitOutpatientRecords(root: ParentNode): void {
  root.querySelectorAll<HTMLElement>('.nfc-tpl[data-form="2"]').forEach(fitSheet);
}
