import "server-only";
import { db } from "@/lib/db";
import { formatPaise } from "@/lib/format";
import { sendEmail, sendWhatsapp } from "@/lib/integrations";
import type { NotifyEvent } from "@/lib/notify-events";
import { getSettings } from "@/lib/settings";

export function render(template: string, vars: Record<string, string>): string {
  return template.replace(/\{\{\s*([a-z_]+)\s*\}\}/g, (_, k: string) => vars[k] ?? "");
}

function appUrl() {
  return (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
}

function split(list: string) {
  return list
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * Send the alerts for an order event on every enabled template. A channel that
 * isn't set up yet logs the message as SKIPPED, so the delivery log still shows
 * what would have gone out. Never throws: alerts must not break the action.
 */
export async function notifyOrder(event: NotifyEvent, orderId: string, extra: Record<string, string> = {}) {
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
      status: order.status,
      courier: order.dispatch?.courier ?? "",
      awb: order.dispatch?.awb ?? "",
      tracking_link: order.dispatch?.trackingUrl ?? "",
      ...extra,
    };

    for (const t of templates) {
      const link = t.audience === "TEAM" ? `${appUrl()}/admin/orders/${order.id}` : `${appUrl()}/portal/orders/${order.id}`;
      const body = render(t.body, { ...vars, order_link: link });
      const subject = render(t.subject ?? `SnoBite ${order.number}`, { ...vars, order_link: link });
      let recipients: string[] = [];
      if (t.channel === "EMAIL") {
        recipients = t.audience === "TEAM" ? split(settings.teamAlertEmails) : order.customer.email ? [order.customer.email] : [];
      } else {
        recipients =
          t.audience === "TEAM"
            ? split(settings.teamAlertWhatsapp)
            : order.customer.phone && order.customer.whatsappOptIn
              ? [order.customer.phone]
              : [];
      }
      for (const to of recipients) {
        const result =
          t.channel === "EMAIL"
            ? await sendEmail({ to, subject, text: body })
            : await sendWhatsapp({ to, text: body, templateName: t.providerName, vars: { ...vars, order_link: link } });
        await db.notificationLog.create({
          data: { event, channel: t.channel, recipient: to, orderId, status: result.status, error: result.error ?? null, body },
        });
      }
    }
  } catch (e) {
    console.error("notifyOrder failed", event, orderId, e);
  }
}
