import "server-only";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { db } from "@/lib/db";

type Result = { status: "SENT" | "FAILED" | "SKIPPED"; error?: string };

// ─── Secret settings are stored encrypted (AES-256-GCM) ───

function key() {
  const secret = process.env.INTEGRATIONS_SECRET || process.env.SESSION_SECRET;
  if (!secret) throw new Error("INTEGRATIONS_SECRET or SESSION_SECRET must be set");
  return createHash("sha256").update(`integrations:${secret}`).digest();
}

export function encryptJson(value: Record<string, string>): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(), iv);
  const data = Buffer.concat([c.update(JSON.stringify(value), "utf8"), c.final()]);
  return [iv, c.getAuthTag(), data].map((b) => b.toString("base64")).join(".");
}

export function decryptJson(blob: string | null): Record<string, string> {
  if (!blob) return {};
  try {
    const [iv, tag, data] = blob.split(".").map((s) => Buffer.from(s, "base64"));
    const d = createDecipheriv("aes-256-gcm", key(), iv);
    d.setAuthTag(tag);
    return JSON.parse(Buffer.concat([d.update(data), d.final()]).toString("utf8"));
  } catch {
    return {};
  }
}

async function load(kind: "EMAIL" | "WHATSAPP" | "TALLY") {
  const row = await db.integration.findUnique({ where: { kind } });
  if (!row) return null;
  return { ...row, settings: (row.settings ?? {}) as Record<string, string>, secrets: decryptJson(row.secretsEnc) };
}

// ─── Email ───

export async function sendEmail(msg: { to: string; subject: string; text: string }): Promise<Result> {
  const cfg = await load("EMAIL");
  if (!cfg?.enabled) return { status: "SKIPPED", error: "Email is switched off" };
  const s = cfg.settings;
  const from = s.fromName ? `${s.fromName} <${s.fromEmail}>` : s.fromEmail;
  try {
    if (cfg.provider === "resend") {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${cfg.secrets.apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from, to: [msg.to], subject: msg.subject, text: msg.text, reply_to: s.replyTo || undefined }),
      });
      if (!res.ok) return { status: "FAILED", error: `Resend ${res.status}: ${(await res.text()).slice(0, 300)}` };
      return { status: "SENT" };
    }
    const nodemailer = await import("nodemailer");
    const transport = nodemailer.createTransport({
      host: s.host,
      port: Number(s.port || 587),
      secure: Number(s.port) === 465,
      auth: s.user ? { user: s.user, pass: cfg.secrets.password } : undefined,
    });
    await transport.sendMail({ from, to: msg.to, subject: msg.subject, text: msg.text, replyTo: s.replyTo || undefined });
    return { status: "SENT" };
  } catch (e) {
    return { status: "FAILED", error: (e as Error).message.slice(0, 300) };
  }
}

// ─── WhatsApp (Meta Cloud API) ───

/** Indian numbers to E.164 digits: "+91 96676 58696" → "919667658696". */
export function waNumber(raw: string): string | null {
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 12 && digits.startsWith("91")) return digits;
  if (digits.length >= 11 && digits.length <= 15) return digits;
  return null;
}

export async function sendWhatsapp(msg: {
  to: string;
  text: string;
  templateName?: string | null;
  vars?: Record<string, string>;
  /** The template's variables in order. Left out: the order set in Integrations. */
  params?: string[];
}): Promise<Result> {
  const cfg = await load("WHATSAPP");
  if (!cfg?.enabled) return { status: "SKIPPED", error: "WhatsApp is switched off" };
  const to = waNumber(msg.to);
  if (!to) return { status: "FAILED", error: `Not a valid phone number: ${msg.to}` };
  if (cfg.provider !== "meta") return { status: "SKIPPED", error: `Provider ${cfg.provider} isn't connected yet` };
  // Business-initiated WhatsApp messages must use an approved template.
  if (!msg.templateName) return { status: "SKIPPED", error: "No approved WhatsApp template name set for this event" };
  try {
    const res = await fetch(`https://graph.facebook.com/v21.0/${cfg.settings.phoneNumberId}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${cfg.secrets.accessToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to,
        type: "template",
        template: {
          name: msg.templateName,
          language: { code: cfg.settings.language || "en" },
          components: [
            {
              type: "body",
              parameters: (msg.params ?? (cfg.settings.paramOrder || "order_number").split(","))
                .map((k) => ({ type: "text", text: msg.vars?.[k.trim()] ?? "" })),
            },
          ],
        },
      }),
    });
    if (!res.ok) return { status: "FAILED", error: `Meta ${res.status}: ${(await res.text()).slice(0, 300)}` };
    return { status: "SENT" };
  } catch (e) {
    return { status: "FAILED", error: (e as Error).message.slice(0, 300) };
  }
}

/** Whether the portal can send email at all right now. */
export async function emailIsOn(): Promise<boolean> {
  const row = await db.integration.findUnique({ where: { kind: "EMAIL" }, select: { enabled: true } });
  return row?.enabled === true;
}
