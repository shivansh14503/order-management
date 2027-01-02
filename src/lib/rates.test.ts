import { describe, expect, it } from "vitest";
import { newestRateFirst, rateAt } from "./rates";

const rate = (paise: number, from: string, saved: string) => ({ paise, effectiveFrom: new Date(`${from}T00:00:00+05:30`), createdAt: new Date(`${saved}+05:30`) });
const now = new Date("2027-01-02T17:00:00+05:30");

describe("rateAt", () => {
  const old = rate(1200, "2026-01-01", "2026-01-01T10:00:00");
  const typo = rate(950, "2027-01-02", "2027-01-02T10:00:00");
  const fixed = rate(990, "2027-01-02", "2027-01-02T10:05:00");
  const later = rate(1100, "2027-02-01", "2027-01-02T10:10:00");

  it("uses the rate that started last, and none that starts later", () => {
    expect(rateAt([old, later, typo], now)?.paise).toBe(950);
    expect(rateAt([later], now)).toBeNull();
    expect(rateAt([], now)).toBeNull();
  });
  it("uses the one saved last when two start on the same day, in any order", () => {
    expect(rateAt([old, typo, fixed, later], now)?.paise).toBe(990);
    expect(rateAt([later, fixed, typo, old], now)?.paise).toBe(990);
  });
  it("starts a rate at midnight India time", () => {
    expect(rateAt([old, typo], new Date("2027-01-01T23:59:59+05:30"))?.paise).toBe(1200);
    expect(rateAt([old, typo], new Date("2027-01-02T00:00:00+05:30"))?.paise).toBe(950);
  });
  it("leaves the list it was given alone", () => {
    const rows = [old, typo, fixed];
    rateAt(rows, now);
    expect(rows).toEqual([old, typo, fixed]);
  });
});

describe("newestRateFirst", () => {
  it("lists the newest start first, then the newest save", () => {
    const a = rate(1, "2027-01-02", "2027-01-02T10:00:00");
    const b = rate(2, "2027-01-02", "2027-01-02T10:05:00");
    const c = rate(3, "2026-12-01", "2027-01-02T11:00:00");
    expect([c, a, b].sort(newestRateFirst).map((r) => r.paise)).toEqual([2, 1, 3]);
  });
});
