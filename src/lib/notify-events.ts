// Events that can send alerts, with the default message for each. Admins edit
// the text per channel and audience in Integrations → Templates.
export type NotifyEvent =
  | "order.placed"
  | "artwork.uploaded"
  | "artwork.changes_requested"
  | "artwork.approved"
  | "payment.recorded"
  | "order.in_production"
  | "order.dispatched"
  | "order.delivered";

type Default = { event: NotifyEvent; channel: "EMAIL" | "WHATSAPP"; audience: "CUSTOMER" | "TEAM"; subject?: string; body: string };

export const EVENT_LABEL: Record<NotifyEvent, string> = {
  "order.placed": "Order placed",
  "artwork.uploaded": "New artwork version",
  "artwork.changes_requested": "Artwork changes requested",
  "artwork.approved": "Artwork approved",
  "payment.recorded": "Payment recorded",
  "order.in_production": "In production",
  "order.dispatched": "Dispatched",
  "order.delivered": "Delivered",
};

export const TEMPLATE_VARIABLES = [
  "order_number",
  "company",
  "brand",
  "total",
  "status",
  "comment",
  "amount",
  "courier",
  "awb",
  "tracking_link",
  "order_link",
];

export const DEFAULT_TEMPLATES: Default[] = [
  { event: "order.placed", channel: "EMAIL", audience: "CUSTOMER", subject: "SnoBite order {{order_number}} received", body: "Hi {{company}},\n\nThanks for your order {{order_number}} for {{brand}}. Total {{total}} (GST added on invoice).\n\nTrack it here: {{order_link}}\n\nTeam SnoBite" },
  { event: "order.placed", channel: "WHATSAPP", audience: "CUSTOMER", body: "Thanks {{company}}! Your SnoBite order {{order_number}} ({{total}}) is placed. Track it: {{order_link}}" },
  { event: "order.placed", channel: "EMAIL", audience: "TEAM", subject: "New order {{order_number}} from {{company}}", body: "{{company}} placed {{order_number}} for {{brand}}, total {{total}}.\n{{order_link}}" },
  { event: "order.placed", channel: "WHATSAPP", audience: "TEAM", body: "New order {{order_number}} from {{company}}: {{total}}" },
  { event: "artwork.uploaded", channel: "EMAIL", audience: "TEAM", subject: "Artwork to review on {{order_number}}", body: "{{company}} uploaded artwork on {{order_number}}. Review it: {{order_link}}" },
  { event: "artwork.changes_requested", channel: "EMAIL", audience: "CUSTOMER", subject: "Changes needed on your artwork for {{order_number}}", body: "Hi {{company}},\n\nOur team asked for a change on the artwork for {{order_number}}:\n\n\"{{comment}}\"\n\nUpload a new version here: {{order_link}}\n\nTeam SnoBite" },
  { event: "artwork.changes_requested", channel: "WHATSAPP", audience: "CUSTOMER", body: "Changes needed on your artwork for {{order_number}}: \"{{comment}}\". Upload a new version: {{order_link}}" },
  { event: "artwork.approved", channel: "EMAIL", audience: "CUSTOMER", subject: "Artwork approved for {{order_number}}", body: "Hi {{company}},\n\nYour artwork for {{order_number}} is approved.\n\nTeam SnoBite" },
  { event: "artwork.approved", channel: "WHATSAPP", audience: "CUSTOMER", body: "Your artwork for {{order_number}} is approved." },
  { event: "payment.recorded", channel: "EMAIL", audience: "CUSTOMER", subject: "Payment received for {{order_number}}", body: "Hi {{company}},\n\nWe received {{amount}} against {{order_number}}. Thank you!\n\nTeam SnoBite" },
  { event: "payment.recorded", channel: "EMAIL", audience: "TEAM", subject: "Payment {{amount}} on {{order_number}}", body: "{{amount}} recorded against {{order_number}} ({{company}})." },
  { event: "order.in_production", channel: "WHATSAPP", audience: "CUSTOMER", body: "Good news! {{order_number}} is now in production." },
  { event: "order.dispatched", channel: "EMAIL", audience: "CUSTOMER", subject: "{{order_number}} is on its way", body: "Hi {{company}},\n\n{{order_number}} has been dispatched with {{courier}} (AWB {{awb}}).\nTrack it: {{tracking_link}}\n\nTeam SnoBite" },
  { event: "order.dispatched", channel: "WHATSAPP", audience: "CUSTOMER", body: "{{order_number}} is dispatched with {{courier}}, AWB {{awb}}. Track: {{tracking_link}}" },
  { event: "order.delivered", channel: "WHATSAPP", audience: "CUSTOMER", body: "{{order_number}} has been delivered. Enjoy, and thank you for choosing SnoBite!" },
];
