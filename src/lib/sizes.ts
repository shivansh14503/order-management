/** Pouch and label sizes are stored in inches and shown in the unit the admin chose. */
export type SizeUnit = "IN" | "CM";

const CM_PER_IN = 2.54;

export function toInches(value: number, unit: SizeUnit): number {
  return unit === "CM" ? value / CM_PER_IN : value;
}

export function fromInches(inches: number, unit: SizeUnit): number {
  const v = unit === "CM" ? inches * CM_PER_IN : inches;
  return Math.round(v * 100) / 100;
}

export function unitLabel(unit: SizeUnit): string {
  return unit === "CM" ? "cm" : "in";
}

/** "4 × 6 in" */
export function sizeText(widthIn: number, heightIn: number, unit: SizeUnit): string {
  return `${fromInches(widthIn, unit)} × ${fromInches(heightIn, unit)} ${unitLabel(unit)}`;
}

/** The name a pouch or label gets when the admin doesn't type one: "4x6", "10x15 cm". */
export function defaultSizeName(width: number, height: number, unit: SizeUnit): string {
  return `${width}x${height}${unit === "CM" ? " cm" : ""}`;
}

/** "4x6" reads better as "4×6"; other names are shown as typed. */
export function displayName(code: string): string {
  return code.replace(/(\d)x(\d)/g, "$1×$2");
}

/**
 * Where a label of this size sits on the pouch face by default: centred, a
 * little below the zip. All values are fractions of the pouch face.
 */
export function defaultZone(pouch: { widthIn: number; heightIn: number }, label: { widthIn: number; heightIn: number }) {
  const realW = label.widthIn / pouch.widthIn;
  const realH = label.heightIn / pouch.heightIn;
  // A label too big for the pouch is scaled down as a whole, so it keeps its shape.
  const scale = Math.min(1, 0.96 / realW, 0.8 / realH);
  const w = realW * scale;
  const h = realH * scale;
  const x = (1 - w) / 2;
  const y = Math.max(0, Math.min(1 - h - 0.04, Math.max(0.15, (1 - h) / 2 + 0.05)));
  const r = (n: number) => Math.round(n * 1000) / 1000;
  return { x: r(x), y: r(y), w: r(w), h: r(h) };
}

/** Where the product details and MRP go on the back until the admin moves them (also the database default). */
export const DEFAULT_BACK_ZONE = { x: 0.12, y: 0.24, w: 0.76, h: 0.5 };
