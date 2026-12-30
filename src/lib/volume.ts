/**
 * Quantity rates: a cheaper rate per kg from a number of pouches on one order
 * line. The admin sets them per product. The lowest rate a line qualifies for
 * is used, so a quantity rate can never make an order dearer. A partner with a
 * special rate gets whichever is lower; the two don't add up.
 */

export type VolumeKind = "RATE" | "AMOUNT_OFF" | "PERCENT_OFF";

export type VolumeRate = {
  id: string;
  /** null = any pouch */
  pouchId: string | null;
  /** Applies from this many pouches of one fruit and pouch size. */
  minQty: number;
  kind: VolumeKind;
  /** RATE: paise per kg. AMOUNT_OFF: paise off per kg. PERCENT_OFF: basis points. */
  value: number;
};

/** The rate per kg one quantity rate gives, worked out from the standard rate. */
export function volumeRatePerKg(v: Pick<VolumeRate, "kind" | "value">, standardPaise: number): number {
  if (v.kind === "RATE") return v.value;
  if (v.kind === "AMOUNT_OFF") return Math.max(0, standardPaise - v.value);
  return Math.max(0, Math.round((standardPaise * (10_000 - v.value)) / 10_000));
}

export type VolumeInput = {
  pouchId: string;
  /** The rate this customer pays without a quantity rate. */
  ratePerKgPaise: number;
  /** The rate amounts and percentages come off; null when the product only has a special rate. */
  standardRatePerKgPaise: number | null;
  volumeRates: VolumeRate[];
};

export function ratePerKgAt(p: VolumeInput, quantity: number): number {
  let best = p.ratePerKgPaise;
  for (const v of p.volumeRates) {
    if (v.pouchId && v.pouchId !== p.pouchId) continue;
    if (quantity < v.minQty) continue;
    best = Math.min(best, volumeRatePerKg(v, p.standardRatePerKgPaise ?? p.ratePerKgPaise));
  }
  return best;
}

type QuantityRule = { minQty: number; qtyStep: number };

/** The smallest quantity that can be ordered and is at least `wanted`. */
export function orderableQty(wanted: number, rule: QuantityRule): number {
  const step = Math.max(1, rule.qtyStep);
  return Math.ceil(Math.max(wanted, rule.minQty) / step) * step;
}

export type VolumeTier = { fromQty: number; ratePerKgPaise: number };

/** The rates a partner can reach in one pouch, from the minimum order up. One entry means there is no quantity rate. */
export function volumeTiers(p: VolumeInput, rule: QuantityRule): VolumeTier[] {
  const starts = [rule.minQty, ...p.volumeRates.filter((v) => !v.pouchId || v.pouchId === p.pouchId).map((v) => v.minQty)];
  const quantities = [...new Set(starts.map((q) => orderableQty(q, rule)))].sort((a, b) => a - b);
  const tiers: VolumeTier[] = [];
  for (const fromQty of quantities) {
    const ratePerKgPaise = ratePerKgAt(p, fromQty);
    if (!tiers.length || ratePerKgPaise < tiers[tiers.length - 1].ratePerKgPaise) tiers.push({ fromQty, ratePerKgPaise });
  }
  return tiers;
}

export type VolumeOffer = {
  quantity: number;
  extra: number;
  ratePerKgPaise: number;
  unitPricePaise: number;
  /** What the larger quantity costs less than at today's price per piece. */
  savingPaise: number;
};

/** The next larger quantity that brings the price per piece down, or null. */
export function nextVolumeOffer(quantity: number, tiers: VolumeTier[], unitPriceAt: (quantity: number) => number): VolumeOffer | null {
  const now = unitPriceAt(quantity);
  for (const t of tiers) {
    if (t.fromQty <= quantity) continue;
    const unitPricePaise = unitPriceAt(t.fromQty);
    if (unitPricePaise >= now) continue;
    return {
      quantity: t.fromQty,
      extra: t.fromQty - quantity,
      ratePerKgPaise: t.ratePerKgPaise,
      unitPricePaise,
      savingPaise: (now - unitPricePaise) * t.fromQty,
    };
  }
  return null;
}
