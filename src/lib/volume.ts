/**
 * Weight rates: a cheaper rate per kg from a weight of one fruit on an order.
 * The weight is added up over every pouch size, so it doesn't matter how the
 * fruit is packed. The admin sets them per product. The lowest rate the weight
 * qualifies for is used, so a weight rate can never make an order dearer. A
 * partner with a special rate gets whichever is lower; the two don't add up.
 */

export type VolumeKind = "RATE" | "AMOUNT_OFF" | "PERCENT_OFF";

export type VolumeRate = {
  id: string;
  /** Applies from this many grams of the fruit on one order. */
  minGrams: number;
  kind: VolumeKind;
  /** RATE: paise per kg. AMOUNT_OFF: paise off per kg. PERCENT_OFF: basis points. */
  value: number;
};

/** The rate per kg one weight rate gives, worked out from the standard rate. */
export function volumeRatePerKg(v: Pick<VolumeRate, "kind" | "value">, standardPaise: number): number {
  if (v.kind === "RATE") return v.value;
  if (v.kind === "AMOUNT_OFF") return Math.max(0, standardPaise - v.value);
  return Math.max(0, Math.round((standardPaise * (10_000 - v.value)) / 10_000));
}

export type VolumeInput = {
  /** The rate this customer pays without a weight rate. */
  ratePerKgPaise: number;
  /** The rate amounts and percentages come off; null when the product only has a special rate. */
  standardRatePerKgPaise: number | null;
  volumeRates: VolumeRate[];
};

/** The rate per kg when an order has this many grams of the fruit in all. */
export function ratePerKgAt(p: VolumeInput, grams: number): number {
  let best = p.ratePerKgPaise;
  for (const v of p.volumeRates) {
    if (grams < v.minGrams) continue;
    best = Math.min(best, volumeRatePerKg(v, p.standardRatePerKgPaise ?? p.ratePerKgPaise));
  }
  return best;
}

/** Grams of each fruit on an order, over all its pouch sizes. */
export function gramsByProduct(lines: { productId: string; fillGrams: number; quantity: number }[]): Map<string, number> {
  const grams = new Map<string, number>();
  for (const l of lines) grams.set(l.productId, (grams.get(l.productId) ?? 0) + l.fillGrams * l.quantity);
  return grams;
}

export type VolumeTier = { fromGrams: number; ratePerKgPaise: number };

/** The rates a partner can reach, lightest order first. One entry means there is no weight rate. */
export function volumeTiers(p: VolumeInput): VolumeTier[] {
  const starts = [...new Set([0, ...p.volumeRates.map((v) => v.minGrams)])].sort((a, b) => a - b);
  const tiers: VolumeTier[] = [];
  for (const fromGrams of starts) {
    const ratePerKgPaise = ratePerKgAt(p, fromGrams);
    if (!tiers.length || ratePerKgPaise < tiers[tiers.length - 1].ratePerKgPaise) tiers.push({ fromGrams, ratePerKgPaise });
  }
  return tiers;
}
