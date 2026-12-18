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

/** Bulk lines are whole kilograms at the bulk rate per kg. */
export function checkBulkKg(kg: number, rule: { minKg: number; stepKg: number }): string | null {
  if (!Number.isInteger(kg) || kg <= 0) return "Enter whole kilograms";
  if (kg < rule.minKg) return `Minimum ${rule.minKg} kg`;
  if (rule.stepKg > 1 && kg % rule.stepKg !== 0) return `Order in multiples of ${rule.stepKg} kg`;
  return null;
}
