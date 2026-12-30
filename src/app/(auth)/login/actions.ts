"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { partnerHome } from "@/lib/onboarding";
import { DUMMY_HASH, verifyPassword } from "@/lib/password";
import { areaForPath, canAccessArea, homeForRole, type Role } from "@/lib/roles";
import { getSession } from "@/lib/session";

export type LoginState = {
  error?: string;
  fieldErrors?: { email?: string; password?: string };
  email?: string;
};

const LoginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address"),
  password: z.string().min(1, "Enter your password"),
  next: z.string().optional(),
});

const GENERIC_ERROR = "That email and password don't match an active account.";

export async function login(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const parsed = LoginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
    next: formData.get("next") ?? undefined,
  });
  if (!parsed.success) {
    const f = parsed.error.flatten().fieldErrors;
    return {
      fieldErrors: { email: f.email?.[0], password: f.password?.[0] },
      email: String(formData.get("email") ?? ""),
    };
  }
  const { email, password, next } = parsed.data;

  const user = await db.user.findUnique({
    where: { email },
    select: {
      id: true,
      role: true,
      active: true,
      passwordHash: true,
      mustChangePassword: true,
      customer: { select: { active: true, portalOpen: true, onboarding: true, setupStep: true } },
    },
  });
  // Someone who signed up but never entered the code from their email picks up there.
  const signUp = user ? null : await db.partnerSignUp.findFirst({ where: { email, confirmedAt: null } });

  // Always run one bcrypt compare so response time doesn't reveal whether the email exists.
  const ok = await verifyPassword(password, user?.passwordHash ?? signUp?.passwordHash ?? DUMMY_HASH);
  if (signUp && ok) {
    const session = await getSession();
    session.signUpId = signUp.id;
    await session.save();
    redirect("/signup/confirm");
  }
  const customerOk = user?.role !== "CUSTOMER" || user.customer?.active === true;
  if (!user || !ok || !user.active || !customerOk) {
    return { error: GENERIC_ERROR, email };
  }

  const session = await getSession();
  session.userId = user.id;
  session.role = user.role;
  await session.save();
  await db.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });

  // A partner who isn't set up yet always goes to their setup first.
  const home = user.role === "CUSTOMER" && user.customer ? partnerHome({ ...user.customer, mustChangePassword: user.mustChangePassword }) : homeForRole(user.role);
  redirect(home === homeForRole(user.role) ? (safeNext(next, user.role) ?? home) : home);
}

/** Only follow `next` to a same-site path in an area this role may enter. */
function safeNext(next: string | undefined, role: Role) {
  if (!next || !next.startsWith("/") || next.startsWith("//")) return null;
  const area = areaForPath(next);
  return area && canAccessArea(role, area) ? next : null;
}

export async function logout() {
  const session = await getSession();
  session.destroy();
  redirect("/login");
}
