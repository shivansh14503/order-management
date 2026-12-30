import { describe, expect, it } from "vitest";
import { advanceDuePaise, customerCanUpload, dispatchBlocker, productionBlocker, statusFromArtwork } from "./workflow";

describe("statusFromArtwork", () => {
  it("waits for artwork on every line", () => {
    expect(statusFromArtwork("PLACED", [null])).toBe("PLACED");
    expect(statusFromArtwork("PLACED", ["PENDING", null])).toBe("PLACED");
  });
  it("goes to review once all lines have artwork", () => {
    expect(statusFromArtwork("PLACED", ["PENDING", "APPROVED"])).toBe("ARTWORK_REVIEW");
  });
  it("flags changes, even with a line still missing artwork", () => {
    expect(statusFromArtwork("ARTWORK_REVIEW", ["CHANGES_REQUESTED", "APPROVED"])).toBe("CHANGES_REQUESTED");
    expect(statusFromArtwork("ARTWORK_REVIEW", ["CHANGES_REQUESTED", null])).toBe("CHANGES_REQUESTED");
  });
  it("approves when every line is approved", () => {
    expect(statusFromArtwork("ARTWORK_REVIEW", ["APPROVED", "APPROVED"])).toBe("APPROVED");
  });
  it("goes back to review when a new version arrives after changes", () => {
    expect(statusFromArtwork("CHANGES_REQUESTED", ["PENDING", "APPROVED"])).toBe("ARTWORK_REVIEW");
  });
  it("never moves an order that is past artwork", () => {
    expect(statusFromArtwork("IN_PRODUCTION", ["PENDING"])).toBe("IN_PRODUCTION");
    expect(statusFromArtwork("CANCELLED", ["APPROVED"])).toBe("CANCELLED");
  });
});

describe("payment gates", () => {
  const split = { termType: "SPLIT" as const, advancePct: 50, totalPaise: 100_001 };
  it("rounds the advance up to the paisa", () => {
    expect(advanceDuePaise(split)).toBe(50_001);
    expect(advanceDuePaise({ termType: "ADVANCE", advancePct: 0, totalPaise: 500 })).toBe(500);
    expect(advanceDuePaise({ termType: "CREDIT", advancePct: 0, totalPaise: 500 })).toBe(0);
  });
  it("split: needs the advance for production and the balance for dispatch", () => {
    expect(productionBlocker({ ...split, paidPaise: 50_000 })).toMatch(/50%/);
    expect(productionBlocker({ ...split, paidPaise: 50_001 })).toBeNull();
    expect(dispatchBlocker({ ...split, paidPaise: 50_001 })).toMatch(/Balance/);
    expect(dispatchBlocker({ ...split, paidPaise: 100_001 })).toBeNull();
  });
  it("advance: needs full payment for production", () => {
    expect(productionBlocker({ termType: "ADVANCE", advancePct: 100, totalPaise: 1000, paidPaise: 999 })).toMatch(/full/);
  });
  it("credit: only the credit limit can block", () => {
    const credit = { termType: "CREDIT" as const, advancePct: 0, totalPaise: 1000, paidPaise: 0 };
    expect(productionBlocker(credit)).toBeNull();
    expect(productionBlocker({ ...credit, creditLimitPaise: 1500, otherOutstandingPaise: 400 })).toBeNull();
    expect(productionBlocker({ ...credit, creditLimitPaise: 1500, otherOutstandingPaise: 600 })).toMatch(/credit limit/);
  });

  it("holds production for a missing FSSAI number, next to any payment reason", () => {
    const credit = { termType: "CREDIT" as const, advancePct: 0, totalPaise: 1000, paidPaise: 0 };
    expect(productionBlocker({ ...credit, fssaiHold: true })).toMatch(/FSSAI/);
    expect(productionBlocker({ termType: "ADVANCE", advancePct: 100, totalPaise: 1000, paidPaise: 0, fssaiHold: true })).toMatch(/FSSAI.*Advance/);
    expect(productionBlocker({ ...credit, fssaiHold: false })).toBeNull();
    expect(dispatchBlocker(credit)).toBeNull();
  });
});

describe("customerCanUpload", () => {
  it("only when artwork is missing or changes were asked for", () => {
    expect(customerCanUpload("PLACED", null)).toBe(true);
    expect(customerCanUpload("CHANGES_REQUESTED", "CHANGES_REQUESTED")).toBe(true);
    expect(customerCanUpload("ARTWORK_REVIEW", "PENDING")).toBe(false);
    expect(customerCanUpload("IN_PRODUCTION", "CHANGES_REQUESTED")).toBe(false);
  });
});
