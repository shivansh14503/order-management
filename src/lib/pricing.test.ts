import { describe, expect, it } from "vitest";
import {
  checkBulkKg,
  checkFillGrams,
  checkFillRange,
  checkMrp,
  checkQuantity,
  checkTotal,
  fillForm,
  gstEstimate,
  kgToGrams,
  lineTotal,
  orderableQty,
  orderTotals,
  overDue,
  pricePerPiece,
  readFill,
  rupeesToPaise,
  snapFillGrams,
  type FillForm,
} from "./pricing";

// The Banana example from the build plan: Rs. 1,200 / kg.
const banana = 120_000;
const pouch = { "4x6": 500, "6x8": 700, "12x18": 900 };
const label = { "4x6": 350, "6x8": 550, "12x18": 850 }; // 2x4, 4x6, 8x12 labels
const ship = { "4x6": 150, "6x8": 200, "12x18": 350 };

describe("pricePerPiece", () => {
  it.each([
    ["4x6", 15, 1800, 2800],
    ["6x8", 25, 3000, 4450],
    ["12x18", 50, 6000, 8100],
  ] as const)("Banana %s (%i g) costs %i paise of fruit and %i per piece", (code, fill, fruit, unit) => {
    const r = pricePerPiece({
      fillGrams: fill,
      ratePerKgPaise: banana,
      pouchRatePaise: pouch[code],
      labelRatePaise: label[code],
      shippingRatePaise: ship[code],
    });
    expect(r.fruitPaise).toBe(fruit);
    expect(r.unitPricePaise).toBe(unit);
  });

  it("matches the plan's 5,000-piece totals", () => {
    expect(lineTotal(2800, 5000)).toBe(14_000_000); // Rs. 1,40,000
    expect(lineTotal(4450, 5000)).toBe(22_250_000); // Rs. 2,22,500
    expect(lineTotal(8100, 5000)).toBe(40_500_000); // Rs. 4,05,000
  });

  it("rounds the fruit cost to the nearest paisa before multiplying", () => {
    // 15 g at Rs. 1,333.33 / kg = 1999.995 paise -> 2000
    const r = pricePerPiece({ fillGrams: 15, ratePerKgPaise: 133_333, pouchRatePaise: 0, labelRatePaise: 0, shippingRatePaise: 0 });
    expect(r.fruitPaise).toBe(2000);
  });

  it("rejects fractional or negative inputs", () => {
    expect(() => pricePerPiece({ fillGrams: 1.5, ratePerKgPaise: 1, pouchRatePaise: 0, labelRatePaise: 0, shippingRatePaise: 0 })).toThrow();
    expect(() => pricePerPiece({ fillGrams: 1, ratePerKgPaise: -1, pouchRatePaise: 0, labelRatePaise: 0, shippingRatePaise: 0 })).toThrow();
  });
});

describe("GST and totals", () => {
  it("estimates GST per line in basis points", () => {
    expect(gstEstimate(14_000_000, 500)).toBe(700_000);
    expect(gstEstimate(333, 1200)).toBe(40);
  });

  it("adds lines up", () => {
    expect(orderTotals([
      { lineTotalPaise: 14_000_000, gstBps: 500 },
      { lineTotalPaise: 8_900_000, gstBps: 1200 },
    ])).toEqual({ subtotalPaise: 22_900_000, gstEstimatePaise: 700_000 + 1_068_000, totalPaise: 24_668_000 });
  });
});

describe("checkTotal", () => {
  it("keeps an order inside what the database holds", () => {
    expect(checkTotal(200_00_000_00)).toBeNull();
    expect(checkTotal(200_00_000_01)).toMatch(/up to ₹2,00,00,000 with GST/);
  });
});

describe("overDue", () => {
  it("lets a payment up to the balance through, and rounding", () => {
    expect(overDue(500_000, 500_000)).toBeNull();
    expect(overDue(500_050, 500_000)).toBeNull();
  });
  it("says how much more it is", () => {
    expect(overDue(5_000_000, 500_000)).toBe("This is ₹45,000.00 more than the ₹5,000.00 still due.");
    expect(overDue(10_000, 0)).toBe("This order is already paid in full.");
  });
});

describe("checkQuantity", () => {
  it("has no minimum", () => {
    expect(checkQuantity(1, { qtyStep: 1 })).toBeNull();
    expect(checkQuantity(499, { qtyStep: 1 })).toBeNull();
    expect(checkQuantity(100, { qtyStep: 100 })).toBeNull();
  });
  it("explains what's wrong", () => {
    expect(checkQuantity(550, { qtyStep: 100 })).toMatch(/multiples of 100/);
    expect(checkQuantity(0, { qtyStep: 1 })).toMatch(/whole number/);
    expect(checkQuantity(12.5, { qtyStep: 1 })).toMatch(/whole number/);
    expect(checkQuantity(-10, { qtyStep: 1 })).toMatch(/whole number/);
  });
  it("catches a slipped digit", () => {
    expect(checkQuantity(100_000, { qtyStep: 1 })).toBeNull();
    expect(checkQuantity(100_001, { qtyStep: 1 })).toMatch(/The most is 1,00,000/);
  });
});

describe("orderableQty", () => {
  it("is the quantity itself when there are no steps, and at least one pouch", () => {
    expect(orderableQty(667, { qtyStep: 1 })).toBe(667);
    expect(orderableQty(0, { qtyStep: 1 })).toBe(1);
    expect(orderableQty(-5, { qtyStep: 1 })).toBe(1);
  });
  it("rounds up to the steps", () => {
    expect(orderableQty(1, { qtyStep: 100 })).toBe(100);
    expect(orderableQty(667, { qtyStep: 100 })).toBe(700);
    expect(orderableQty(700, { qtyStep: 100 })).toBe(700);
  });
});

describe("kgToGrams", () => {
  it("parses what admins type", () => {
    expect(kgToGrams("10")).toBe(10_000);
    expect(kgToGrams(" 2.5 ")).toBe(2_500);
    expect(kgToGrams("10.005")).toBe(10_005);
    expect(kgToGrams("1,000 kg")).toBe(1_000_000);
  });
  it("rejects junk and parts of a gram", () => {
    for (const s of ["", "abc", "-1", "1.2345", "10 g"]) expect(kgToGrams(s)).toBeNull();
  });
});

describe("rupeesToPaise", () => {
  it("parses what admins type", () => {
    expect(rupeesToPaise("5")).toBe(500);
    expect(rupeesToPaise("3.5")).toBe(350);
    expect(rupeesToPaise("1,200.00")).toBe(120_000);
    expect(rupeesToPaise(" 0.05 ")).toBe(5);
  });
  it("rejects junk", () => {
    expect(rupeesToPaise("")).toBeNull();
    expect(rupeesToPaise("-1")).toBeNull();
    expect(rupeesToPaise("1.234")).toBeNull();
    expect(rupeesToPaise("abc")).toBeNull();
  });
});

describe("checkMrp", () => {
  it("accepts a price above zero", () => {
    expect(checkMrp(rupeesToPaise("99.50"))).toBeNull();
  });
  it("rejects nothing, zero and a slipped digit", () => {
    expect(checkMrp(rupeesToPaise("abc"))).toMatch(/like 99/);
    expect(checkMrp(0)).toMatch(/like 99/);
    expect(checkMrp(10_000_001)).toMatch(/too high/);
  });
});

describe("checkBulkKg", () => {
  const rule = { minKg: 10, stepKg: 5 };
  it("accepts allowed weights", () => {
    expect(checkBulkKg(10, rule)).toBeNull();
    expect(checkBulkKg(50, rule)).toBeNull();
  });
  it("explains what's wrong", () => {
    expect(checkBulkKg(5, rule)).toMatch(/Minimum 10 kg/);
    expect(checkBulkKg(12, rule)).toMatch(/multiples of 5/);
    expect(checkBulkKg(2.5, rule)).toMatch(/whole/);
    expect(checkBulkKg(10_005, rule)).toMatch(/The most is 10,000 kg/);
  });
  it("prices 50 kg of Banana at a bulk rate", () => {
    expect(lineTotal(110_000, 50)).toBe(5_500_000); // Rs. 1,100/kg × 50 kg = Rs. 55,000
  });
});

describe("adjustable fill weight", () => {
  const rule = { mode: "ADJUSTABLE", minGrams: 15, maxGrams: 40, stepGrams: 5 } as const;
  // Banana ₹1200/kg in a 6x8 pouch (₹7) with a 4x6 label (₹5.50) and ₹2 shipping.
  const banana6x8 = (fillGrams: number) =>
    pricePerPiece({ fillGrams, ratePerKgPaise: 120000, pouchRatePaise: 700, labelRatePaise: 550, shippingRatePaise: 200 }).unitPricePaise;

  it("prices the chosen weight", () => {
    expect(banana6x8(25)).toBe(4450); // the fixed fill still gives ₹44.50
    expect(banana6x8(20)).toBe(3850); // 20 g × ₹1.20 = ₹24 + 7 + 5.50 + 2
    expect(banana6x8(40)).toBe(6250);
  });

  it("allows weights inside the range on the step", () => {
    expect(checkFillGrams(15, rule)).toBeNull();
    expect(checkFillGrams(30, rule)).toBeNull();
    expect(checkFillGrams(40, rule)).toBeNull();
  });

  it("rejects weights outside the range or off the step", () => {
    expect(checkFillGrams(10, rule)).toMatch(/between 15 g and 40 g/);
    expect(checkFillGrams(45, rule)).toMatch(/between/);
    expect(checkFillGrams(22, rule)).toMatch(/steps of 5 g/);
    expect(checkFillGrams(20.5, rule)).toMatch(/whole grams/);
  });

  it("only accepts the set weight for a fixed pouch", () => {
    expect(checkFillGrams(25, { mode: "FIXED", fillGrams: 25 })).toBeNull();
    expect(checkFillGrams(30, { mode: "FIXED", fillGrams: 25 })).toMatch(/filled with 25 g/);
  });

  it("snaps a starting weight into the range", () => {
    expect(snapFillGrams(25, rule)).toBe(25);
    expect(snapFillGrams(5, rule)).toBe(15);
    expect(snapFillGrams(99, rule)).toBe(40);
    expect(snapFillGrams(23, rule)).toBe(25);
    expect(snapFillGrams(99, { mode: "FIXED", fillGrams: 25 })).toBe(25);
  });

  it("checks the admin's range settings", () => {
    expect(checkFillRange(15, 40, 5)).toBeNull();
    expect(checkFillRange(40, 15, 5)).toMatch(/more than/);
    expect(checkFillRange(15, 42, 5)).toMatch(/5 g from 15 g don't land on 42 g/);
    expect(checkFillRange(0, 40, 5)).toMatch(/above 0/);
  });
});

describe("readFill", () => {
  const form = (f: Partial<FillForm>): FillForm => ({ mode: "ADJUSTABLE", grams: "", min: "", max: "", step: "", ...f });

  it("saves the range a partner chooses from without a starting weight or steps", () => {
    expect(readFill(form({ min: "10", max: "30" }))).toEqual({ fill: { fillMode: "ADJUSTABLE", fillGrams: 10, minFillGrams: 10, maxFillGrams: 30, fillStepGrams: 5 } });
  });
  it("uses steps of 1 g when steps of 5 g don't fit the range", () => {
    expect(readFill(form({ min: "12", max: "30" }))).toMatchObject({ fill: { fillGrams: 12, fillStepGrams: 1 } });
  });
  it("keeps the steps and the start that were typed, and moves the start into the range", () => {
    expect(readFill(form({ grams: "20", min: "10", max: "30", step: "10" }))).toMatchObject({ fill: { fillGrams: 20, fillStepGrams: 10 } });
    expect(readFill(form({ grams: "50", min: "10", max: "30" }))).toMatchObject({ fill: { fillGrams: 30 } });
    expect(readFill(form({ grams: "1,500 g", min: "1,000", max: "2,000 g", step: "250" }))).toMatchObject({ fill: { fillGrams: 1500 } });
  });
  it("says what is missing or wrong instead of saving something else", () => {
    expect(readFill(form({}))).toEqual({ error: expect.stringMatching(/lightest and the heaviest/) });
    expect(readFill(form({ grams: "15", min: "10" }))).toEqual({ error: expect.stringMatching(/lightest and the heaviest/) });
    expect(readFill(form({ min: "30", max: "10" }))).toEqual({ error: expect.stringMatching(/more than the lightest/) });
    expect(readFill(form({ min: "12", max: "30", step: "5" }))).toEqual({ error: expect.stringMatching(/don't land on 30 g/) });
    expect(readFill(form({ min: "10", max: "30", step: "x" }))).toEqual({ error: expect.stringMatching(/steps/) });
    expect(readFill(form({ min: "10", max: "30", grams: "1.5" }))).toEqual({ error: expect.stringMatching(/starting weight/) });
  });
  it("needs a weight for a fixed pouch, and nothing for one it isn't sold in", () => {
    expect(readFill(form({ mode: "FIXED", grams: "15", min: "10" }))).toEqual({ fill: { fillMode: "FIXED", fillGrams: 15, minFillGrams: null, maxFillGrams: null, fillStepGrams: null } });
    expect(readFill(form({ mode: "FIXED" }))).toEqual({ error: expect.stringMatching(/whole grams/) });
    expect(readFill(form({ mode: "NONE", grams: "15" }))).toEqual({ fill: null });
  });
  it("reads back what it saved", () => {
    const { fill } = readFill(form({ min: "10", max: "30" })) as { fill: NonNullable<Parameters<typeof fillForm>[0]> };
    expect(fillForm(fill)).toEqual({ mode: "ADJUSTABLE", grams: "10", min: "10", max: "30", step: "5" });
    expect(readFill(fillForm(fill))).toEqual({ fill });
    expect(readFill(fillForm(null))).toEqual({ fill: null });
  });
});
