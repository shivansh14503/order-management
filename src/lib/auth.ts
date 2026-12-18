import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getSession } from "@/lib/session";
import { canAccessArea, homeForRole, type Role } from "@/lib/roles";

export type CurrentUser = {
  id: string;
  name: string;
  email: string;
  role: Role;
  customer: { id: string; companyName: string; type: "WHITE_LABEL" | "BULK" } | null;
};

/**
 * Data access layer for the signed-in user. Reads the session cookie, then
 * re-checks the user in the database so a deactivated account loses access on
 * its next request. Cached per request.
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const session = await getSession();
  if (!session.userId) return null;

  const user = await db.user.findUnique({
    where: { id: session.userId },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      active: true,
      customer: { select: { id: true, companyName: true, active: true, type: true } },
    },
  });
  if (!user || !user.active) return null;
  if (user.role === "CUSTOMER" && (!user.customer || !user.customer.active)) return null;

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    customer: user.customer ? { id: user.customer.id, companyName: user.customer.companyName, type: user.customer.type } : null,
  };
});

/** Require a signed-in user allowed in `area`; otherwise redirect. */
export async function requireArea(area: "admin" | "portal"): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!canAccessArea(user.role, area)) redirect(homeForRole(user.role));
  return user;
}

/** Require one of `roles`, for server actions and route handlers. */
export async function requireRole(...roles: Role[]): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!roles.includes(user.role)) throw new Error("Forbidden");
  return user;
}

/** For pages: require one of `roles`, sending anyone else to their own home. */
export async function requirePageRole(...roles: Role[]): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!roles.includes(user.role)) redirect(homeForRole(user.role));
  return user;
}
