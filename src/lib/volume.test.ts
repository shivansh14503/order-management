import { describe, expect, it } from "vitest";
import { gramsByProduct, ratePerKgAt, volumeRatePerKg, volumeTiers, type VolumeRate } from "./volume";

const v = (kg: number, kind: VolumeRate["kind"], value: number): VolumeRate => ({ id: `${kg}${kind}`, minGrams: kg * 1000, kind, value });
// Banana at Rs. 1,200 / kg.
const banana = (volumeRates: VolumeRate[], ratePerKgPaise = 120_000) => ({ ratePerKgPaise, standardRatePerKgPaise: 120_000, volumeRates });

describe("volumeRatePerKg", () => {
  it("handles a new rate, an amount off and a percentage off", () => {
    expect(volumeRatePerKg({ kind: "RATE", value: 110_000 }, 120_000)).toBe(110_000);
    expect(volumeRatePerKg({ kind: "AMOUNT_OFF", value: 5_000 }, 120_000)).toBe(115_000);
    expect(volumeRatePerKg({ kind: "PERCENT_OFF", value: 1_000 }, 120_000)).toBe(108_000);
    expect(volumeRatePerKg({ kind: "AMOUNT_OFF", value: 200_000 }, 120_000)).toBe(0);
  });
});

describe("ratePerKgAt", () => {
  const rates = [v(25, "PERCENT_OFF", 1_000), v(10, "RATE", 115_000)];
  it("starts exactly at the weight set", () => {
    expect(ratePerKgAt(banana(rates), 9_999)).toBe(120_000);
    expect(ratePerKgAt(banana(rates), 10_000)).toBe(115_000);
    expect(ratePerKgAt(banana(rates), 25_000)).toBe(108_000);
  });
  it("never raises the price", () => {
    expect(ratePerKgAt(banana([v(1, "RATE", 150_000)]), 5_000)).toBe(120_000);
  });
  it("gives a partner with a special rate the lower of the two, not both", () => {
    const tenOff = [v(10, "PERCENT_OFF", 1_000)]; // 10% off the standard rate = 1,080
    expect(ratePerKgAt(banana(tenOff, 100_000), 10_000)).toBe(100_000);
    expect(ratePerKgAt(banana(tenOff, 110_000), 10_000)).toBe(108_000);
  });
});

describe("gramsByProduct", () => {
  it("adds up each fruit over all its pouch sizes and weights", () => {
    const grams = gramsByProduct([
      { productId: "banana", fillGrams: 15, quantity: 400 },
      { productId: "mango", fillGrams: 50, quantity: 10 },
      { productId: "banana", fillGrams: 25, quantity: 160 },
    ]);
    expect(Object.fromEntries(grams)).toEqual({ banana: 10_000, mango: 500 });
  });
});

describe("volumeTiers", () => {
  it("lists each cheaper rate with the weight it starts from, lightest first", () => {
    expect(volumeTiers(banana([v(25, "RATE", 105_000), v(7.5, "RATE", 115_000)]))).toEqual([
      { fromGrams: 0, ratePerKgPaise: 120_000 },
      { fromGrams: 7_500, ratePerKgPaise: 115_000 },
      { fromGrams: 25_000, ratePerKgPaise: 105_000 },
    ]);
  });
  it("skips a rate that isn't cheaper than one from a lighter order", () => {
    expect(volumeTiers(banana([v(10, "RATE", 115_000), v(20, "RATE", 118_000)]))).toHaveLength(2);
  });
  it("is one rate when no weight rate helps this partner", () => {
    expect(volumeTiers(banana([v(10, "RATE", 110_000)], 90_000))).toEqual([{ fromGrams: 0, ratePerKgPaise: 90_000 }]);
  });
});
