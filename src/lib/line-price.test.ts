import { describe, expect, it } from "vitest";
import { nextVolumeOffer, priceLines, type OrderLine, type PriceList } from "./line-price";
import { pricePerPiece } from "./pricing";
import type { ShippingRule } from "./shipping";
import type { VolumeRate } from "./volume";

const POUCHES = {
  small: { pouchRatePaise: 500, labelRatePaise: 350, shippingRatePaise: 150, fillGrams: 15 },
  large: { pouchRatePaise: 700, labelRatePaise: 550, shippingRatePaise: 200, fillGrams: 25 },
};
type PouchId = keyof typeof POUCHES;

// Banana at Rs. 1,200 and Mango at Rs. 1,400 per kg. Both go in the small pouch (15 g) and the large one (25 g).
function priceList({ rates = [], rules = [], qtyStep = 1, bananaRate = 120_000 }: { rates?: VolumeRate[]; rules?: ShippingRule[]; qtyStep?: number; bananaRate?: number } = {}): PriceList {
  const ids = Object.keys(POUCHES) as PouchId[];
  const product = (id: string, ratePerKgPaise: number, standardRatePerKgPaise: number, volumeRates: VolumeRate[]) => ({
    id,
    standardRatePerKgPaise,
    volumeRates,
    options: ids.map((pouchId) => ({ pouchId, price: pricePerPiece({ ...POUCHES[pouchId], ratePerKgPaise }) })),
  });
  return {
    products: [product("banana", bananaRate, 120_000, rates), product("mango", 140_000, 140_000, [])],
    pouches: ids.map((id) => ({ id, qtyStep, shippingRatePaise: POUCHES[id].shippingRatePaise })),
    shipping: { zones: [], rules },
  };
}

const line = (productId: string, pouchId: PouchId, quantity: number, fillGrams = POUCHES[pouchId].fillGrams): OrderLine => ({ productId, pouchId, fillGrams, quantity });
const from = (kg: number, value: number): VolumeRate => ({ id: String(kg), minGrams: kg * 1000, kind: "RATE", value });
const units = (lines: OrderLine[], list: PriceList) => priceLines(lines, list).map((p) => p.unitPricePaise);

describe("priceLines", () => {
  const list = priceList({ rates: [from(10, 110_000)] });

  it("prices any quantity, down to one pouch", () => {
    expect(units([line("banana", "small", 1)], list)).toEqual([2800]);
  });
  it("starts the cheaper rate at the weight, whatever the number of pouches", () => {
    expect(units([line("banana", "small", 666)], list)).toEqual([2800]); // 9.99 kg
    expect(units([line("banana", "small", 667)], list)).toEqual([2650]); // 10.005 kg
    expect(units([line("banana", "large", 399)], list)).toEqual([4450]); // 9.975 kg
    expect(units([line("banana", "large", 400)], list)).toEqual([4200]); // 10 kg, in fewer pouches
  });
  it("counts the weight the partner chose", () => {
    expect(priceLines([line("banana", "small", 500, 15)], list)[0].ratePerKgPaise).toBe(120_000); // 7.5 kg
    expect(priceLines([line("banana", "small", 500, 20)], list)[0]).toMatchObject({ ratePerKgPaise: 110_000, fruitPaise: 2200 }); // 10 kg
  });
  it("adds up a fruit over the whole order and gives every line of it the cheaper rate", () => {
    const small = line("banana", "small", 400); // 6 kg
    const large = line("banana", "large", 160); // 4 kg
    expect(units([small], list)).toEqual([2800]);
    expect(units([large], list)).toEqual([4450]);
    expect(units([small, large], list)).toEqual([2650, 4200]);
  });
  it("doesn't count another fruit", () => {
    expect(units([line("banana", "small", 400), line("mango", "large", 1000)], list)).toEqual([2800, 4950]);
  });
  it("gives a partner with their own rate whichever is lower", () => {
    expect(priceLines([line("banana", "small", 700)], priceList({ rates: [from(10, 110_000)], bananaRate: 100_000 }))[0].ratePerKgPaise).toBe(100_000);
    expect(priceLines([line("banana", "small", 700)], priceList({ rates: [from(10, 110_000)], bananaRate: 115_000 }))[0].ratePerKgPaise).toBe(110_000);
  });
  it("still goes by the pouches on each line for shipping rules", () => {
    const rules = [{ id: "r", pouchId: null, zoneId: null, minQty: 700, ratePaise: 100 }];
    const both = priceLines([line("banana", "small", 700), line("banana", "small", 100)], priceList({ rates: [from(10, 110_000)], rules }));
    expect(both.map((p) => p.shippingRatePaise)).toEqual([100, 150]);
    expect(both.map((p) => p.ratePerKgPaise)).toEqual([110_000, 110_000]);
  });
  it("refuses a fruit that isn't sold in the pouch", () => {
    expect(() => priceLines([{ ...line("banana", "small", 1), pouchId: "other" }], list)).toThrow();
  });
});

describe("nextVolumeOffer", () => {
  const list = priceList({ rates: [from(10, 110_000), from(20, 100_000)] });

  it("says how many more pouches reach the next rate, and what that saves", () => {
    // Rs. 28.00 falls to Rs. 26.50 per piece: 667 × 1.50 = Rs. 1,000.50.
    expect(nextVolumeOffer([line("banana", "small", 500)], list)).toEqual({ fromGrams: 10_000, quantity: 667, extra: 167, unitPricePaise: 2650, savingPaise: 100_050 });
    expect(nextVolumeOffer([line("banana", "small", 667)], list)).toMatchObject({ fromGrams: 20_000, quantity: 1334 });
  });
  it("offers nothing at the best rate or without rates by weight", () => {
    expect(nextVolumeOffer([line("banana", "small", 1334)], list)).toBeNull();
    expect(nextVolumeOffer([line("mango", "small", 1)], list)).toBeNull();
  });
  it("counts the same fruit already on the order, and its saving", () => {
    const offer = nextVolumeOffer([line("banana", "large", 160), line("banana", "small", 100)], list)!; // 4 kg + 1.5 kg
    expect(offer).toMatchObject({ fromGrams: 10_000, quantity: 400, extra: 300, unitPricePaise: 2650 });
    expect(offer.savingPaise).toBe(160 * 250 + 400 * 150);
  });
  it("rounds up to the pouch's steps", () => {
    expect(nextVolumeOffer([line("banana", "small", 500)], priceList({ rates: [from(10, 110_000)], qtyStep: 100 }))?.quantity).toBe(700);
  });
  it("doesn't suggest more pouches than one line can have", () => {
    expect(nextVolumeOffer([line("banana", "small", 1)], priceList({ rates: [from(2000, 110_000)] }))).toBeNull(); // 1,33,334 pouches
  });
  it("offers nothing when shipping eats the saving", () => {
    const rules = [{ id: "r", pouchId: null, zoneId: null, minQty: 600, ratePaise: 400 }];
    expect(nextVolumeOffer([line("banana", "small", 500)], priceList({ rates: [from(10, 110_000)], rules }))).toBeNull();
  });
});
