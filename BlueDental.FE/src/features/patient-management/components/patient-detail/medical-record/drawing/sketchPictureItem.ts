import { SKETCH_HEIGHT, SKETCH_WIDTH, type Cut, type Item, type Point } from "./sketch";
import type { Bounds } from "./sketchPaint";

/**
 * A picture from the computer on the drawing pad (R-1395), handled as Paint
 * handles one pasted in: a dashed frame with eight squares to size it by, a
 * round knob above it to turn it, a drag inside it to move it, and a bar under
 * it to mirror it. The corners keep its proportions — Shift stretches it
 * freely — and turning snaps to the square angles, or to 15° steps with Shift.
 *
 * Everything is in page pixels except where `unit` comes in: the frame is
 * drawn, and grabbed, at one size on the screen however large the page shows.
 */

export type PictureItem = Extract<Item, { kind: "picture" }>;
export type PictureGrip = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw" | "rotate";
type SizeGrip = Exclude<PictureGrip, "rotate">;

/** Kept on its own canvas no larger than this along its long side: enough for the page, not a camera's 12 megapixels. */
const LONGEST_SIDE = 2048;
/** How much of the page a picture takes when it is put on, at most; a small one keeps its own size. */
const FIT_SHARE = 0.8;
/** No picture is sized smaller than this, in page pixels. */
export const PICTURE_MIN = 24;

/** On the screen, in CSS pixels. */
const HANDLE = 10;
const KNOB_RADIUS = 11;
const KNOB_GAP = 30;
const GRAB_SLACK = 5;

const SNAP = (4 * Math.PI) / 180;
const SHIFT_STEP = Math.PI / 12;

/** Which way each square pulls: -1 the left or top side, 1 the right or bottom. */
const GRIP_SIDES: Record<SizeGrip, { sx: -1 | 0 | 1; sy: -1 | 0 | 1 }> = {
  nw: { sx: -1, sy: -1 },
  ne: { sx: 1, sy: -1 },
  se: { sx: 1, sy: 1 },
  sw: { sx: -1, sy: 1 },
  n: { sx: 0, sy: -1 },
  e: { sx: 1, sy: 0 },
  s: { sx: 0, sy: 1 },
  w: { sx: -1, sy: 0 },
};
const SIZE_GRIPS = Object.keys(GRIP_SIDES) as SizeGrip[];

/** The cursors of a frame's squares, by the way the square pulls on the screen. */
const RESIZE_CURSORS = ["ew", "nwse", "ns", "nesw"] as const;
export type PictureCursor = (typeof RESIZE_CURSORS)[number] | "rotate";

/** The image read off the file, on a canvas of its own at no more than {@link LONGEST_SIDE}. */
export function pictureSheet(image: HTMLImageElement): HTMLCanvasElement {
  const scale = Math.min(1, LONGEST_SIDE / Math.max(image.naturalWidth, image.naturalHeight));
  const sheet = document.createElement("canvas");
  sheet.width = Math.max(1, Math.round(image.naturalWidth * scale));
  sheet.height = Math.max(1, Math.round(image.naturalHeight * scale));
  sheet.getContext("2d")?.drawImage(image, 0, 0, sheet.width, sheet.height);
  return sheet;
}

/** The picture as it goes on: in the middle of the page, upright, and whole. */
export function newPicture(id: string, image: HTMLCanvasElement): PictureItem {
  const scale = Math.min(1, (FIT_SHARE * SKETCH_WIDTH) / image.width, (FIT_SHARE * SKETCH_HEIGHT) / image.height);
  return {
    id,
    kind: "picture",
    image,
    center: { x: SKETCH_WIDTH / 2, y: SKETCH_HEIGHT / 2 },
    width: Math.max(PICTURE_MIN, image.width * scale),
    height: Math.max(PICTURE_MIN, image.height * scale),
    angle: 0,
    flipX: false,
    flipY: false,
  };
}

function turn({ x, y }: Point, angle: number): Point {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return { x: x * cos - y * sin, y: x * sin + y * cos };
}

/** A point given across the picture — from its middle, along its own sides — on the page. */
export function toPage(item: PictureItem, local: Point): Point {
  const turned = turn(local, item.angle);
  return { x: item.center.x + turned.x, y: item.center.y + turned.y };
}

/** A point of the page, from the picture's middle along its own sides. */
export function toLocal(item: PictureItem, point: Point): Point {
  return turn({ x: point.x - item.center.x, y: point.y - item.center.y }, -item.angle);
}

function cornersOf(item: PictureItem): Point[] {
  const w = item.width / 2;
  const h = item.height / 2;
  return [{ x: -w, y: -h }, { x: w, y: -h }, { x: w, y: h }, { x: -w, y: h }].map((corner) => toPage(item, corner));
}

/** The upright box around the picture as it is turned. */
export function pictureBounds(item: PictureItem): Bounds {
  const corners = cornersOf(item);
  const xs = corners.map((corner) => corner.x);
  const ys = corners.map((corner) => corner.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}

/** Whether `point` is on the picture, or within `slop` of its edge. */
export function containsPoint(item: PictureItem, point: Point, slop = 0): boolean {
  const local = toLocal(item, point);
  return Math.abs(local.x) <= item.width / 2 + slop && Math.abs(local.y) <= item.height / 2 + slop;
}

export function paintPicture(ctx: CanvasRenderingContext2D, item: PictureItem) {
  ctx.save();
  ctx.imageSmoothingQuality = "high";
  ctx.translate(item.center.x, item.center.y);
  ctx.rotate(item.angle);
  ctx.scale(item.flipX ? -1 : 1, item.flipY ? -1 : 1);
  ctx.drawImage(item.image, -item.width / 2, -item.height / 2, item.width, item.height);
  ctx.restore();
}

function onPage({ x, y }: Point, margin: number): boolean {
  return x >= margin && y >= margin && x <= SKETCH_WIDTH - margin && y <= SKETCH_HEIGHT - margin;
}

/**
 * Where the knob that turns the picture is: above the middle of its top side,
 * as in Paint — or just inside that side when above it would be off the page,
 * so a picture pushed to the top can still be turned.
 */
export function knobOf(item: PictureItem, unit: number): Point {
  const above = toPage(item, { x: 0, y: -item.height / 2 - KNOB_GAP * unit });
  if (onPage(above, KNOB_RADIUS * unit)) return above;
  return toPage(item, { x: 0, y: -item.height / 2 + KNOB_GAP * unit });
}

function handleOf(item: PictureItem, grip: SizeGrip): Point {
  const { sx, sy } = GRIP_SIDES[grip];
  return toPage(item, { x: (sx * item.width) / 2, y: (sy * item.height) / 2 });
}

/** The part of the frame under the pointer, if any: the knob, then the corners, then the sides. */
export function gripAt(item: PictureItem, point: Point, unit: number): PictureGrip | null {
  const near = (at: Point, reach: number) => Math.hypot(point.x - at.x, point.y - at.y) <= reach * unit;
  if (near(knobOf(item, unit), KNOB_RADIUS + GRAB_SLACK)) return "rotate";
  return SIZE_GRIPS.find((grip) => near(handleOf(item, grip), HANDLE / 2 + GRAB_SLACK)) ?? null;
}

/** The cursor over a part of the frame, turned with the picture. */
export function cursorOf(item: PictureItem, grip: PictureGrip): PictureCursor {
  if (grip === "rotate") return "rotate";
  const { sx, sy } = GRIP_SIDES[grip];
  const quarter = Math.PI / 4;
  const way = Math.atan2(sy, sx) + item.angle;
  const step = Math.round(way / quarter);
  return RESIZE_CURSORS[((step % 4) + 4) % 4];
}

/** Within (-π, π]. */
function normalised(angle: number): number {
  const turned = angle % (Math.PI * 2);
  if (turned > Math.PI) return turned - Math.PI * 2;
  if (turned <= -Math.PI) return turned + Math.PI * 2;
  return turned;
}

function snapped(angle: number, free: boolean): number {
  if (free) return Math.round(angle / SHIFT_STEP) * SHIFT_STEP;
  const square = Math.round(angle / (Math.PI / 2)) * (Math.PI / 2);
  return Math.abs(angle - square) <= SNAP ? square : angle;
}

function turned(start: PictureItem, from: Point, to: Point, shift: boolean): PictureItem {
  const { center } = start;
  const by = Math.atan2(to.y - center.y, to.x - center.x) - Math.atan2(from.y - center.y, from.x - center.x);
  return { ...start, angle: normalised(snapped(normalised(start.angle + by), shift)) };
}

function sized(start: PictureItem, grip: SizeGrip, from: Point, to: Point, free: boolean): PictureItem {
  const { sx, sy } = GRIP_SIDES[grip];
  const pulled = turn({ x: to.x - from.x, y: to.y - from.y }, -start.angle);
  let width = start.width + sx * pulled.x;
  let height = start.height + sy * pulled.y;

  if (sx !== 0 && sy !== 0 && !free) {
    // Along the diagonal, so the picture keeps its proportions.
    const along = (width * start.width + height * start.height) / (start.width ** 2 + start.height ** 2);
    const least = Math.max(PICTURE_MIN / start.width, PICTURE_MIN / start.height);
    const scale = Math.max(least, along);
    width = start.width * scale;
    height = start.height * scale;
  } else {
    if (sx === 0) width = start.width;
    if (sy === 0) height = start.height;
    width = Math.max(PICTURE_MIN, width);
    height = Math.max(PICTURE_MIN, height);
  }

  // The side across from the one pulled stays where it is.
  const center = toPage(start, { x: (sx * (width - start.width)) / 2, y: (sy * (height - start.height)) / 2 });
  return { ...start, center, width, height };
}

/**
 * The picture as a drag of part of its frame leaves it, from where it was when
 * the drag began; what the eraser took goes along with it.
 */
export function dragPicture(start: PictureItem, grip: PictureGrip, from: Point, to: Point, shift: boolean): PictureItem {
  const next = grip === "rotate" ? turned(start, from, to, shift) : sized(start, grip, from, to, shift);
  return { ...next, cuts: carryCuts(start, next) };
}

export function flipPicture(item: PictureItem, axis: "x" | "y"): PictureItem {
  const next = axis === "x" ? { ...item, flipX: !item.flipX } : { ...item, flipY: !item.flipY };
  return { ...next, cuts: carryCuts(item, next) };
}

/**
 * What the eraser rubbed out of the picture, moved to where those parts of the
 * picture now are: by where they lay across it, mirrored when it is.
 */
export function carryCuts(before: PictureItem, after: PictureItem): Cut[] | undefined {
  if (!before.cuts?.length) return before.cuts;
  const mirrorX = before.flipX !== after.flipX ? -1 : 1;
  const mirrorY = before.flipY !== after.flipY ? -1 : 1;
  const scaleX = after.width / before.width;
  const scaleY = after.height / before.height;
  const carry = (point: Point) => {
    const local = toLocal(before, point);
    return toPage(after, { x: local.x * scaleX * mirrorX, y: local.y * scaleY * mirrorY });
  };
  return before.cuts.map((cut) => ({ size: cut.size * Math.sqrt(scaleX * scaleY), points: cut.points.map(carry) }));
}

/** The frame around the picture picked out: dashed sides, eight squares, and the knob. */
export function paintPictureFrame(ctx: CanvasRenderingContext2D, item: PictureItem, unit: number) {
  const w = item.width;
  const h = item.height;
  ctx.save();
  ctx.translate(item.center.x, item.center.y);
  ctx.rotate(item.angle);
  // White under the dashes, so the frame shows on a dark picture as on a light one.
  ctx.lineWidth = 3 * unit;
  ctx.strokeStyle = "rgba(255, 255, 255, .9)";
  ctx.strokeRect(-w / 2, -h / 2, w, h);
  ctx.lineWidth = 1.25 * unit;
  ctx.strokeStyle = "rgba(15, 23, 42, .8)";
  ctx.setLineDash([5 * unit, 4 * unit]);
  ctx.strokeRect(-w / 2, -h / 2, w, h);
  ctx.setLineDash([]);

  const side = HANDLE * unit;
  ctx.fillStyle = "#ffffff";
  for (const grip of SIZE_GRIPS) {
    const { sx, sy } = GRIP_SIDES[grip];
    const x = (sx * w) / 2 - side / 2;
    const y = (sy * h) / 2 - side / 2;
    ctx.fillRect(x, y, side, side);
    ctx.strokeRect(x, y, side, side);
  }
  ctx.restore();
  paintKnob(ctx, knobOf(item, unit), unit);
}

/** A white disc with a turning arrow in it. */
function paintKnob(ctx: CanvasRenderingContext2D, at: Point, unit: number) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(at.x, at.y, KNOB_RADIUS * unit, 0, Math.PI * 2);
  ctx.fillStyle = "#ffffff";
  ctx.shadowColor = "rgba(15, 23, 42, .3)";
  ctx.shadowBlur = 4 * unit;
  ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.lineWidth = 1.25 * unit;
  ctx.strokeStyle = "rgba(15, 23, 42, .8)";
  ctx.stroke();

  const radius = 5 * unit;
  const start = -Math.PI * 0.35;
  const end = Math.PI * 1.25;
  ctx.beginPath();
  ctx.arc(at.x, at.y, radius, start, end);
  ctx.lineWidth = 1.5 * unit;
  ctx.lineCap = "round";
  ctx.stroke();
  // The arrowhead where the arc ends, pointing on round the circle.
  const tip = { x: at.x + radius * Math.cos(end), y: at.y + radius * Math.sin(end) };
  const along = { x: -Math.sin(end), y: Math.cos(end) };
  const across = { x: Math.cos(end), y: Math.sin(end) };
  const head = 3 * unit;
  ctx.beginPath();
  ctx.moveTo(tip.x - along.x * head + across.x * head * 0.8, tip.y - along.y * head + across.y * head * 0.8);
  ctx.lineTo(tip.x, tip.y);
  ctx.lineTo(tip.x - along.x * head - across.x * head * 0.8, tip.y - along.y * head - across.y * head * 0.8);
  ctx.stroke();
  ctx.restore();
}
