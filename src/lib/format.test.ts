import { describe, expect, it } from "vitest";
import { formatCount, formatPaise, formatRupees } from "./format";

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

describe("formatRupees", () => {
  it("rounds to whole rupees with Indian grouping", () => {
    expect(formatRupees(74641875)).toBe("₹7,46,419");
    expect(formatRupees(0)).toBe("₹0");
    expect(formatRupees(-15050)).toBe("-₹151");
  });
});
