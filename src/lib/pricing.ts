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

export type QuantityRule = { minQty: number; qtyStep: number };

/** Returns an error message, or null if the quantity is allowed. */
export function checkQuantity(quantity: number, rule: QuantityRule): string | null {
  if (!Number.isInteger(quantity) || quantity <= 0) return "Enter a whole number of pouches";
  if (quantity < rule.minQty) return `Minimum ${rule.minQty.toLocaleString("en-IN")} pouches`;
  if (rule.qtyStep > 1 && quantity % rule.qtyStep !== 0) return `Order in multiples of ${rule.qtyStep}`;
  return null;
}

export type OrderTotals = { subtotalPaise: number; gstEstimatePaise: number; totalPaise: number };

export function orderTotals(lines: { lineTotalPaise: number; gstBps: number }[]): OrderTotals {
  const subtotalPaise = lines.reduce((s, l) => s + l.lineTotalPaise, 0);
  const gstEstimatePaise = lines.reduce((s, l) => s + gstEstimate(l.lineTotalPaise, l.gstBps), 0);
  return { subtotalPaise, gstEstimatePaise, totalPaise: subtotalPaise + gstEstimatePaise };
}

/** Rupees as typed by an admin ("5", "3.50") to paise. Returns null if invalid. */
export function rupeesToPaise(input: string): number | null {
  const s = input.trim().replace(/,/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  const [whole, frac = ""] = s.split(".");
  return Number(whole) * 100 + Number(frac.padEnd(2, "0"));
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
  if (kg < rule.minKg) return `Minimum ${rule.minKg} kg`;
  if (rule.stepKg > 1 && kg % rule.stepKg !== 0) return `Order in multiples of ${rule.stepKg} kg`;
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
  if (minGrams >= maxGrams) return "The maximum weight must be more than the minimum";
  if ((maxGrams - minGrams) % stepGrams !== 0) return "The range from minimum to maximum must divide evenly by the step";
  return null;
}
