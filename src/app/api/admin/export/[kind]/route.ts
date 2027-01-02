import { NextResponse } from "next/server";
import { csv, customerFilters, customersWhere, orderFilters, ordersWhere, rupees } from "@/lib/admin-queries";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { mrpLogFilters, mrpLogWhere } from "@/lib/mrp-log";
import { reportRange, salesReport } from "@/lib/reports";
import { phoneInBox } from "@/lib/validate";
import { STATUS_LABEL, type Status } from "@/lib/workflow";

const ymd = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(d);

/** CSV downloads of what the admin lists and reports show. Team only. */
export async function GET(req: Request, ctx: RouteContext<"/api/admin/export/[kind]">) {
  const user = await getCurrentUser();
  if (!user || user.role === "CUSTOMER") return new NextResponse("Not found", { status: 404 });
  const { kind } = await ctx.params;
  const sp = Object.fromEntries(new URL(req.url).searchParams);
  let rows: (string | number | null)[][];
  let name: string;

  if (kind === "orders") {
    const orders = await db.order.findMany({
      where: ordersWhere(orderFilters(sp)),
      orderBy: { placedAt: "desc" },
      take: 5000,
      include: { customer: { select: { companyName: true } }, payments: { select: { amountPaise: true } }, items: { select: { productName: true, pouchCode: true, quantity: true, unit: true } } },
    });
    rows = [
      ["Order", "Placed", "Partner", "Stage", "Items", "Subtotal (Rs)", "GST estimate (Rs)", "Total (Rs)", "Paid (Rs)", "Due (Rs)", "Payment term"],
      ...orders.map((o) => {
        const paid = o.payments.reduce((s, p) => s + p.amountPaise, 0);
        const due = o.status === "CANCELLED" ? 0 : Math.max(0, o.totalPaise - paid);
        return [
          o.number,
          ymd(o.placedAt),
          o.customer.companyName,
          STATUS_LABEL[o.status as Status],
          o.items.map((i) => `${i.productName} ${i.pouchCode} x ${i.quantity}${i.unit === "pcs" ? "" : ` ${i.unit}`}`).join("; "),
          rupees(o.subtotalPaise),
          rupees(o.gstEstimatePaise),
          rupees(o.totalPaise),
          rupees(paid),
          rupees(due),
          o.termName,
        ];
      }),
    ];
    name = "orders";
  } else if (kind === "customers") {
    const customers = await db.customer.findMany({
      where: customersWhere(customerFilters(sp)),
      orderBy: { companyName: "asc" },
      include: {
        paymentTerm: true,
        orders: { where: { isTest: false, status: { not: "CANCELLED" } }, select: { totalPaise: true, placedAt: true, payments: { select: { amountPaise: true } } }, orderBy: { placedAt: "desc" } },
      },
    });
    rows = [
      ["Company", "Contact", "Email", "Phone", "GSTIN", "Type", "Payment term", "Orders", "Total value (Rs)", "Due (Rs)", "Last order", "Active"],
      ...customers.map((c) => {
        const total = c.orders.reduce((s, o) => s + o.totalPaise, 0);
        const due = c.orders.reduce((s, o) => s + Math.max(0, o.totalPaise - o.payments.reduce((p, x) => p + x.amountPaise, 0)), 0);
        return [
          c.companyName,
          c.contactName,
          c.email,
          c.phone && phoneInBox(c.phone),
          c.gstin,
          c.type === "BULK" ? "Bulk" : "White label",
          c.paymentTerm?.name ?? "Default",
          c.orders.length,
          rupees(total),
          rupees(due),
          c.orders[0] ? ymd(c.orders[0].placedAt) : "",
          c.active ? "Yes" : "No",
        ];
      }),
    ];
    name = "customers";
  } else if (kind === "mrp-log") {
    const changes = await db.mrpChange.findMany({
      where: mrpLogWhere(mrpLogFilters(sp)),
      orderBy: { createdAt: "desc" },
      take: 5000,
      include: { customer: { select: { companyName: true } }, order: { select: { number: true } } },
    });
    rows = [
      ["Date", "Partner", "Fruit", "Pouch", "Weight (g)", "Old MRP (Rs)", "New MRP (Rs)", "Changed by", "Order"],
      ...changes.map((c) => [ymd(c.createdAt), c.customer.companyName, c.productName, c.pouchCode, c.fillGrams, c.oldPaise != null ? rupees(c.oldPaise) : "", rupees(c.newPaise), c.byName, c.order.number]),
    ];
    name = "mrp-log";
  } else if (kind === "sales-partners" || kind === "sales-lines" || kind === "outstanding") {
    const range = reportRange(sp);
    const r = await salesReport(range);
    if (kind === "sales-partners") {
      rows = [["Partner", "Pouches", "Value before GST (Rs)"], ...r.byCustomer.map((c) => [c.name, c.pcs, rupees(c.paise)])];
    } else if (kind === "sales-lines") {
      rows = [["Fruit and pouch", "Pouches", "Fruit (kg)", "Value before GST (Rs)"], ...r.byLine.map((l) => [l.key, l.pcs, l.kg.toFixed(2), rupees(l.paise)])];
    } else {
      rows = [["Order", "Partner", "Term", "Stage", "Due (Rs)"], ...r.owing.map((o) => [o.number, o.company, o.termName, STATUS_LABEL[o.status as Status], rupees(o.due)])];
    }
    name = kind === "outstanding" ? "payments-outstanding" : `${kind}-${range.fromStr}-to-${range.toStr}`;
  } else {
    return new NextResponse("Not found", { status: 404 });
  }

  return new NextResponse(csv(rows), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="snobite-${name}-${ymd(new Date())}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
