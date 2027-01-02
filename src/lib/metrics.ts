import "server-only";
import { db } from "@/lib/db";
import { lacksFssai } from "@/lib/onboarding";
import { outstandingPaise } from "@/lib/orders";
import { getPartnerSetup } from "@/lib/partner-setup";
import { advanceDuePaise, productionBlocker, type Status } from "@/lib/workflow";

/** Start of the current month in India time. */
export function monthStartIST(now = new Date()) {
  const ym = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit" }).format(now);
  return new Date(`${ym}-01T00:00:00+05:30`);
}

export function quarterStartIST(now = new Date()) {
  const [y, m] = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit" }).format(now).split("-").map(Number);
  const qm = String(Math.floor((m - 1) / 3) * 3 + 1).padStart(2, "0");
  return new Date(`${y}-${qm}-01T00:00:00+05:30`);
}

export const DASHBOARD_PERIODS = {
  month: "This month",
  "30d": "Last 30 days",
  quarter: "This quarter",
  fy: "This financial year",
} as const;
export type DashboardPeriod = keyof typeof DASHBOARD_PERIODS;
export const isDashboardPeriod = (v: unknown): v is DashboardPeriod => typeof v === "string" && v in DASHBOARD_PERIODS;

/** Start of a dashboard period in India time. The financial year starts on 1 April. */
export function periodStartIST(period: DashboardPeriod, now = new Date()) {
  if (period === "30d") return new Date(now.getTime() - 30 * 864e5);
  if (period === "quarter") return quarterStartIST(now);
  if (period === "fy") {
    const [y, m] = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit" }).format(now).split("-").map(Number);
    return new Date(`${m >= 4 ? y : y - 1}-04-01T00:00:00+05:30`);
  }
  return monthStartIST(now);
}

export async function dashboardData(period: DashboardPeriod = "month") {
  const now = new Date();
  const monthStart = periodStartIST(period, now);
  const [setup, open, monthCount, shipped, byStatus, recent, failedAlerts, quarter] = await Promise.all([
    getPartnerSetup(),
    db.order.findMany({
      where: { isTest: false, status: { notIn: ["DELIVERED", "CANCELLED"] } },
      include: { customer: { select: { companyName: true, creditLimitPaise: true, hasFssai: true, fssaiNumber: true } }, payments: { select: { amountPaise: true } }, dispatch: true },
    }),
    db.order.count({ where: { isTest: false, placedAt: { gte: monthStart }, status: { not: "CANCELLED" } } }),
    db.orderItem.aggregate({ where: { unit: "pcs", order: { isTest: false, dispatch: { dispatchedAt: { gte: monthStart } } } }, _sum: { quantity: true } }),
    db.order.groupBy({ by: ["status"], where: { isTest: false }, _count: true }),
    db.order.findMany({
      where: { isTest: false },
      orderBy: { placedAt: "desc" },
      take: 6,
      include: { customer: { select: { companyName: true } }, items: { select: { productName: true, pouchCode: true, quantity: true, unit: true } } },
    }),
    db.notificationLog.count({ where: { status: "FAILED", createdAt: { gte: new Date(now.getTime() - 7 * 864e5) } } }),
    db.order.groupBy({
      by: ["customerId"],
      where: { isTest: false, placedAt: { gte: monthStart }, status: { not: "CANCELLED" } },
      _sum: { totalPaise: true },
      orderBy: { _sum: { totalPaise: "desc" } },
      take: 5,
    }),
  ]);

  // What a customer owes on their other orders counts towards their credit limit.
  const onCredit = open.filter((o) => o.status === "APPROVED" && o.termType === "CREDIT" && o.customer.creditLimitPaise != null);
  const otherOutstanding = new Map(await Promise.all(onCredit.map(async (o) => [o.id, await outstandingPaise(o.customerId, o.id)] as const)));

  let duePaise = 0;
  const dueAccounts = new Set<string>();
  const actions: { orderId: string; number: string; company: string; text: string; kind: "review" | "payment" | "dispatch" | "start" }[] = [];
  for (const o of open) {
    const paid = o.payments.reduce((s, p) => s + p.amountPaise, 0);
    let due = 0;
    if (o.termType === "CREDIT") {
      const overdue = o.dispatch && o.creditDays != null && now.getTime() - o.dispatch.dispatchedAt.getTime() > o.creditDays * 864e5;
      if (overdue) due = o.totalPaise - paid;
    } else if (["APPROVED", "ARTWORK_REVIEW", "CHANGES_REQUESTED", "PLACED"].includes(o.status)) {
      due = Math.max(0, advanceDuePaise(o) - paid);
    } else if (["PACKED", "DISPATCHED"].includes(o.status)) {
      due = Math.max(0, o.totalPaise - paid);
    }
    if (due > 0) {
      duePaise += due;
      dueAccounts.add(o.customerId);
    }
    const base = { orderId: o.id, number: o.number, company: o.customer.companyName };
    if (o.status === "ARTWORK_REVIEW") actions.push({ ...base, kind: "review", text: "Artwork to review" });
    if (o.status === "APPROVED") {
      const block = productionBlocker({
        termType: o.termType,
        advancePct: o.advancePct,
        totalPaise: o.totalPaise,
        paidPaise: paid,
        creditLimitPaise: o.customer.creditLimitPaise,
        otherOutstandingPaise: otherOutstanding.get(o.id),
        fssaiHold: lacksFssai(o.customer) && setup.noFssai === "hold",
      });
      actions.push({ ...base, kind: block ? "payment" : "start", text: block ?? "Ready for production" });
    }
    if (o.status === "PACKED") actions.push({ ...base, kind: "dispatch", text: "Packed, ready to dispatch" });
  }

  const customers = await db.customer.findMany({ where: { id: { in: quarter.map((q) => q.customerId) } }, select: { id: true, companyName: true } });
  return {
    monthCount,
    reviewCount: byStatus.find((s) => s.status === "ARTWORK_REVIEW")?._count ?? 0,
    duePaise,
    dueAccounts: dueAccounts.size,
    shippedPouches: shipped._sum.quantity ?? 0,
    byStatus: Object.fromEntries(byStatus.map((s) => [s.status, s._count])) as Partial<Record<Status, number>>,
    recent,
    actions,
    failedAlerts,
    topPartners: quarter.map((q) => ({
      id: q.customerId,
      name: customers.find((c) => c.id === q.customerId)?.companyName ?? "",
      totalPaise: q._sum.totalPaise ?? 0,
    })),
  };
}

/** Alerts that failed to send in the last 7 days (for the sidebar badge). */
export function failedAlertsThisWeek() {
  return db.notificationLog.count({ where: { status: "FAILED", createdAt: { gte: new Date(Date.now() - 7 * 864e5) } } });
}
