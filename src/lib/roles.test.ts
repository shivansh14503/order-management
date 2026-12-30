import { describe, expect, it } from "vitest";
import { areaForPath, canAccessArea, homeForRole } from "./roles";

describe("roles", () => {
  it("sends each role to its home", () => {
    expect(homeForRole("ADMIN")).toBe("/admin");
    expect(homeForRole("STAFF")).toBe("/admin");
    expect(homeForRole("CUSTOMER")).toBe("/portal");
  });

  it("maps paths to areas without prefix tricks", () => {
    expect(areaForPath("/admin")).toBe("admin");
    expect(areaForPath("/admin/masters")).toBe("admin");
    expect(areaForPath("/administrator")).toBeNull();
    expect(areaForPath("/portal/orders/new")).toBe("portal");
    expect(areaForPath("/portals")).toBeNull();
    expect(areaForPath("/onboarding/company")).toBe("portal");
    expect(areaForPath("/signup")).toBeNull();
    expect(areaForPath("/login")).toBeNull();
  });

  it("keeps partners out of admin and the team out of the partner portal", () => {
    expect(canAccessArea("CUSTOMER", "admin")).toBe(false);
    expect(canAccessArea("CUSTOMER", "portal")).toBe(true);
    expect(canAccessArea("ADMIN", "admin")).toBe(true);
    expect(canAccessArea("STAFF", "admin")).toBe(true);
    expect(canAccessArea("ADMIN", "portal")).toBe(false);
  });
});
