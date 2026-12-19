import type { Metadata } from "next";
import Link from "next/link";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DateInput } from "@/components/ui/date-input";
import { Label } from "@/components/ui/inputs";
import { CardTitle, LeafCard } from "@/components/ui/leaf-card";
import { PageHeader } from "@/components/ui/page-header";
import { Table, Td, Th } from "@/components/ui/table";
import { cn } from "@/lib/cn";
import { formatCount, formatRupees } from "@/lib/format";
import { monthlySales, quickRanges, reportRange, salesReport } from "@/lib/reports";
import { STATUS_LABEL, type Status } from "@/lib/workflow";

export const metadata: Metadata = { title: "Reports" };

function CsvLink({ href }: { href: string }) {
  return (
    <a href={href} className="inline-flex items-center gap-1 text-sm text-ocean">
      <Download className="size-4" aria-hidden /> CSV
    </a>
  );
}

export default async function ReportsPage({ searchParams }: PageProps<"/admin/reports">) {
  const sp = await searchParams;
  const range = reportRange(sp);
  const [r, months] = await Promise.all([salesReport(range), monthlySales()]);
  const quick = quickRanges();
  const rangeQuery = `from=${range.fromStr}&to=${range.toStr}`;
  const max = Math.max(...months.map((m) => m.paise), 1);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Reports" subtitle="Amounts are before GST." />

      <LeafCard tone="white">
        <CardTitle>Sales by month</CardTitle>
        <p className="text-sm text-ink/70">Last 12 months, by the date orders were placed. Point at a bar for the amount.</p>
        <div className="mt-6 flex h-52 items-end gap-[2px] border-b border-ink/20" role="img" aria-label="Bar chart of sales by month for the last 12 months. The table below has the numbers.">
          {months.map((m) => (
            <div key={m.key} className="group relative flex h-full flex-1 flex-col items-center justify-end">
              <span className="pointer-events-none absolute -top-2 z-10 hidden -translate-y-full whitespace-nowrap rounded-field bg-ink px-3 py-1 text-xs text-white group-hover:block">
                {m.label} {m.key.slice(0, 4)}: {formatRupees(m.paise)}
              </span>
              <span className="absolute inset-0" aria-hidden />
              <span
                className="w-full max-w-12 rounded-t-[4px] bg-ocean transition-opacity group-hover:opacity-80"
                style={{ height: m.paise ? `${Math.max(2, (m.paise / max) * 100)}%` : 0 }}
                aria-hidden
              />
            </div>
          ))}
        </div>
        <div className="mt-1 flex gap-[2px] text-center text-xs text-ink/70" aria-hidden>
          {months.map((m) => (
            <span key={m.key} className="flex-1">
              {m.label}
            </span>
          ))}
        </div>
        <details className="mt-3 text-sm">
          <summary className="cursor-pointer text-ocean">Show as a table</summary>
          <Table className="mt-2">
            <thead>
              <tr>
                <Th>Month</Th>
                <Th className="text-right">Sales</Th>
              </tr>
            </thead>
            <tbody>
              {months.map((m) => (
                <tr key={m.key}>
                  <Td>
                    {m.label} {m.key.slice(0, 4)}
                  </Td>
                  <Td className="text-right">{formatRupees(m.paise)}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </details>
      </LeafCard>

      <div className="flex flex-wrap items-end gap-3">
        <nav aria-label="Quick ranges" className="flex flex-wrap gap-2">
          {quick.map((q) => {
            const active = q.from === range.fromStr && q.to === range.toStr;
            return (
              <Link
                key={q.key}
                href={`/admin/reports?from=${q.from}&to=${q.to}`}
                aria-current={active ? "page" : undefined}
                className={cn("whitespace-nowrap rounded-pill px-4 py-2 text-[15px] no-underline", active ? "bg-ink text-white" : "bg-mint text-ink hover:bg-mint-strong/40")}
              >
                {q.label}
              </Link>
            );
          })}
        </nav>
        <form className="flex flex-wrap items-end gap-3">
          <Label text="From">
            <DateInput name="from" defaultValue={range.fromStr} />
          </Label>
          <Label text="To">
            <DateInput name="to" defaultValue={range.toStr} />
          </Label>
          <Button type="submit" size="sm" variant="outline">
            Show
          </Button>
        </form>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <LeafCard tone="white">
          <div className="flex items-start justify-between gap-3">
            <CardTitle>Sales by partner</CardTitle>
            <CsvLink href={`/api/admin/export/sales-partners?${rangeQuery}`} />
          </div>
          <p className="text-sm text-ink/70">Total {formatRupees(r.totalPaise)}</p>
          <Table className="mt-3">
            <thead>
              <tr>
                <Th>Partner</Th>
                <Th className="text-right">Pouches</Th>
                <Th className="text-right">Value</Th>
              </tr>
            </thead>
            <tbody>
              {r.byCustomer.map((c) => (
                <tr key={c.id}>
                  <Td>
                    <Link href={`/admin/customers/${c.id}`} className="text-ocean no-underline">
                      {c.name}
                    </Link>
                  </Td>
                  <Td className="text-right">{c.pcs ? formatCount(c.pcs) : "–"}</Td>
                  <Td className="text-right">{formatRupees(c.paise)}</Td>
                </tr>
              ))}
              {r.byCustomer.length === 0 ? (
                <tr>
                  <Td colSpan={3} className="text-ink/60">
                    No orders in these dates.
                  </Td>
                </tr>
              ) : null}
            </tbody>
          </Table>
        </LeafCard>
        <LeafCard tone="white">
          <div className="flex items-start justify-between gap-3">
            <CardTitle>Sales by fruit and pouch</CardTitle>
            <CsvLink href={`/api/admin/export/sales-lines?${rangeQuery}`} />
          </div>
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
              {r.byLine.map((p) => (
                <tr key={p.key}>
                  <Td>{p.key}</Td>
                  <Td className="text-right">{p.pcs ? formatCount(p.pcs) : "–"}</Td>
                  <Td className="text-right">{p.kg.toFixed(1)} kg</Td>
                  <Td className="text-right">{formatRupees(p.paise)}</Td>
                </tr>
              ))}
              {r.byLine.length === 0 ? (
                <tr>
                  <Td colSpan={4} className="text-ink/60">
                    No orders in these dates.
                  </Td>
                </tr>
              ) : null}
            </tbody>
          </Table>
        </LeafCard>
      </div>

      <LeafCard tone="mint">
        <CardTitle>Material needed for open orders</CardTitle>
        <p className="text-sm">Everything not yet packed, across all dates.</p>
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          {[
            { title: "Fruit", rows: [...r.fruitKg.entries()].map(([k, v]) => [k, `${v.toFixed(2)} kg`]) },
            { title: "Pouches", rows: [...r.pouches.entries()].map(([k, v]) => [k, formatCount(v)]) },
            { title: "Labels", rows: [...r.labels.entries()].map(([k, v]) => [k, formatCount(v)]) },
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
        <div className="flex items-start justify-between gap-3">
          <CardTitle>Payments outstanding</CardTitle>
          <CsvLink href="/api/admin/export/outstanding" />
        </div>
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
            {r.owing.map((o) => (
              <tr key={o.id}>
                <Td>
                  <Link href={`/admin/orders/${o.id}`} className="whitespace-nowrap text-ocean no-underline">
                    {o.number}
                  </Link>
                </Td>
                <Td>{o.company}</Td>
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
