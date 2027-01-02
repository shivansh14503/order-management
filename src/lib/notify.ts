import "server-only";
import type { NotificationTemplate } from "@/generated/prisma/client";
import { appUrl } from "@/lib/app-url";
import { db } from "@/lib/db";
import { formatPaise } from "@/lib/format";
import { sendEmail, sendWhatsapp } from "@/lib/integrations";
import type { OrderEvent, PartnerEvent } from "@/lib/notify-events";
import { getSettings, type CompanySettings } from "@/lib/settings";
import { STATUS_LABEL } from "@/lib/workflow";

export function render(template: string, vars: Record<string, string>): string {
  return template.replace(/\{\{\s*([a-z_]+)\s*\}\}/g, (_, k: string) => vars[k] ?? "");
}

function split(list: string) {
  return list
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

type Contact = { email: string | null; phone: string | null; whatsappOptIn: boolean };

/** Sends one template to everyone it is for, and logs each message. */
async function deliver(
  t: NotificationTemplate,
  { vars, customer, settings, fallbackSubject, orderId }: { vars: Record<string, string>; customer: Contact; settings: CompanySettings; fallbackSubject: string; orderId?: string },
) {
  const body = render(t.body, vars);
  const subject = render(t.subject ?? fallbackSubject, vars);
  let recipients: string[] = [];
  if (t.channel === "EMAIL") {
    recipients = t.audience === "TEAM" ? split(settings.teamAlertEmails) : customer.email ? [customer.email] : [];
  } else {
    recipients = t.audience === "TEAM" ? split(settings.teamAlertWhatsapp) : customer.phone && customer.whatsappOptIn ? [customer.phone] : [];
  }
  // The order set in Integrations names order variables, so partner messages use the order they appear in.
  const params = t.event.startsWith("partner.") ? [...t.body.matchAll(/\{\{\s*([a-z_]+)\s*\}\}/g)].map((m) => m[1]) : undefined;
  for (const to of recipients) {
    const result =
      t.channel === "EMAIL" ? await sendEmail({ to, subject, text: body }) : await sendWhatsapp({ to, text: body, templateName: t.providerName, vars, params });
    await db.notificationLog.create({
      data: { event: t.event, channel: t.channel, recipient: to, orderId, status: result.status, error: result.error ?? null, body },
    });
  }
}

/**
 * Send the alerts for an order event on every enabled template. A channel that
 * isn't set up yet logs the message as SKIPPED, so the delivery log still shows
 * what would have gone out. Never throws: alerts must not break the action.
 */
export async function notifyOrder(event: OrderEvent, orderId: string, extra: Record<string, string> = {}) {
  try {
    const [order, templates, settings] = await Promise.all([
      db.order.findUnique({ where: { id: orderId }, include: { customer: true, dispatch: true } }),
      db.notificationTemplate.findMany({ where: { event, enabled: true } }),
      getSettings(),
    ]);
    if (!order) return;
    // The team is trying the portal out: the partner must not hear about it.
    if (order.isTest) return;
    const vars: Record<string, string> = {
      order_number: order.number,
      company: order.customer.companyName,
      total: formatPaise(order.totalPaise),
      status: STATUS_LABEL[order.status],
      courier: order.dispatch?.courier ?? "",
      awb: order.dispatch?.awb ?? "",
      tracking_link: order.dispatch?.trackingUrl ?? "",
      ...extra,
    };

    for (const t of templates) {
      const link = t.audience === "TEAM" ? `${appUrl()}/admin/orders/${order.id}` : `${appUrl()}/portal/orders/${order.id}`;
      await deliver(t, { vars: { ...vars, order_link: link }, customer: order.customer, settings, fallbackSubject: `SnoBite ${order.number}`, orderId });
    }
  } catch (e) {
    console.error("notifyOrder failed", event, orderId, e);
  }
}

/** Alerts while a partner sets up their account. Never throws, like notifyOrder. */
export async function notifyPartner(event: PartnerEvent, customerId: string, extra: Record<string, string> = {}) {
  try {
    const [customer, templates, settings] = await Promise.all([
      db.customer.findUnique({ where: { id: customerId } }),
      db.notificationTemplate.findMany({ where: { event, enabled: true } }),
      getSettings(),
    ]);
    if (!customer) return;
    const vars = { company: customer.companyName, contact: customer.contactName ?? customer.companyName, ...extra };
    const partnerPage = event === "partner.approved" ? "/portal" : "/onboarding";
    for (const t of templates) {
      const link = `${appUrl()}${t.audience === "TEAM" ? `/admin/customers/${customer.id}` : partnerPage}`;
      await deliver(t, { vars: { ...vars, portal_link: link }, customer, settings, fallbackSubject: "Your SnoBite partner account" });
    }
  } catch (e) {
    console.error("notifyPartner failed", event, customerId, e);
  }
}

/** Which ways a partner will hear from us, for the wording on their status page. */
export async function partnerChannels(customer: Contact): Promise<{ email: boolean; whatsapp: boolean }> {
  const on = await db.integration.findMany({ where: { enabled: true, kind: { in: ["EMAIL", "WHATSAPP"] } }, select: { kind: true } });
  const templates = await db.notificationTemplate.findMany({ where: { event: "partner.approved", audience: "CUSTOMER", enabled: true } });
  const ready = (kind: "EMAIL" | "WHATSAPP") => on.some((i) => i.kind === kind) && templates.some((t) => t.channel === kind && (kind === "EMAIL" || t.providerName));
  return { email: ready("EMAIL") && Boolean(customer.email), whatsapp: ready("WHATSAPP") && Boolean(customer.phone) && customer.whatsappOptIn };
}
