import "server-only";
import { db } from "@/lib/db";
import { FORMS } from "@/lib/form-checks";
import { monthStartIST } from "@/lib/metrics";
import type { Status } from "@/lib/workflow";

const ymd = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(d);
const istDate = (s: string) => new Date(`${s}T00:00:00+05:30`);

export const PENDING_PRODUCTION: Status[] = ["PLACED", "ARTWORK_REVIEW", "CHANGES_REQUESTED", "APPROVED", "IN_PRODUCTION"];

/** Quick date ranges for reports, in India time. The Indian financial year starts on 1 April. */
export function quickRanges(now = new Date()) {
  const [y, m] = ymd(now).split("-").map(Number);
  const pad = (n: number) => String(n).padStart(2, "0");
  const first = (yy: number, mm: number) => `${yy}-${pad(mm)}-01`;
  const lastMonth = m === 1 ? [y - 1, 12] : [y, m - 1];
  const qStart = Math.floor((m - 1) / 3) * 3 + 1;
  const fyStartYear = m >= 4 ? y : y - 1;
  const dayBefore = (s: string) => ymd(new Date(istDate(s).getTime() - 864e5));
  const today = ymd(now);
  return [
    { key: "month", label: "This month", from: first(y, m), to: today },
    { key: "last-month", label: "Last month", from: first(lastMonth[0], lastMonth[1]), to: dayBefore(first(y, m)) },
    { key: "quarter", label: "This quarter", from: first(y, qStart), to: today },
    { key: "fy", label: "This financial year", from: `${fyStartYear}-04-01`, to: today },
  ];
}

/** The days a report covers, both included. This month, unless the address has two dates that make sense. */
export function reportRange(sp: Record<string, string | string[] | undefined>) {
  const asked = FORMS.reportRange(sp);
  const { from, to } = "data" in asked ? asked.data : { from: monthStartIST(), to: new Date() };
  const [fromStr, toStr] = [ymd(from), ymd(to)];
  return { fromStr, toStr, from: istDate(fromStr), to: new Date(istDate(toStr).getTime() + 864e5) };
}

export async function salesReport({ from, to }: { from: Date; to: Date }) {
  const [items, pending, unpaid] = await Promise.all([
    db.orderItem.findMany({
      where: { order: { isTest: false, placedAt: { gte: from, lt: to }, status: { not: "CANCELLED" } } },
      include: { order: { select: { customerId: true, customer: { select: { companyName: true } } } } },
    }),
    db.orderItem.findMany({ where: { order: { isTest: false, status: { in: PENDING_PRODUCTION } } } }),
    db.order.findMany({
      where: { isTest: false, status: { not: "CANCELLED" } },
      include: { customer: { select: { companyName: true } }, payments: { select: { amountPaise: true } } },
      orderBy: { placedAt: "asc" },
    }),
  ]);

  const byCustomer = new Map<string, { id: string; name: string; pcs: number; paise: number }>();
  const byLine = new Map<string, { key: string; pcs: number; paise: number; kg: number }>();
  for (const i of items) {
    const c = byCustomer.get(i.order.customerId) ?? { id: i.order.customerId, name: i.order.customer.companyName, pcs: 0, paise: 0 };
    if (i.unit === "pcs") c.pcs += i.quantity;
    c.paise += i.lineTotalPaise;
    byCustomer.set(i.order.customerId, c);
    const k = `${i.productName} · ${i.pouchCode}`;
    const p = byLine.get(k) ?? { key: k, pcs: 0, paise: 0, kg: 0 };
    if (i.unit === "pcs") p.pcs += i.quantity;
    p.paise += i.lineTotalPaise;
    p.kg += (i.quantity * i.fillGrams) / 1000;
    byLine.set(k, p);
  }

  const fruitKg = new Map<string, number>();
  const pouches = new Map<string, number>();
  const labels = new Map<string, number>();
  for (const i of pending) {
    fruitKg.set(i.productName, (fruitKg.get(i.productName) ?? 0) + (i.quantity * i.fillGrams) / 1000);
    if (i.unit !== "pcs") continue; // bulk lines need fruit only
    pouches.set(i.pouchCode, (pouches.get(i.pouchCode) ?? 0) + i.quantity);
    if (i.labelCode) labels.set(i.labelCode, (labels.get(i.labelCode) ?? 0) + i.quantity);
  }

  const owing = unpaid
    .map((o) => ({ id: o.id, number: o.number, company: o.customer.companyName, termName: o.termName, status: o.status, due: o.totalPaise - o.payments.reduce((s, p) => s + p.amountPaise, 0) }))
    .filter((o) => o.due > 0);

  return {
    byCustomer: [...byCustomer.values()].sort((a, b) => b.paise - a.paise),
    byLine: [...byLine.values()].sort((a, b) => b.paise - a.paise),
    totalPaise: [...byCustomer.values()].reduce((s, c) => s + c.paise, 0),
    fruitKg,
    pouches,
    labels,
    owing,
  };
}

/** Sales before GST for each of the last 12 months (oldest first), cancelled orders left out. */
export async function monthlySales(now = new Date()) {
  const [y, m] = ymd(now).split("-").map(Number);
  const months: { key: string; label: string; from: Date; to: Date; paise: number }[] = [];
  for (let k = 11; k >= 0; k--) {
    const d = new Date(Date.UTC(y, m - 1 - k, 1));
    const yy = d.getUTCFullYear();
    const mm = d.getUTCMonth() + 1;
    const next = new Date(Date.UTC(yy, mm, 1));
    const key = `${yy}-${String(mm).padStart(2, "0")}`;
    months.push({
      key,
      label: new Intl.DateTimeFormat("en-IN", { month: "short", timeZone: "UTC" }).format(d),
      from: istDate(`${key}-01`),
      to: istDate(`${next.getUTCFullYear()}-${String(next.getUTCMonth() + 1).padStart(2, "0")}-01`),
      paise: 0,
    });
  }
  const orders = await db.order.findMany({
    where: { isTest: false, placedAt: { gte: months[0].from, lt: months[11].to }, status: { not: "CANCELLED" } },
    select: { placedAt: true, subtotalPaise: true },
  });
  for (const o of orders) {
    const slot = months.find((mo) => o.placedAt >= mo.from && o.placedAt < mo.to);
    if (slot) slot.paise += o.subtotalPaise;
  }
  return months;
}
