/**
 * Bệnh án chỉnh nha (mẫu 3) signs at the foot of its last page (owner,
 * 2026-12-01: "neo phần ký tên vào cuối trang"). VIII. CHẨN ĐOÁN always starts
 * that page (sheetCss), so the page holds VIII to the end; whatever room it
 * leaves goes above "Tôi …… (Khách hàng tự ghi …)", which carries the
 * signatures under it down to the foot. When VIII and IX run past one page the
 * signatures stay where they fall.
 *
 * Measured on the copy made for the printer, laid out in the app's document at
 * the paper's width with mẫu 3's paper spacing (ORTHODONTIC_PAPER_CSS).
 */

/** The room the 5mm page leaves: A4 less 5mm above and below. */
const PAGE_HEIGHT_MM = 297 - 2 * 5;

/** A hair under the page, so a sub-pixel difference on paper does not carry the signatures over. */
const SAFETY_PX = 6;

/** The room above the signatures, which sheetCss reads. */
const GAP_PROPERTY = "--orthodontic-sign-gap";

const LAST_PAGE_HEADING = /^\s*VIII\./;

function millimetres(element: Element, value: number): number {
  const probe = element.ownerDocument.createElement("div");
  probe.style.height = `${value}mm`;
  element.append(probe);
  const px = probe.getBoundingClientRect().height;
  probe.remove();
  return px;
}

function fitSheet(sheet: HTMLElement): void {
  sheet.style.removeProperty(GAP_PROPERTY);

  const children = Array.from(sheet.children);
  const heading = children.find(
    (child) => child.tagName === "H2" && LAST_PAGE_HEADING.test(child.textContent ?? ""),
  );
  if (!heading || !sheet.querySelector(':scope > p[data-record-section="orthodontic-agreement"]')) return;

  const bottom = Math.max(...children.map((child) => child.getBoundingClientRect().bottom));
  const used = bottom - heading.getBoundingClientRect().top;
  const room = millimetres(sheet, PAGE_HEIGHT_MM) - used - SAFETY_PX;
  if (room > 0) sheet.style.setProperty(GAP_PROPERTY, `${room}px`);
}

/** Sets every mẫu 3 under `root` to sign at the foot of its last page. Call once the copies' type has loaded. */
export function fitOrthodonticSignatures(root: ParentNode): void {
  root.querySelectorAll<HTMLElement>('.nfc-tpl[data-form="3"]').forEach(fitSheet);
}
