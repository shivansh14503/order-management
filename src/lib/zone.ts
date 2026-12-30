/** A print area on the pouch face. All values are fractions of the face (0..1). */
export type Zone = { x: number; y: number; w: number; h: number };
export type Corner = "nw" | "ne" | "sw" | "se";

/** Smallest side an area can be dragged to, so it can always be grabbed again. */
export const MIN_ZONE = 0.1;

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

type Size = { widthIn: number; heightIn: number };

/** Height ÷ width, in fractions of the pouch face, of an area with the label's real shape. */
export function zoneShape(pouch: Size, label: Size): number {
  return label.heightIn / pouch.heightIn / (label.widthIn / pouch.widthIn);
}

/** Moves the area, stopping at the pouch edges. */
export function moveZone(z: Zone, dx: number, dy: number): Zone {
  return { x: clamp(z.x + dx, 0, 1 - z.w), y: clamp(z.y + dy, 0, 1 - z.h), w: z.w, h: z.h };
}

/**
 * Drags one corner while the opposite corner stays put. With a shape (see
 * zoneShape) the area keeps it; without one, width and height are free.
 */
export function resizeZone(z: Zone, corner: Corner, dx: number, dy: number, shape: number | null): Zone {
  const west = corner === "nw" || corner === "sw";
  const north = corner === "nw" || corner === "ne";
  const roomW = west ? z.x + z.w : 1 - z.x;
  const roomH = north ? z.y + z.h : 1 - z.y;
  let w = z.w + (west ? -dx : dx);
  let h = z.h + (north ? -dy : dy);
  if (shape) {
    w = clamp(Math.max(w, h / shape), Math.max(MIN_ZONE, MIN_ZONE / shape), Math.min(roomW, roomH / shape));
    h = w * shape;
  } else {
    w = clamp(w, MIN_ZONE, roomW);
    h = clamp(h, MIN_ZONE, roomH);
  }
  return { x: west ? z.x + z.w - w : z.x, y: north ? z.y + z.h - h : z.y, w, h };
}

/** Sets one value, as typed. A size that no longer fits moves the area instead of being refused. */
export function setZonePart(z: Zone, part: keyof Zone, value: number, shape: number | null): Zone {
  if (part === "x") return moveZone(z, value - z.x, 0);
  if (part === "y") return moveZone(z, 0, value - z.y);
  let { w, h } = z;
  if (shape) {
    const wanted = part === "w" ? value : value / shape;
    w = clamp(wanted, Math.max(MIN_ZONE, MIN_ZONE / shape), Math.min(1, 1 / shape));
    h = w * shape;
  } else if (part === "w") w = clamp(value, MIN_ZONE, 1);
  else h = clamp(value, MIN_ZONE, 1);
  return moveZone({ x: z.x, y: z.y, w, h }, 0, 0);
}
