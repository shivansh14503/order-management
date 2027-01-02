"use server";

import { randomInt } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { appUrl } from "@/lib/app-url";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { back, optStr, paise, str } from "@/lib/forms";
import { waNumber } from "@/lib/integrations";
import { notifyPartner } from "@/lib/notify";
import { isPhone } from "@/lib/onboarding";
import { getSetup, logSetup } from "@/lib/onboarding-data";
import { hashPassword } from "@/lib/password";

/**
 * The team's side of a partner's setup: inviting them, sending their login
 * again, and checking what they sent.
 */

const LIST = "/admin/customers?list=setup";
const setupPath = (id: string) => `/admin/customers/${id}/setup`;

function refresh(id: string) {
  revalidatePath("/admin", "layout");
  revalidatePath(setupPath(id));
}

const WORDS = [
  ["mango", "banana", "kiwi", "apple", "orange", "guava", "papaya", "lychee", "melon", "berry", "peach", "plum", "cherry", "grape", "lemon", "coconut"],
  ["crisp", "crunch", "fresh", "bright", "sunny", "happy", "quick", "sweet", "golden", "green", "breezy", "snowy", "tasty", "merry", "lucky", "zesty"],
];
const pick = (list: string[]) => list[randomInt(list.length)];
/** Easy to read out on the phone. It only works until they choose their own. */
const temporaryPassword = () => `${pick(WORDS[0])}-${randomInt(100_000, 1_000_000)}-${pick(WORDS[1])}`;

export type LoginReady = { company: string; name: string; message: string; whatsapp: string | null };
export type InviteState = { error?: string; values?: Record<string, string>; ready?: LoginReady };

function loginReady(p: { company: string; name: string; email: string; phone: string | null; password: string }): LoginReady {
  const message = `Hi ${p.name.split(/\s+/)[0]}, your SnoBite partner login is ready. Go to ${appUrl()}/login and log in with ${p.email} and the temporary password ${p.password}. You'll choose your own password, then fill in your company details.`;
  const to = p.phone ? waNumber(p.phone) : null;
  return { company: p.company, name: p.name, message, whatsapp: to ? `https://wa.me/${to}?text=${encodeURIComponent(message)}` : null };
}

const Invite = z.object({
  companyName: z.string().min(1, "Enter the company name").max(160),
  contactName: z.string().min(1, "Enter the contact person's name").max(120),
  email: z.string().toLowerCase().email("Enter a valid login email"),
  phone: z.string().max(20).refine((p) => !p || isPhone(p), "Enter a mobile number with at least 10 digits"),
});

export async function invitePartner(_prev: InviteState, fd: FormData): Promise<InviteState> {
  const me = await requireRole("ADMIN");
  const values = Object.fromEntries(["companyName", "contactName", "email", "phone", "type", "paymentTermId"].map((k) => [k, str(fd, k)]));
  const parsed = Invite.safeParse(values);
  if (!parsed.success) return { values, error: parsed.error.issues[0].message };
  const { companyName, contactName, email, phone } = parsed.data;
  const password = temporaryPassword();
  const passwordHash = await hashPassword(password);
  const term = values.paymentTermId || (await db.paymentTerm.findFirst({ where: { isDefault: true, active: true } }))?.id;
  try {
    await db.$transaction(async (tx) => {
      const c = await tx.customer.create({
        data: {
          companyName,
          contactName,
          email,
          phone: phone || null,
          type: values.type === "BULK" ? "BULK" : "WHITE_LABEL",
          paymentTermId: term,
          origin: "INVITED",
          onboarding: "INVITED",
          portalOpen: false,
        },
      });
      await tx.user.create({ data: { email, name: contactName, phone: phone || null, role: "CUSTOMER", customerId: c.id, passwordHash, mustChangePassword: true } });
      await logSetup(tx, c.id, `Invited by ${me.name}`);
    });
  } catch (e) {
    if ((e as { code?: string }).code === "P2002") return { values, error: `${email} already has a login` };
    throw e;
  }
  revalidatePath("/admin/customers");
  return { ready: loginReady({ company: companyName, name: contactName, email, phone: phone || null, password }) };
}

/** A new temporary password for a partner who hasn't logged in yet. The old one stops working. */
export async function resendLogin(_prev: InviteState, fd: FormData): Promise<InviteState> {
  const me = await requireRole("ADMIN");
  const c = await db.customer.findUnique({ where: { id: str(fd, "id") }, include: { users: { orderBy: { createdAt: "asc" }, take: 1 } } });
  const user = c?.users[0];
  if (!c || !user || c.onboarding !== "INVITED") return { error: "This partner has already chosen their own password" };
  const password = temporaryPassword();
  const passwordHash = await hashPassword(password);
  await db.$transaction(async (tx) => {
    await tx.user.update({ where: { id: user.id }, data: { passwordHash, mustChangePassword: true } });
    await logSetup(tx, c.id, `Login made again by ${me.name}`);
  });
  return { ready: loginReady({ company: c.companyName, name: user.name, email: user.email, phone: c.phone ?? user.phone, password }) };
}

/** The verdicts on the check page: item → good, fix (with a note), or not looked at. */
async function readChecks(fd: FormData, id: string) {
  const setup = await getSetup(id);
  if (!setup) back(LIST, { error: "That partner no longer exists" });
  if (setup.customer.onboarding !== "SENT" && setup.customer.onboarding !== "FIX_ASKED") back(setupPath(id), { error: "They haven't sent their details yet" });
  const checks = setup.items.map((i) => ({
    item: i.key,
    title: i.title,
    result: str(fd, `check_${i.key}`) === "FIX" ? ("FIX" as const) : str(fd, `check_${i.key}`) === "GOOD" ? ("GOOD" as const) : null,
    note: str(fd, `note_${i.key}`).slice(0, 500),
  }));
  return { setup, checks };
}

export async function approvePartner(fd: FormData) {
  const me = await requireRole("ADMIN", "STAFF");
  const id = str(fd, "id");
  const { checks } = await readChecks(fd, id);
  if (checks.some((c) => c.result === "FIX")) back(setupPath(id), { error: "Something is marked as needing a fix. Ask for the fix, or mark it as good." });
  const limitRaw = str(fd, "creditLimit");
  const creditLimitPaise = limitRaw ? paise(fd, "creditLimit") : null;
  if (limitRaw && creditLimitPaise == null) back(setupPath(id), { error: "Credit limit must be an amount in rupees" });

  const done = await db.$transaction(async (tx) => {
    // Guarded by the status, so approving twice does it (and tells them) once.
    const { count } = await tx.customer.updateMany({
      where: { id, onboarding: { in: ["SENT", "FIX_ASKED"] } },
      data: {
        onboarding: "APPROVED",
        portalOpen: true,
        approvedAt: new Date(),
        type: str(fd, "type") === "BULK" ? "BULK" : "WHITE_LABEL",
        paymentTermId: optStr(fd, "paymentTermId"),
        creditLimitPaise,
      },
    });
    if (!count) return false;
    for (const c of checks) {
      const data = { result: "GOOD" as const, note: null, fixedAt: null };
      await tx.onboardingCheck.upsert({ where: { customerId_item: { customerId: id, item: c.item } }, update: data, create: { customerId: id, item: c.item, ...data } });
    }
    await logSetup(tx, id, `Approved by ${me.name}`);
    return true;
  });
  if (done) await notifyPartner("partner.approved", id);
  refresh(id);
  back(`/admin/customers/${id}`, { ok: "Approved. They can order now." });
}

export async function askForFix(fd: FormData) {
  const me = await requireRole("ADMIN", "STAFF");
  const id = str(fd, "id");
  const { checks } = await readChecks(fd, id);
  const fixes = checks.filter((c) => c.result === "FIX");
  if (!fixes.length) back(setupPath(id), { error: "Mark what needs a fix first" });
  const silent = fixes.find((c) => !c.note);
  if (silent) back(setupPath(id), { error: `Tell them what to fix: ${silent.title}` });

  const asked = await db.$transaction(async (tx) => {
    const { count } = await tx.customer.updateMany({ where: { id, onboarding: { in: ["SENT", "FIX_ASKED"] } }, data: { onboarding: "FIX_ASKED" } });
    if (!count) return false;
    for (const c of checks) {
      const data = { result: c.result, note: c.result === "FIX" ? c.note : null, fixedAt: null };
      await tx.onboardingCheck.upsert({ where: { customerId_item: { customerId: id, item: c.item } }, update: data, create: { customerId: id, item: c.item, ...data } });
    }
    await logSetup(tx, id, `Fix asked by ${me.name}: ${fixes.map((c) => c.title).join(", ")}`);
    return true;
  });
  if (asked) await notifyPartner("partner.fix_asked", id, { note: fixes.map((c) => `${c.title}: ${c.note}`).join("\n") });
  refresh(id);
  back(LIST, { ok: "Sent back. They see your notes and only redo what you marked." });
}

/** For junk sign-ups and partners SnoBite won't work with. They can't log in any more. */
export async function declinePartner(fd: FormData) {
  const me = await requireRole("ADMIN", "STAFF");
  const id = str(fd, "id");
  const { count } = await db.customer.updateMany({
    where: { id, onboarding: { in: ["INVITED", "FILLING", "SENT", "FIX_ASKED"] }, portalOpen: false },
    data: { onboarding: "DECLINED", active: false },
  });
  if (!count) back(setupPath(id), { error: "This partner can already order. Make them inactive on their Details tab instead." });
  await logSetup(db, id, `Turned down by ${me.name}`);
  refresh(id);
  back(LIST, { ok: "Turned down. They can't log in any more." });
}

export async function restorePartner(fd: FormData) {
  const me = await requireRole("ADMIN", "STAFF");
  const id = str(fd, "id");
  const c = await db.customer.findUnique({ where: { id }, include: { users: { select: { mustChangePassword: true }, take: 1 } } });
  if (c?.onboarding !== "DECLINED") back(LIST, { error: "This partner isn't turned down" });
  const onboarding = c.sentAt ? "SENT" : c.users[0]?.mustChangePassword ? "INVITED" : "FILLING";
  await db.customer.update({ where: { id }, data: { onboarding, active: true } });
  await logSetup(db, id, `Brought back by ${me.name}`);
  refresh(id);
  back(setupPath(id), { ok: "They're back and can log in again" });
}
