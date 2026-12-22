import { SKETCH_HEIGHT, SKETCH_WIDTH } from "./sketch";
import { pictureSheet } from "./sketchPictureItem";

/**
 * Pictures put on the drawing pad (R-1395). An image from the computer is read
 * at its own size and becomes a picture on the page, to move, size, turn and
 * flip (sketchPictureItem). A saved template is laid on a page-sized canvas
 * once, whole and centred in its own proportions ("contain"), and goes under
 * everything as the backdrop — it was saved from this same page.
 */

/** What "Tải ảnh lên" offers; anything the browser cannot decode is refused when read. */
export const PICTURE_ACCEPT = "image/png,image/jpeg,image/webp,image/gif,image/bmp";

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => (image.naturalWidth > 0 ? resolve(image) : reject(new Error("empty image")));
    image.onerror = () => reject(new Error("unreadable image"));
    image.src = src;
  });
}

/** The image whole on a page-sized sheet, as large as fits; the margins stay clear. */
export function fitToPage(image: HTMLImageElement): HTMLCanvasElement {
  const sheet = document.createElement("canvas");
  sheet.width = SKETCH_WIDTH;
  sheet.height = SKETCH_HEIGHT;
  const scale = Math.min(SKETCH_WIDTH / image.naturalWidth, SKETCH_HEIGHT / image.naturalHeight);
  const width = image.naturalWidth * scale;
  const height = image.naturalHeight * scale;
  const ctx = sheet.getContext("2d");
  ctx?.drawImage(image, (SKETCH_WIDTH - width) / 2, (SKETCH_HEIGHT - height) / 2, width, height);
  return sheet;
}

/** A file from the computer, ready to go on the page as a picture; rejects one that is not a picture. */
export async function pictureOfFile(file: File): Promise<HTMLCanvasElement> {
  if (!file.type.startsWith("image/") || file.type === "image/svg+xml") throw new Error("not a picture");
  const url = URL.createObjectURL(file);
  try {
    return pictureSheet(await loadImage(url));
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** A saved template as a backdrop. */
export async function pictureOfUrl(url: string): Promise<HTMLCanvasElement> {
  return fitToPage(await loadImage(url));
}

export function pngBlobOf(dataUrl: string): Blob {
  const text = atob(dataUrl.slice(dataUrl.indexOf(",") + 1));
  const bytes = new Uint8Array(text.length);
  for (let at = 0; at < text.length; at += 1) bytes[at] = text.charCodeAt(at);
  return new Blob([bytes], { type: "image/png" });
}
