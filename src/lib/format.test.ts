import { describe, expect, it } from "vitest";
import { formatCount, formatGrams, formatPaise, formatRupees } from "./format";

describe("formatPaise", () => {
  it("uses Indian digit grouping", () => {
    expect(formatPaise(14_000_000)).toBe("₹1,40,000.00");
    expect(formatPaise(4450)).toBe("₹44.50");
    expect(formatPaise(0)).toBe("₹0.00");
  });

  it("supports the store's Rs. style and negatives", () => {
    expect(formatPaise(16_500, { symbol: "Rs. " })).toBe("Rs. 165.00");
    expect(formatPaise(-250)).toBe("-₹2.50");
  });

  it("rejects fractional paise", () => {
    expect(() => formatPaise(10.5)).toThrow();
  });
});

describe("formatCount", () => {
  it("groups the Indian way", () => {
    expect(formatCount(1_234_567)).toBe("12,34,567");
  });
});

describe("formatGrams", () => {
  it("shows grams below a kilo and kilos above it", () => {
    expect(formatGrams(750)).toBe("750 g");
    expect(formatGrams(1_000)).toBe("1 kg");
    expect(formatGrams(10_005)).toBe("10.005 kg");
    expect(formatGrams(150_000_000)).toBe("1,50,000 kg");
  });
});

describe("formatRupees", () => {
  it("rounds to whole rupees with Indian grouping", () => {
    expect(formatRupees(74641875)).toBe("₹7,46,419");
    expect(formatRupees(0)).toBe("₹0");
    expect(formatRupees(-15050)).toBe("-₹151");
  });
});
