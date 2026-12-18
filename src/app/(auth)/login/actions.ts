"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { DUMMY_HASH, verifyPassword } from "@/lib/password";
import { areaForPath, canAccessArea, homeForRole } from "@/lib/roles";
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
      customer: { select: { active: true } },
    },
  });

  // Always run one bcrypt compare so response time doesn't reveal whether the email exists.
  const ok = await verifyPassword(password, user?.passwordHash ?? DUMMY_HASH);
  const customerOk = user?.role !== "CUSTOMER" || user.customer?.active === true;
  if (!user || !ok || !user.active || !customerOk) {
    return { error: GENERIC_ERROR, email };
  }

  const session = await getSession();
  session.userId = user.id;
  session.role = user.role;
  await session.save();
  await db.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });

  redirect(safeNext(next, user.role) ?? homeForRole(user.role));
}

/** Only follow `next` to a same-site path in an area this role may enter. */
function safeNext(next: string | undefined, role: Parameters<typeof homeForRole>[0]) {
  if (!next || !next.startsWith("/") || next.startsWith("//")) return null;
  const area = areaForPath(next);
  return area && canAccessArea(role, area) ? next : null;
}

export async function logout() {
  const session = await getSession();
  session.destroy();
  redirect("/login");
}
