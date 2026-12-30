import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getSession } from "@/lib/session";
import { partnerHome, type OnboardingStatus } from "@/lib/onboarding";
import { canAccessArea, homeForRole, type Role } from "@/lib/roles";

export type CurrentUser = {
  id: string;
  name: string;
  email: string;
  role: Role;
  /** Still on the temporary password the team sent. */
  mustChangePassword: boolean;
  customer: PartnerCompany | null;
};

export type PartnerCompany = {
  id: string;
  companyName: string;
  type: "WHITE_LABEL" | "BULK";
  /** False until the team approves them: only the setup pages work. */
  portalOpen: boolean;
  onboarding: OnboardingStatus;
  setupStep: number;
};

export type PartnerUser = CurrentUser & { customer: PartnerCompany };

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
      mustChangePassword: true,
      customer: { select: { id: true, companyName: true, active: true, type: true, portalOpen: true, onboarding: true, setupStep: true } },
    },
  });
  if (!user || !user.active) return null;
  if (user.role === "CUSTOMER" && (!user.customer || !user.customer.active)) return null;

  const c = user.customer;
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    mustChangePassword: user.mustChangePassword,
    customer: c
      ? { id: c.id, companyName: c.companyName, type: c.type, portalOpen: c.portalOpen, onboarding: c.onboarding, setupStep: c.setupStep }
      : null,
  };
});

/** The page a signed-in user belongs on. */
export function homeFor(user: CurrentUser): string {
  if (user.role !== "CUSTOMER" || !user.customer) return homeForRole(user.role);
  return partnerHome({ ...user.customer, mustChangePassword: user.mustChangePassword });
}

/** A partner who may order: own password set, and their portal is open. */
const partnerReady = (user: CurrentUser) => !user.mustChangePassword && user.customer?.portalOpen === true;

/** Require a signed-in user allowed in `area`; otherwise redirect. */
export async function requireArea(area: "admin" | "portal"): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!canAccessArea(user.role, area)) redirect(homeForRole(user.role));
  return user;
}

/** For the portal's layout and every page in it: a partner whose portal is open. Others go to their setup. */
export async function requirePartner(): Promise<PartnerUser> {
  const user = await requireArea("portal");
  if (!partnerReady(user)) redirect(homeFor(user));
  return user as PartnerUser;
}

/**
 * For the setup pages and their actions: any signed-in partner. One still on
 * the team's temporary password has to choose their own first.
 */
export async function requireSetupPartner(opts: { choosingPassword?: boolean } = {}): Promise<PartnerUser> {
  const user = await requireArea("portal");
  if (user.mustChangePassword && !opts.choosingPassword) redirect(homeFor(user));
  return user as PartnerUser;
}

/**
 * Require one of `roles`, for server actions and route handlers. A partner who
 * isn't set up yet is sent back to their setup, so they can't order by calling
 * an action directly.
 */
export async function requireRole(...roles: Role[]): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!roles.includes(user.role)) throw new Error("Forbidden");
  if (user.role === "CUSTOMER" && !partnerReady(user)) redirect(homeFor(user));
  return user;
}

/** For pages: require one of `roles`, sending anyone else to their own home. */
export async function requirePageRole(...roles: Role[]): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!roles.includes(user.role)) redirect(homeFor(user));
  return user;
}
