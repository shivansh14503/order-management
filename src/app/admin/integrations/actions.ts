"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import type { FieldErrors } from "@/lib/field-checks";
import { FORMS } from "@/lib/form-checks";
import { back, str, type SaveResult } from "@/lib/forms";
import { decryptJson, encryptJson, sendEmail, sendWhatsapp } from "@/lib/integrations";

type Secrets = Record<string, string>;

/** What each card saves: its checks, the boxes that are kept encrypted, and the ones of those it can't be switched on without. */
const CHANNELS = {
  EMAIL: {
    name: "Email",
    check: FORMS.emailChannel,
    secret: ["password", "apiKey"],
    missing: (s: Record<string, string>, secrets: Secrets): FieldErrors => {
      if (s.provider === "resend") return secrets.apiKey ? {} : { apiKey: "Enter the API key from Resend" };
      return s.user && !secrets.password ? { password: "Enter the password of the SMTP user" } : {};
    },
  },
  WHATSAPP: {
    name: "WhatsApp",
    check: FORMS.whatsappChannel,
    secret: ["accessToken"],
    missing: (_s: Record<string, string>, secrets: Secrets): FieldErrors => (secrets.accessToken ? {} : { accessToken: "Enter the access token from Meta" }),
  },
  TALLY: { name: "Tally", check: FORMS.tallyChannel, secret: ["agentKey"], missing: (): FieldErrors => ({}) },
} as const;
const PROVIDER = { EMAIL: "smtp", WHATSAPP: "meta", TALLY: "xml" } as const;

/** Longer than any password or access token. */
const MAX_SECRET = 2000;

/** Save one integration card. Blank secret fields keep the saved value. */
export async function saveIntegration(fd: FormData): Promise<SaveResult> {
  await requireRole("ADMIN");
  const kind = (["EMAIL", "WHATSAPP", "TALLY"] as const).find((k) => k === str(fd, "kind"));
  if (!kind) return { error: "Reload the page and try again" };
  const channel = CHANNELS[kind];
  const form = channel.check(fd);
  if ("errors" in form) return form;

  const existing = await db.integration.findUnique({ where: { kind } });
  const typed: Record<string, string> = {};
  for (const [k, v] of Object.entries(form.data)) typed[k] = typeof v === "string" ? v : "";
  const secrets = decryptJson(existing?.secretsEnc ?? null);
  const errors: FieldErrors = {};
  for (const f of channel.secret) {
    const v = str(fd, f);
    if (v.length > MAX_SECRET) errors[f] = "That is too long. Copy it again.";
    else if (v) secrets[f] = v;
  }
  const enabled = fd.get("enabled") === "on";
  if (enabled) Object.assign(errors, channel.missing(typed, secrets));
  if (Object.keys(errors).length) return { errors };

  const { provider = PROVIDER[kind], ...settings } = typed;
  const data = { provider, enabled, settings, secretsEnc: encryptJson(secrets) };
  await db.integration.upsert({ where: { kind }, update: data, create: { kind, ...data } });
  revalidatePath("/admin/integrations");
  return { ok: `${channel.name} settings saved` };
}

export async function testSend(fd: FormData): Promise<SaveResult> {
  await requireRole("ADMIN");
  if (str(fd, "channel") === "EMAIL") {
    const form = FORMS.testEmail(fd);
    if ("errors" in form) return form;
    const { to } = form.data;
    return openTestLog("EMAIL", to, await sendEmail({ to, subject: "SnoBite portal test", text: "This is a test message from the SnoBite partner portal." }));
  }
  const form = FORMS.testWhatsapp(fd);
  if ("errors" in form) return form;
  const { to, templateName } = form.data;
  return openTestLog("WHATSAPP", to, await sendWhatsapp({ to, text: "Test from the SnoBite partner portal", templateName, vars: { order_number: "TEST-0001" } }));
}

/** Writes down how a test went and opens the delivery log, which shows it. */
async function openTestLog(channel: "EMAIL" | "WHATSAPP", to: string, result: Awaited<ReturnType<typeof sendEmail>>): Promise<never> {
  await db.notificationLog.create({ data: { event: "test", channel, recipient: to, status: result.status, error: result.error ?? null, body: "Test message" } });
  revalidatePath("/admin/integrations");
  back("/admin/integrations?tab=log", result.status === "SENT" ? { ok: `Test sent to ${to}` } : { error: `Test not sent: ${result.error ?? result.status}` });
}

export async function saveTemplate(fd: FormData): Promise<SaveResult> {
  await requireRole("ADMIN");
  const template = await db.notificationTemplate.findUnique({ where: { id: str(fd, "id") } });
  if (!template) return { error: "That message isn’t there any more. Reload the page." };
  // Which variables a message can use goes by its event.
  fd.set("event", template.event);
  const form = template.channel === "EMAIL" ? FORMS.emailTemplate(fd) : FORMS.whatsappTemplate(fd);
  if ("errors" in form) return form;
  await db.notificationTemplate.update({ where: { id: template.id }, data: form.data });
  revalidatePath("/admin/integrations");
  // Closes the panel.
  back("/admin/integrations?tab=templates", { ok: "Message saved" });
}

/** Switches one message template on or off from the templates table. */
export async function toggleTemplate(fd: FormData): Promise<string> {
  await requireRole("ADMIN");
  const enabled = str(fd, "enabled") === "true";
  await db.notificationTemplate.update({ where: { id: str(fd, "id") }, data: { enabled } });
  revalidatePath("/admin/integrations");
  return enabled ? "Message switched on" : "Message switched off";
}
