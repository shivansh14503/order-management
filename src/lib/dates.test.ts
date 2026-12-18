import { describe, expect, it } from "vitest";
import { formatDay, greetingFor } from "./dates";

describe("dates (India time)", () => {
  it("greets by the hour in IST, not UTC", () => {
    // 04:00 UTC is 09:30 IST
    expect(greetingFor(new Date("2026-12-18T04:00:00Z"))).toBe("Good morning");
    // 08:00 UTC is 13:30 IST
    expect(greetingFor(new Date("2026-12-18T08:00:00Z"))).toBe("Good afternoon");
    // 20:00 UTC is 01:30 IST next day
    expect(greetingFor(new Date("2026-12-18T20:00:00Z"))).toBe("Good morning");
    expect(greetingFor(new Date("2026-12-18T13:00:00Z"))).toBe("Good evening");
  });

  it("formats the day in IST", () => {
    expect(formatDay(new Date("2026-12-18T20:00:00Z"))).toBe("Sat, 19 Dec 2026");
  });
});
