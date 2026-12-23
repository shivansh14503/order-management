// Shared by server code and the proxy, so it must not import server-only modules.
export const ROLES = ["ADMIN", "STAFF", "CUSTOMER"] as const;
export type Role = (typeof ROLES)[number];

export const TEAM_ROLES: readonly Role[] = ["ADMIN", "STAFF"];

/** Where a user lands after logging in. */
export function homeForRole(role: Role): string {
  return role === "CUSTOMER" ? "/portal" : "/admin";
}

/** The area a path belongs to, or null if it is public. */
export function areaForPath(pathname: string): "admin" | "portal" | null {
  if (pathname === "/admin" || pathname.startsWith("/admin/")) return "admin";
  if (pathname === "/portal" || pathname.startsWith("/portal/")) return "portal";
  // The pages where a new partner sets up their account.
  if (pathname === "/onboarding" || pathname.startsWith("/onboarding/")) return "portal";
  return null;
}

export function canAccessArea(role: Role, area: "admin" | "portal"): boolean {
  return area === "admin" ? TEAM_ROLES.includes(role) : role === "CUSTOMER";
}
