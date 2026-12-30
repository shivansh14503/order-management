import { describe, expect, it } from "vitest";
import { defaultZone } from "./sizes";
import { MIN_ZONE, moveZone, resizeZone, setZonePart, zoneShape, type Corner, type Zone } from "./zone";

const pouch = { widthIn: 4, heightIn: 6 };
const label = { widthIn: 2, heightIn: 4 };
const shape = zoneShape(pouch, label);
const start: Zone = { x: 0.25, y: 0.2, w: 0.5, h: 0.5 * shape };
const near = (a: Zone, b: Zone) => (["x", "y", "w", "h"] as const).forEach((k) => expect(a[k]).toBeCloseTo(b[k], 6));

describe("moveZone", () => {
  it("stops at the edges and keeps the size", () => {
    near(moveZone(start, 5, 5), { ...start, x: 0.5, y: 1 - start.h });
    near(moveZone(start, -5, -5), { ...start, x: 0, y: 0 });
  });
});

describe("resizeZone", () => {
  it("shrinks and grows back to the same size over separate drags", () => {
    const small = resizeZone(start, "se", -0.2, -0.2 * shape, shape);
    expect(small.w).toBeCloseTo(0.3);
    near(resizeZone(small, "se", 0.2, 0.2 * shape, shape), start);
  });

  it("keeps the label's shape, the opposite corner and the pouch limits from every corner", () => {
    for (const corner of ["nw", "ne", "sw", "se"] as Corner[]) {
      for (const [dx, dy] of [[0.1, 0.02], [-0.1, 0.3], [3, 3], [-3, -3], [3, -3]]) {
        const z = resizeZone(start, corner, dx, dy, shape);
        expect(z.h / z.w).toBeCloseTo(shape, 6);
        expect(z.w).toBeGreaterThanOrEqual(MIN_ZONE - 1e-9);
        expect(Math.min(z.x, z.y)).toBeGreaterThanOrEqual(-1e-9);
        expect(Math.max(z.x + z.w, z.y + z.h)).toBeLessThanOrEqual(1 + 1e-9);
        if (corner.includes("w")) expect(z.x + z.w).toBeCloseTo(start.x + start.w);
        else expect(z.x).toBeCloseTo(start.x);
        if (corner.includes("n")) expect(z.y + z.h).toBeCloseTo(start.y + start.h);
        else expect(z.y).toBeCloseTo(start.y);
      }
    }
  });

  it("brings a squashed area back to the label's shape", () => {
    const z = resizeZone({ x: 0.25, y: 0.2, w: 0.45, h: 0.05 }, "se", 0.01, 0, shape);
    expect(z.w).toBeCloseTo(0.46);
    expect(z.h).toBeCloseTo(0.46 * shape);
  });

  it("changes width and height freely without a shape", () => {
    near(resizeZone(start, "se", 0.1, -0.2, null), { ...start, w: 0.6, h: start.h - 0.2 });
  });
});

describe("setZonePart", () => {
  it("moves the area when a typed size doesn't fit where it is", () => {
    const z = setZonePart({ x: 0.5, y: 0.5, w: 0.2, h: 0.2 }, "w", 0.9, null);
    near(z, { x: 0.1, y: 0.5, w: 0.9, h: 0.2 });
  });
  it("changes both sides together when the shape is kept", () => {
    const z = setZonePart(start, "h", 0.4, shape);
    expect(z.w).toBeCloseTo(0.4 / shape);
    expect(setZonePart(start, "w", 1, shape).h).toBeLessThanOrEqual(1);
  });
});

it("keeps the label's shape when the label is too big for the pouch", () => {
  const big = { widthIn: 5, heightIn: 7 };
  const z = defaultZone(pouch, big);
  expect(z.h / z.w).toBeCloseTo(zoneShape(pouch, big), 2);
  expect(z.w).toBeLessThanOrEqual(0.96);
  expect(z.h).toBeLessThanOrEqual(0.8);
});
