"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { back, str } from "@/lib/forms";
import { decryptJson, encryptJson, sendEmail, sendWhatsapp } from "@/lib/integrations";

type Kind = "EMAIL" | "WHATSAPP" | "TALLY";

const FIELDS: Record<Kind, { plain: string[]; secret: string[] }> = {
  EMAIL: { plain: ["host", "port", "user", "fromName", "fromEmail", "replyTo"], secret: ["password", "apiKey"] },
  WHATSAPP: { plain: ["phoneNumberId", "businessNumber", "language", "paramOrder"], secret: ["accessToken"] },
  TALLY: { plain: ["company", "salesLedger", "cgstLedger", "sgstLedger", "igstLedger", "bankLedger", "agentUrl"], secret: ["agentKey"] },
};

/** Save one integration card. Blank secret fields keep the saved value. */
export async function saveIntegration(fd: FormData) {
  await requireRole("ADMIN");
  const kind = str(fd, "kind") as Kind;
  if (!FIELDS[kind]) back("/admin/integrations", { error: "Unknown integration" });
  const existing = await db.integration.findUnique({ where: { kind } });
  const settings: Record<string, string> = {};
  for (const f of FIELDS[kind].plain) settings[f] = str(fd, f);
  const secrets = decryptJson(existing?.secretsEnc ?? null);
  for (const f of FIELDS[kind].secret) {
    const v = str(fd, f);
    if (v) secrets[f] = v;
    if (fd.get(`clear_${f}`) === "on") delete secrets[f];
  }
  const data = { provider: str(fd, "provider") || "smtp", enabled: fd.get("enabled") === "on", settings, secretsEnc: encryptJson(secrets) };
  await db.integration.upsert({ where: { kind }, update: data, create: { kind, ...data } });
  revalidatePath("/admin/integrations");
  back("/admin/integrations", { ok: `${kind === "EMAIL" ? "Email" : kind === "WHATSAPP" ? "WhatsApp" : "Tally"} settings saved` });
}

export async function testSend(fd: FormData) {
  await requireRole("ADMIN");
  const channel = str(fd, "channel");
  const to = str(fd, "to");
  if (!to) back("/admin/integrations", { error: "Enter where to send the test" });
  const result =
    channel === "EMAIL"
      ? await sendEmail({ to, subject: "SnoBite portal test", text: "This is a test message from the SnoBite partner portal." })
      : await sendWhatsapp({ to, text: "Test from the SnoBite partner portal", templateName: str(fd, "templateName") || null, vars: { order_number: "TEST-0001" } });
  await db.notificationLog.create({
    data: { event: "test", channel: channel === "EMAIL" ? "EMAIL" : "WHATSAPP", recipient: to, status: result.status, error: result.error ?? null, body: "Test message" },
  });
  revalidatePath("/admin/integrations");
  if (result.status === "SENT") back("/admin/integrations?tab=log", { ok: `Test sent to ${to}` });
  back("/admin/integrations?tab=log", { error: `Test not sent: ${result.error ?? result.status}` });
}

export async function saveTemplate(fd: FormData) {
  await requireRole("ADMIN");
  const id = str(fd, "id");
  const body = str(fd, "body");
  if (!body) back("/admin/integrations?tab=templates", { error: "The message can't be empty" });
  await db.notificationTemplate.update({
    where: { id },
    data: { subject: str(fd, "subject") || null, body, providerName: str(fd, "providerName") || null, enabled: fd.get("enabled") === "on" },
  });
  revalidatePath("/admin/integrations");
  back("/admin/integrations?tab=templates", { ok: "Template saved" });
}

/** Switches one message template on or off from the templates table. */
export async function toggleTemplate(fd: FormData) {
  await requireRole("ADMIN");
  const enabled = str(fd, "enabled") === "true";
  await db.notificationTemplate.update({ where: { id: str(fd, "id") }, data: { enabled } });
  revalidatePath("/admin/integrations");
  back("/admin/integrations?tab=templates", { ok: enabled ? "Message switched on" : "Message switched off" });
}
