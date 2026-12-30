import "server-only";
import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { headers } from "next/headers";
import type { PartnerSignUp } from "@/generated/prisma/client";
import { appUrl } from "@/lib/app-url";
import { db } from "@/lib/db";
import { emailIsOn, sendEmail } from "@/lib/integrations";
import { logSetup } from "@/lib/onboarding-data";
import { getPartnerSetup } from "@/lib/partner-setup";
import { hashPassword } from "@/lib/password";

/**
 * Partners creating their own login. Their details wait in PartnerSignUp until
 * they enter the code sent to their email; only then do the User and Customer
 * exist. While email is switched off in Integrations no code can be sent, so
 * the login is made straight away and the team sees "email not confirmed".
 */

const CODE_MINUTES = 10;
const MAX_TRIES = 5;
const MAX_SENDS = 5; // codes per email per hour
const RESEND_SECONDS = 30;
const MAX_PER_CONNECTION = 10; // sign-ups per connection per hour
const HOUR = 3600_000;

const minutesFromNow = (n: number) => new Date(Date.now() + n * 60_000);

function hmac(value: string) {
  const secret = process.env.SESSION_SECRET;
  if (!secret) throw new Error("SESSION_SECRET must be set");
  return createHmac("sha256", secret).update(value).digest("hex");
}

const newCode = () => String(randomInt(0, 1_000_000)).padStart(6, "0");
const codeHash = (email: string, code: string) => hmac(`sign-up-code:${email}:${code}`);

/** The visitor's connection, hashed: enough to count sign-ups, not to know who they are. */
async function ipHash() {
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0].trim();
  return ip ? hmac(`sign-up-ip:${ip}`) : null;
}

/** Emails the code. Someone who already has a login is told so by email instead, so the page gives nothing away. */
async function emailCode(to: string, name: string, code: string) {
  const taken = (await db.user.count({ where: { email: to } })) > 0;
  const result = await sendEmail(
    taken
      ? {
          to,
          subject: "You already have a SnoBite login",
          text: `Hi ${name},\n\nSomeone, probably you, tried to create a SnoBite partner login with this email. You already have one, so log in here:\n${appUrl()}/login\n\nForgot your password? Message us on WhatsApp.\n\nTeam SnoBite`,
        }
      : {
          to,
          subject: `${code} is your SnoBite code`,
          text: `Hi ${name},\n\nYour code is ${code}. Enter it on the sign-up page within ${CODE_MINUTES} minutes.\n\nIf you didn't ask for this, you can ignore this email.\n\nTeam SnoBite`,
        },
  );
  // The code itself is never written to the log.
  await db.notificationLog.create({
    data: { event: "partner.sign_up", channel: "EMAIL", recipient: to, status: result.status, error: result.error ?? null, body: "Sign-up code (not shown here)" },
  });
  return result.status === "SENT";
}

const CANT_SEND = "We couldn't send the code just now. Please try again in a few minutes, or message us on WhatsApp.";
const TOO_MANY_CODES = "That's a lot of codes. Please wait an hour, or message us on WhatsApp.";

export type SignUpDetails = { name: string; phone: string; email: string; password: string };

export async function startSignUp(d: SignUpDetails): Promise<{ signUpId: string } | { userId: string } | { error: string; field?: "email" }> {
  if ((await getPartnerSetup()).join !== "open") return { error: "New partners join by invitation. Message us on WhatsApp and we'll set you up." };

  const ip = await ipHash();
  const hourAgo = new Date(Date.now() - HOUR);
  if (ip && (await db.partnerSignUp.count({ where: { ipHash: ip, createdAt: { gte: hourAgo } } })) >= MAX_PER_CONNECTION) {
    return { error: "Too many sign-ups from this connection. Please try again in an hour." };
  }
  await db.partnerSignUp.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - 48 * HOUR) } } });

  const passwordHash = await hashPassword(d.password);
  const base = { email: d.email, name: d.name, phone: d.phone, passwordHash, ipHash: ip };

  if (!(await emailIsOn())) {
    if (await db.user.count({ where: { email: d.email } })) return { error: "That email already has a login. Log in instead.", field: "email" };
    const created = await createPartner(base, false);
    return created ? { userId: created } : { error: "That email already has a login. Log in instead.", field: "email" };
  }

  const before = await db.partnerSignUp.findUnique({ where: { email: d.email } });
  const sameHour = before && before.sendsSince > hourAgo;
  if (sameHour && before.sends >= MAX_SENDS) return { error: TOO_MANY_CODES };
  const code = newCode();
  // A new row, not an update: a code emailed for this attempt must never
  // confirm an earlier attempt that someone else made with the same email.
  const row = await db.$transaction(async (tx) => {
    await tx.partnerSignUp.deleteMany({ where: { email: d.email } });
    return tx.partnerSignUp.create({
      data: {
        ...base,
        codeHash: codeHash(d.email, code),
        codeSentAt: new Date(),
        codeExpires: minutesFromNow(CODE_MINUTES),
        sends: sameHour ? before.sends + 1 : 1,
        sendsSince: sameHour ? before.sendsSince : new Date(),
      },
    });
  });
  if (!(await emailCode(d.email, d.name, code))) return { error: CANT_SEND };
  return { signUpId: row.id };
}

/** The sign-up waiting for its code, if there is one. */
export async function pendingSignUp(id: string | undefined): Promise<PartnerSignUp | null> {
  return id ? db.partnerSignUp.findFirst({ where: { id, confirmedAt: null } }) : null;
}

export async function resendCode(row: PartnerSignUp): Promise<{ error?: string }> {
  if (Date.now() - row.codeSentAt.getTime() < RESEND_SECONDS * 1000) return { error: "We just sent one. Give it half a minute to arrive." };
  const sameHour = row.sendsSince.getTime() > Date.now() - HOUR;
  if (sameHour && row.sends >= MAX_SENDS) return { error: TOO_MANY_CODES };
  const code = newCode();
  await db.partnerSignUp.update({
    where: { id: row.id },
    data: {
      codeHash: codeHash(row.email, code),
      codeSentAt: new Date(),
      codeExpires: minutesFromNow(CODE_MINUTES),
      tries: 0,
      sends: sameHour ? { increment: 1 } : 1,
      ...(sameHour ? {} : { sendsSince: new Date() }),
    },
  });
  return (await emailCode(row.email, row.name, code)) ? {} : { error: CANT_SEND };
}

/** Checks the code and, when it is right, makes the login. */
export async function confirmSignUp(row: PartnerSignUp, code: string): Promise<{ userId: string } | { error: string }> {
  if (!/^\d{6}$/.test(code)) return { error: "Enter the 6 digits from the email" };
  if (row.codeExpires < new Date()) return { error: "That code has run out. Send a new one." };
  // Count the try before checking it, so tries made at the same moment all count.
  const counted = await db.partnerSignUp.updateMany({ where: { id: row.id, tries: { lt: MAX_TRIES } }, data: { tries: { increment: 1 } } });
  if (!counted.count) return { error: "Too many wrong codes. Send a new one." };
  if (!timingSafeEqual(Buffer.from(codeHash(row.email, code)), Buffer.from(row.codeHash))) return { error: "That code isn't right. Check the email and try again." };
  const userId = await createPartner(row, true);
  return userId ? { userId } : { error: "That email already has a login. Log in instead." };
}

/** Null when the email got a login in the meantime. */
async function createPartner(
  d: { email: string; name: string; phone: string; passwordHash: string; ipHash: string | null },
  emailConfirmed: boolean,
): Promise<string | null> {
  const term = await db.paymentTerm.findFirst({ where: { isDefault: true, active: true } });
  try {
    return await db.$transaction(async (tx) => {
      const customer = await tx.customer.create({
        data: {
          companyName: "",
          contactName: d.name,
          email: d.email,
          phone: d.phone,
          paymentTermId: term?.id,
          origin: "SIGNED_UP",
          onboarding: "FILLING",
          portalOpen: false,
        },
      });
      const user = await tx.user.create({
        data: { email: d.email, name: d.name, phone: d.phone, passwordHash: d.passwordHash, role: "CUSTOMER", customerId: customer.id, emailConfirmed, lastLoginAt: new Date() },
      });
      await logSetup(tx, customer.id, `${d.name} signed up`);
      // Kept for two days without the password, to count sign-ups per connection.
      const done = { confirmedAt: new Date(), passwordHash: "", codeHash: "" };
      await tx.partnerSignUp.upsert({
        where: { email: d.email },
        update: done,
        create: { email: d.email, name: d.name, phone: d.phone, ipHash: d.ipHash, codeSentAt: new Date(), codeExpires: new Date(), ...done },
      });
      return user.id;
    });
  } catch (e) {
    if ((e as { code?: string }).code === "P2002") return null;
    throw e;
  }
}
