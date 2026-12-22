import { describe, expect, it } from "vitest";
import { linePrice } from "./line-price";
import { pricePerPiece } from "./pricing";
import { nextVolumeOffer, orderableQty, ratePerKgAt, volumeRatePerKg, volumeTiers, type VolumeRate } from "./volume";

const v = (minQty: number, kind: VolumeRate["kind"], value: number, pouchId: string | null = null): VolumeRate => ({ id: `${minQty}${kind}`, minQty, kind, value, pouchId });
// Banana at Rs. 1,200 / kg.
const banana = (volumeRates: VolumeRate[], ratePerKgPaise = 120_000) => ({ pouchId: "small", ratePerKgPaise, standardRatePerKgPaise: 120_000, volumeRates });

describe("volumeRatePerKg", () => {
  it("handles a new rate, an amount off and a percentage off", () => {
    expect(volumeRatePerKg({ kind: "RATE", value: 110_000 }, 120_000)).toBe(110_000);
    expect(volumeRatePerKg({ kind: "AMOUNT_OFF", value: 5_000 }, 120_000)).toBe(115_000);
    expect(volumeRatePerKg({ kind: "PERCENT_OFF", value: 1_000 }, 120_000)).toBe(108_000);
    expect(volumeRatePerKg({ kind: "AMOUNT_OFF", value: 200_000 }, 120_000)).toBe(0);
  });
});

describe("ratePerKgAt", () => {
  const rates = [v(1000, "PERCENT_OFF", 1_000), v(700, "RATE", 115_000)];
  it("starts exactly at the quantity set", () => {
    expect(ratePerKgAt(banana(rates), 699)).toBe(120_000);
    expect(ratePerKgAt(banana(rates), 700)).toBe(115_000);
    expect(ratePerKgAt(banana(rates), 1000)).toBe(108_000);
  });
  it("only counts rates for the line's pouch or any pouch", () => {
    expect(ratePerKgAt(banana([v(100, "RATE", 90_000, "large")]), 500)).toBe(120_000);
    expect(ratePerKgAt(banana([v(100, "RATE", 90_000, "small")]), 500)).toBe(90_000);
  });
  it("never raises the price", () => {
    expect(ratePerKgAt(banana([v(100, "RATE", 150_000)]), 500)).toBe(120_000);
  });
  it("gives a partner with a special rate the lower of the two, not both", () => {
    const tenOff = [v(700, "PERCENT_OFF", 1_000)]; // 10% off the standard rate = 1,080
    expect(ratePerKgAt(banana(tenOff, 100_000), 700)).toBe(100_000);
    expect(ratePerKgAt(banana(tenOff, 110_000), 700)).toBe(108_000);
  });
});

describe("volumeTiers", () => {
  const rule = { minQty: 500, qtyStep: 100 };
  it("lists each cheaper rate at a quantity that can be ordered", () => {
    expect(volumeTiers(banana([v(1000, "RATE", 105_000), v(650, "RATE", 115_000)]), rule)).toEqual([
      { fromQty: 500, ratePerKgPaise: 120_000 },
      { fromQty: 700, ratePerKgPaise: 115_000 },
      { fromQty: 1000, ratePerKgPaise: 105_000 },
    ]);
  });
  it("folds a rate below the minimum order into the first tier and skips one that isn't cheaper", () => {
    expect(volumeTiers(banana([v(400, "RATE", 115_000), v(900, "RATE", 118_000)]), rule)).toEqual([{ fromQty: 500, ratePerKgPaise: 115_000 }]);
  });
  it("rounds up to the step even when the minimum is off it", () => {
    expect(orderableQty(1, { minQty: 550, qtyStep: 100 })).toBe(600);
  });
});

describe("nextVolumeOffer", () => {
  const input = banana([v(700, "RATE", 110_000), v(1000, "RATE", 100_000)]);
  const tiers = volumeTiers(input, { minQty: 500, qtyStep: 100 });
  const unit = (q: number) => pricePerPiece({ fillGrams: 15, ratePerKgPaise: ratePerKgAt(input, q), pouchRatePaise: 500, labelRatePaise: 350, shippingRatePaise: 150 }).unitPricePaise;
  it("says how many more to order and what that saves", () => {
    // Rs. 28.00 falls to Rs. 26.50 per piece: 700 × 1.50 = Rs. 1,050.
    expect(nextVolumeOffer(500, tiers, unit)).toEqual({ quantity: 700, extra: 200, ratePerKgPaise: 110_000, unitPricePaise: 2650, savingPaise: 105_000 });
    expect(nextVolumeOffer(700, tiers, unit)?.quantity).toBe(1000);
  });
  it("offers nothing at the best rate", () => {
    expect(nextVolumeOffer(1000, tiers, unit)).toBeNull();
  });
  it("offers nothing when shipping eats the saving", () => {
    expect(nextVolumeOffer(500, tiers, () => 2800)).toBeNull();
  });
});

describe("linePrice", () => {
  it("applies the quantity rate and the shipping rule together", () => {
    const price = pricePerPiece({ fillGrams: 15, ratePerKgPaise: 120_000, pouchRatePaise: 500, labelRatePaise: 350, shippingRatePaise: 150 });
    const item = { product: { standardRatePerKgPaise: 120_000, volumeRates: [v(700, "RATE", 110_000)] }, option: { pouchId: "small", price }, pouch: { shippingRatePaise: 150 } };
    const shipping = { zones: [], rules: [{ id: "r", pouchId: null, zoneId: null, minQty: 700, ratePaise: 100 }] };
    expect(linePrice({ fillGrams: 15, quantity: 500 }, item, shipping).unitPricePaise).toBe(2800);
    expect(linePrice({ fillGrams: 15, quantity: 700 }, item, shipping)).toMatchObject({ ratePerKgPaise: 110_000, shippingRatePaise: 100, unitPricePaise: 2600 });
    expect(linePrice({ fillGrams: 20, quantity: 700 }, item, shipping).fruitPaise).toBe(2200);
  });
});
