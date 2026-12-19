import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { DateInput } from "@/components/ui/date-input";
import { Label } from "@/components/ui/inputs";
import { CardTitle, LeafCard } from "@/components/ui/leaf-card";
import { PageHeader } from "@/components/ui/page-header";
import { Table, Td, Th } from "@/components/ui/table";
import { db } from "@/lib/db";
import { formatCount, formatRupees } from "@/lib/format";
import { monthStartIST } from "@/lib/metrics";
import { STATUS_LABEL, type Status } from "@/lib/workflow";

export const metadata: Metadata = { title: "Reports" };

const ymd = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(d);
const PENDING_PRODUCTION: Status[] = ["PLACED", "ARTWORK_REVIEW", "CHANGES_REQUESTED", "APPROVED", "IN_PRODUCTION"];

export default async function ReportsPage({ searchParams }: PageProps<"/admin/reports">) {
  const sp = await searchParams;
  const fromStr = typeof sp.from === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.from) ? sp.from : ymd(monthStartIST());
  const toStr = typeof sp.to === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.to) ? sp.to : ymd(new Date());
  const from = new Date(`${fromStr}T00:00:00+05:30`);
  const to = new Date(new Date(`${toStr}T00:00:00+05:30`).getTime() + 864e5);

  const [items, pending, unpaid] = await Promise.all([
    db.orderItem.findMany({
      where: { order: { placedAt: { gte: from, lt: to }, status: { not: "CANCELLED" } } },
      include: { order: { select: { customerId: true, customer: { select: { companyName: true } } } } },
    }),
    db.orderItem.findMany({ where: { order: { status: { in: PENDING_PRODUCTION } } } }),
    db.order.findMany({
      where: { status: { not: "CANCELLED" } },
      include: { customer: { select: { companyName: true } }, payments: { select: { amountPaise: true } } },
      orderBy: { placedAt: "asc" },
    }),
  ]);

  const byCustomer = new Map<string, { name: string; pcs: number; paise: number }>();
  const byProductPouch = new Map<string, { pcs: number; paise: number; kg: number }>();
  for (const i of items) {
    const c = byCustomer.get(i.order.customerId) ?? { name: i.order.customer.companyName, pcs: 0, paise: 0 };
    if (i.unit === "pcs") c.pcs += i.quantity;
    c.paise += i.lineTotalPaise;
    byCustomer.set(i.order.customerId, c);
    const k = `${i.productName} · ${i.pouchCode}`;
    const p = byProductPouch.get(k) ?? { pcs: 0, paise: 0, kg: 0 };
    if (i.unit === "pcs") p.pcs += i.quantity;
    p.paise += i.lineTotalPaise;
    p.kg += (i.quantity * i.fillGrams) / 1000;
    byProductPouch.set(k, p);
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
    .map((o) => ({ ...o, due: o.totalPaise - o.payments.reduce((s, p) => s + p.amountPaise, 0) }))
    .filter((o) => o.due > 0);
  const totalSales = [...byCustomer.values()].reduce((s, c) => s + c.paise, 0);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Reports" subtitle="Amounts are before GST." />
      <form className="flex flex-wrap items-end gap-3">
        <Label text="From">
          <DateInput name="from" defaultValue={fromStr} />
        </Label>
        <Label text="To">
          <DateInput name="to" defaultValue={toStr} />
        </Label>
        <Button type="submit" size="sm" variant="outline">
          Show
        </Button>
      </form>

      <div className="grid gap-6 xl:grid-cols-2">
        <LeafCard tone="white">
          <CardTitle>Sales by partner</CardTitle>
          <p className="text-sm text-ink/70">Total {formatRupees(totalSales)}</p>
          <Table className="mt-3">
            <thead>
              <tr>
                <Th>Partner</Th>
                <Th className="text-right">Pouches</Th>
                <Th className="text-right">Value</Th>
              </tr>
            </thead>
            <tbody>
              {[...byCustomer.entries()]
                .sort((a, b) => b[1].paise - a[1].paise)
                .map(([id, c]) => (
                  <tr key={id}>
                    <Td>
                      <Link href={`/admin/customers/${id}`} className="text-ocean no-underline">
                        {c.name}
                      </Link>
                    </Td>
                    <Td className="text-right">{c.pcs ? formatCount(c.pcs) : "–"}</Td>
                    <Td className="text-right">{formatRupees(c.paise)}</Td>
                  </tr>
                ))}
            </tbody>
          </Table>
        </LeafCard>
        <LeafCard tone="white">
          <CardTitle>Sales by fruit and pouch</CardTitle>
          <Table className="mt-3">
            <thead>
              <tr>
                <Th>Line</Th>
                <Th className="text-right">Pouches</Th>
                <Th className="text-right">Fruit</Th>
                <Th className="text-right">Value</Th>
              </tr>
            </thead>
            <tbody>
              {[...byProductPouch.entries()]
                .sort((a, b) => b[1].paise - a[1].paise)
                .map(([k, p]) => (
                  <tr key={k}>
                    <Td>{k}</Td>
                    <Td className="text-right">{p.pcs ? formatCount(p.pcs) : "–"}</Td>
                    <Td className="text-right">{p.kg.toFixed(1)} kg</Td>
                    <Td className="text-right">{formatRupees(p.paise)}</Td>
                  </tr>
                ))}
            </tbody>
          </Table>
        </LeafCard>
      </div>

      <LeafCard tone="mint">
        <CardTitle>Material needed for open orders</CardTitle>
        <p className="text-sm">Everything not yet packed, across all dates.</p>
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          {[
            { title: "Fruit", rows: [...fruitKg.entries()].map(([k, v]) => [k, `${v.toFixed(2)} kg`]) },
            { title: "Pouches", rows: [...pouches.entries()].map(([k, v]) => [k, formatCount(v)]) },
            { title: "Labels", rows: [...labels.entries()].map(([k, v]) => [k, formatCount(v)]) },
          ].map((g) => (
            <div key={g.title} className="rounded-field bg-white p-4">
              <h3 className="font-display text-lg text-ocean">{g.title}</h3>
              {g.rows.length ? (
                <ul className="mt-2 text-sm">
                  {g.rows.map(([k, v]) => (
                    <li key={k} className="flex justify-between border-b border-ink/5 py-1">
                      <span>{k}</span>
                      <b>{v}</b>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-sm text-ink/60">Nothing pending</p>
              )}
            </div>
          ))}
        </div>
      </LeafCard>

      <LeafCard tone="white">
        <CardTitle>Payments outstanding</CardTitle>
        <Table className="mt-3">
          <thead>
            <tr>
              <Th>Order</Th>
              <Th>Partner</Th>
              <Th>Term</Th>
              <Th>Stage</Th>
              <Th className="text-right">Due</Th>
            </tr>
          </thead>
          <tbody>
            {owing.map((o) => (
              <tr key={o.id}>
                <Td>
                  <Link href={`/admin/orders/${o.id}`} className="text-ocean no-underline">
                    {o.number}
                  </Link>
                </Td>
                <Td>{o.customer.companyName}</Td>
                <Td>{o.termName}</Td>
                <Td>{STATUS_LABEL[o.status as Status]}</Td>
                <Td className="text-right font-bold">{formatRupees(o.due)}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      </LeafCard>
    </div>
  );
}
