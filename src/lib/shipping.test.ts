import { describe, expect, it } from "vitest";
import { shippingRateFor, stateKey, type ShippingSetup } from "./shipping";
import { defaultSizeName, defaultZone, displayName, fromInches, sizeText, toInches } from "./sizes";

const zones = [
  { id: "ne", name: "North East", states: ["Assam", "Meghalaya"] },
  { id: "south", name: "South", states: ["Tamil Nadu", "Kerala"] },
];
const line = { pouchId: "p1", quantity: 500, state: "Delhi", standardRatePaise: 150 };

describe("shippingRateFor", () => {
  it("uses the standard rate when there are no rules", () => {
    expect(shippingRateFor(line, { rules: [], zones })).toEqual({ ratePaise: 150, rule: null });
  });

  it("uses the first rule that fits, top to bottom", () => {
    const setup: ShippingSetup = {
      zones,
      rules: [
        { id: "a", pouchId: "p1", zoneId: "ne", minQty: 1, ratePaise: 100 },
        { id: "b", pouchId: null, zoneId: null, minQty: 5000, ratePaise: 0 },
        { id: "c", pouchId: null, zoneId: "south", minQty: 1, ratePaise: 300 },
      ],
    };
    expect(shippingRateFor({ ...line, state: "assam" }, setup).ratePaise).toBe(100);
    expect(shippingRateFor({ ...line, state: "Assam", pouchId: "p2" }, setup).ratePaise).toBe(150);
    expect(shippingRateFor({ ...line, quantity: 5000 }, setup).ratePaise).toBe(0);
    expect(shippingRateFor({ ...line, state: " TAMIL  NADU " }, setup).ratePaise).toBe(300);
    expect(shippingRateFor({ ...line, state: "Tamil Nadu", quantity: 6000 }, setup).rule?.id).toBe("b");
  });

  it("skips destination rules when the state is unknown", () => {
    const setup: ShippingSetup = { zones, rules: [{ id: "a", pouchId: null, zoneId: "ne", minQty: 1, ratePaise: 100 }] };
    expect(shippingRateFor({ ...line, state: "" }, setup).ratePaise).toBe(150);
    expect(shippingRateFor({ ...line, state: "Atlantis" }, setup).ratePaise).toBe(150);
  });

  it("treats & and 'and' alike in state names", () => {
    expect(stateKey("Jammu & Kashmir")).toBe(stateKey("Jammu and Kashmir"));
  });
});

describe("sizes", () => {
  it("converts between inches and centimetres", () => {
    expect(fromInches(toInches(10, "CM"), "CM")).toBe(10);
    expect(fromInches(4, "IN")).toBe(4);
    expect(sizeText(toInches(10, "CM"), toInches(15, "CM"), "CM")).toBe("10 × 15 cm");
  });

  it("names sizes", () => {
    expect(defaultSizeName(4, 6, "IN")).toBe("4x6");
    expect(defaultSizeName(10, 15, "CM")).toBe("10x15 cm");
    expect(displayName("4x6")).toBe("4×6");
    expect(displayName("Flex pack")).toBe("Flex pack");
  });

  it("fits the label area inside the pouch", () => {
    for (const [pw, ph, lw, lh] of [[4, 6, 2, 4], [6, 8, 4, 6], [12, 18, 8, 12], [3, 3, 5, 5], [5, 7, 5, 6.9]]) {
      const z = defaultZone({ widthIn: pw, heightIn: ph }, { widthIn: lw, heightIn: lh });
      expect(z.x).toBeGreaterThanOrEqual(0);
      expect(z.y).toBeGreaterThanOrEqual(0);
      expect(z.x + z.w).toBeLessThanOrEqual(1);
      expect(z.y + z.h).toBeLessThanOrEqual(1);
    }
  });
});
