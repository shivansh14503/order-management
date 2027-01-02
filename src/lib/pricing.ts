import { formatCount, formatPaise } from "@/lib/format";
import { MAX_AMOUNT, MAX_BULK_KG, MAX_FILL_GRAMS, MAX_QTY } from "@/lib/limits";

/**
 * Costing rules (all money in integer paise).
 *
 *   fruit      = fill grams × rate per kg ÷ 1000, rounded to the paisa
 *   per piece  = fruit + pouch + label + shipping
 *   line total = per piece × quantity
 *   GST        = estimated per line from the product's GST rate (added on invoice)
 *
 * Profit is already inside the master rates.
 */

export type RateInputs = {
  fillGrams: number;
  ratePerKgPaise: number;
  pouchRatePaise: number;
  labelRatePaise: number;
  shippingRatePaise: number;
};

export type PieceBreakdown = RateInputs & {
  fruitPaise: number;
  unitPricePaise: number;
};

function assertWhole(name: string, n: number) {
  if (!Number.isInteger(n) || n < 0) throw new Error(`${name} must be a whole, non-negative number, got ${n}`);
}

export function pricePerPiece(r: RateInputs): PieceBreakdown {
  assertWhole("fillGrams", r.fillGrams);
  assertWhole("ratePerKgPaise", r.ratePerKgPaise);
  assertWhole("pouchRatePaise", r.pouchRatePaise);
  assertWhole("labelRatePaise", r.labelRatePaise);
  assertWhole("shippingRatePaise", r.shippingRatePaise);
  const fruitPaise = Math.round((r.fillGrams * r.ratePerKgPaise) / 1000);
  return {
    ...r,
    fruitPaise,
    unitPricePaise: fruitPaise + r.pouchRatePaise + r.labelRatePaise + r.shippingRatePaise,
  };
}

export function lineTotal(unitPricePaise: number, quantity: number): number {
  assertWhole("quantity", quantity);
  return unitPricePaise * quantity;
}

export function gstEstimate(lineTotalPaise: number, gstBps: number): number {
  return Math.round((lineTotalPaise * gstBps) / 10_000);
}

/** Pouches are ordered in steps; 1 = any number. */
export type QuantityRule = { qtyStep: number };

/** Returns an error message, or null if the quantity is allowed. */
export function checkQuantity(quantity: number, rule: QuantityRule): string | null {
  if (!Number.isInteger(quantity) || quantity <= 0) return "Enter a whole number of pouches";
  if (quantity > MAX_QTY) return `That is too many. The most is ${formatCount(MAX_QTY)} pouches at a time.`;
  if (rule.qtyStep > 1 && quantity % rule.qtyStep !== 0) return `Order in multiples of ${formatCount(rule.qtyStep)}`;
  return null;
}

/** The smallest quantity that can be ordered and is at least `wanted`. */
export function orderableQty(wanted: number, rule: QuantityRule): number {
  const step = Math.max(1, rule.qtyStep);
  return Math.max(1, Math.ceil(wanted / step)) * step;
}

export type OrderTotals = { subtotalPaise: number; gstEstimatePaise: number; totalPaise: number };

export function orderTotals(lines: { lineTotalPaise: number; gstBps: number }[]): OrderTotals {
  const subtotalPaise = lines.reduce((s, l) => s + l.lineTotalPaise, 0);
  const gstEstimatePaise = lines.reduce((s, l) => s + gstEstimate(l.lineTotalPaise, l.gstBps), 0);
  return { subtotalPaise, gstEstimatePaise, totalPaise: subtotalPaise + gstEstimatePaise };
}

/** Returns an error message, or null if one order can cost this much. */
export function checkTotal(totalPaise: number): string | null {
  if (totalPaise <= MAX_AMOUNT) return null;
  return `One order can be up to ${formatPaise(MAX_AMOUNT).replace(/\.00$/, "")} with GST. Split it into smaller orders, or message us.`;
}

/** Said when a payment is more than what is still due, which is mostly a slipped digit. Up to a rupee is rounding. */
export function overDue(amountPaise: number, duePaise: number): string | null {
  const more = amountPaise - duePaise;
  if (more <= 100) return null;
  return duePaise > 0 ? `This is ${formatPaise(more)} more than the ${formatPaise(duePaise)} still due.` : "This order is already paid in full.";
}

/** Rupees as typed by an admin ("5", "3.50") to paise. Returns null if invalid. */
export function rupeesToPaise(input: string): number | null {
  const s = input.trim().replace(/,/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  const [whole, frac = ""] = s.split(".");
  return Number(whole) * 100 + Number(frac.padEnd(2, "0"));
}

/** Kilograms as typed by an admin ("10", "2.5", "1,000 kg") to grams. Returns null if invalid. */
export function kgToGrams(input: string): number | null {
  const s = input.trim().replace(/,/g, "").replace(/\s*kg$/i, "");
  return /^\d+(\.\d{1,3})?$/.test(s) ? Math.round(Number(s) * 1000) : null;
}

/** The largest MRP accepted, to catch a slipped digit: Rs. 1,00,000. */
export const MAX_MRP_PAISE = 10_000_000;

/** Returns an error message, or null if this can be printed as an MRP. */
export function checkMrp(paise: number | null): string | null {
  if (paise == null || !Number.isInteger(paise) || paise <= 0) return "Enter the MRP in rupees, like 99 or 99.50";
  if (paise > MAX_MRP_PAISE) return "That MRP is too high. Enter the price of one pouch.";
  return null;
}

/** Bulk lines are whole kilograms at the bulk rate per kg. */
export function checkBulkKg(kg: number, rule: { minKg: number; stepKg: number }): string | null {
  if (!Number.isInteger(kg) || kg <= 0) return "Enter whole kilograms";
  if (kg < rule.minKg) return `Minimum ${formatCount(rule.minKg)} kg`;
  if (kg > MAX_BULK_KG) return `That is too much. The most is ${formatCount(MAX_BULK_KG)} kg of one fruit.`;
  if (rule.stepKg > 1 && kg % rule.stepKg !== 0) return `Order in multiples of ${formatCount(rule.stepKg)} kg`;
  return null;
}

export type FillRule =
  | { mode: "FIXED"; fillGrams: number }
  | { mode: "ADJUSTABLE"; minGrams: number; maxGrams: number; stepGrams: number };

/** Returns an error message, or null if this fill weight is allowed for the pouch. */
export function checkFillGrams(grams: number, rule: FillRule): string | null {
  if (!Number.isInteger(grams) || grams <= 0) return "Choose a weight in whole grams";
  if (rule.mode === "FIXED") return grams === rule.fillGrams ? null : `This pouch is filled with ${rule.fillGrams} g`;
  if (grams < rule.minGrams || grams > rule.maxGrams) return `Choose between ${rule.minGrams} g and ${rule.maxGrams} g`;
  if (rule.stepGrams > 1 && (grams - rule.minGrams) % rule.stepGrams !== 0) return `Choose in steps of ${rule.stepGrams} g from ${rule.minGrams} g`;
  return null;
}

/** The nearest allowed weight to `grams` (used as the slider's starting point). */
export function snapFillGrams(grams: number, rule: FillRule): number {
  if (rule.mode === "FIXED") return rule.fillGrams;
  const step = Math.max(1, rule.stepGrams);
  const clamped = Math.min(rule.maxGrams, Math.max(rule.minGrams, grams));
  const snapped = rule.minGrams + Math.round((clamped - rule.minGrams) / step) * step;
  return snapped > rule.maxGrams ? snapped - step : snapped;
}

/** Checks an admin's adjustable-fill settings. Returns an error message or null. */
export function checkFillRange(minGrams: number, maxGrams: number, stepGrams: number): string | null {
  if (![minGrams, maxGrams, stepGrams].every((n) => Number.isInteger(n) && n > 0)) return "Weights and step must be whole grams above 0";
  if (minGrams >= maxGrams) return "The heaviest weight must be more than the lightest";
  if ((maxGrams - minGrams) % stepGrams !== 0) return `Steps of ${stepGrams} g from ${minGrams} g don't land on ${maxGrams} g. Change the steps or the heaviest weight.`;
  return null;
}

/** How one fruit is sold in one pouch, as typed on the product page. */
export type FillForm = { mode: "NONE" | "FIXED" | "ADJUSTABLE"; grams: string; min: string; max: string; step: string };

export type Fill = { fillGrams: number; fillMode: "FIXED" | "ADJUSTABLE"; minFillGrams: number | null; maxFillGrams: number | null; fillStepGrams: number | null };

/** A saved fill as the product page shows it; none = not sold in that pouch. */
export function fillForm(fill: Fill | null | undefined): FillForm {
  if (!fill) return { mode: "NONE", grams: "", min: "", max: "", step: "" };
  const text = (n: number | null) => n?.toString() ?? "";
  return { mode: fill.fillMode, grams: text(fill.fillGrams), min: text(fill.minFillGrams), max: text(fill.maxFillGrams), step: text(fill.fillStepGrams) };
}

/** "15", "15 g" or "1,000" as whole grams, or null. */
function wholeGrams(input: string): number | null {
  const s = input.trim().replace(/,/g, "").replace(/\s*g$/i, "");
  const n = /^\d+$/.test(s) ? Number(s) : 0;
  return n > 0 && n <= MAX_FILL_GRAMS ? n : null;
}

/**
 * What to save for a fruit in a pouch (null = not sold in it), or what is wrong.
 * When the partner chooses, only the lightest and heaviest weight are needed:
 * the steps and where the slider starts have sensible values of their own.
 */
export function readFill(f: FillForm): { fill: Fill | null } | { error: string } {
  if (f.mode === "NONE") return { fill: null };
  if (f.mode === "FIXED") {
    const grams = wholeGrams(f.grams);
    if (!grams) return { error: `Enter the weight in whole grams, up to ${formatCount(MAX_FILL_GRAMS)}` };
    return { fill: { fillGrams: grams, fillMode: "FIXED", minFillGrams: null, maxFillGrams: null, fillStepGrams: null } };
  }
  const min = wholeGrams(f.min);
  const max = wholeGrams(f.max);
  if (!min || !max) return { error: `Enter the lightest and the heaviest weight partners can choose, in whole grams up to ${formatCount(MAX_FILL_GRAMS)}` };
  const step = f.step.trim() ? wholeGrams(f.step) : (max - min) % 5 === 0 ? 5 : 1;
  if (!step) return { error: "Enter the steps in whole grams, or leave them empty" };
  const wrong = checkFillRange(min, max, step);
  if (wrong) return { error: wrong };
  const start = f.grams.trim() ? wholeGrams(f.grams) : min;
  if (!start) return { error: "Enter the starting weight in whole grams, or leave it empty" };
  const fillGrams = snapFillGrams(start, { mode: "ADJUSTABLE", minGrams: min, maxGrams: max, stepGrams: step });
  return { fill: { fillGrams, fillMode: "ADJUSTABLE", minFillGrams: min, maxFillGrams: max, fillStepGrams: step } };
}
