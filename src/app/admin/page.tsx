import type { Metadata } from "next";
import Link from "next/link";
import { Palette, ShoppingCart, Truck, Wallet } from "lucide-react";
import { StatusPill } from "@/components/orders/status-pill";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { KpiTile } from "@/components/ui/kpi-tile";
import { CardTitle, LeafCard } from "@/components/ui/leaf-card";
import { PageHeader } from "@/components/ui/page-header";
import { Table, Td, Th } from "@/components/ui/table";
import { getCurrentUser } from "@/lib/auth";
import { cn } from "@/lib/cn";
import { formatDay, greetingFor } from "@/lib/dates";
import { formatCount, formatRupees } from "@/lib/format";
import { getSettings } from "@/lib/settings";
import { DASHBOARD_PERIODS, dashboardData, isDashboardPeriod, type DashboardPeriod } from "@/lib/metrics";
import { itemsSummary } from "@/lib/order-view";
import { STATUSES, STATUS_LABEL, type Status } from "@/lib/workflow";

export const metadata: Metadata = { title: "Dashboard" };

const ACTION_TONE = { review: "bg-orange", payment: "bg-strawberry", dispatch: "bg-ocean/15", start: "bg-mint" };

export default async function AdminDashboard({ searchParams }: PageProps<"/admin">) {
  const sp = await searchParams;
  const period: DashboardPeriod = isDashboardPeriod(sp.period) ? sp.period : "month";
  const periodLabel = DASHBOARD_PERIODS[period];
  const user = (await getCurrentUser())!;
  const now = new Date();
  const [d, settings] = await Promise.all([dashboardData(period), getSettings()]);
  // "SnoBite Admin" should not be greeted as "SnoBite": use the whole name when
  // the first word is just the company name.
  const firstWord = user.name.trim().split(/\s+/)[0] ?? "";
  const greetName = firstWord.toLowerCase() === settings.companyName.trim().toLowerCase() ? user.name : firstWord;

  return (
    <div className="flex flex-col gap-8">
      <PageHeader title={`${greetingFor(now)}, ${greetName}`} subtitle={formatDay(now)} actions={<ButtonLink href="/admin/orders?view=board">Order board</ButtonLink>} />

      <nav aria-label="Period" className="-mb-2 flex flex-wrap gap-2">
        {(Object.keys(DASHBOARD_PERIODS) as DashboardPeriod[]).map((k) => (
          <Link
            key={k}
            href={k === "month" ? "/admin" : `/admin?period=${k}`}
            aria-current={k === period ? "page" : undefined}
            className={cn("whitespace-nowrap rounded-pill px-4 py-1.5 text-sm no-underline", k === period ? "bg-ink text-white" : "bg-mint text-ink hover:bg-mint-strong/40")}
          >
            {DASHBOARD_PERIODS[k]}
          </Link>
        ))}
      </nav>

      <section aria-label="Key numbers" className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
        <KpiTile tone="pineapple" label={`Orders · ${periodLabel}`} value={d.monthCount} icon={<ShoppingCart />} />
        <KpiTile tone="orange" label="Artwork waiting for review" value={d.reviewCount} note={d.reviewCount ? "Needs attention" : "Nothing waiting"} icon={<Palette />} />
        <KpiTile tone="strawberry" label="Payments due" value={formatRupees(d.duePaise)} note={`${d.dueAccounts} account${d.dueAccounts === 1 ? "" : "s"}`} icon={<Wallet />} />
        <KpiTile tone="kiwi" label="Pouches shipped" value={formatCount(d.shippedPouches)} note={periodLabel} icon={<Truck />} />
      </section>

      <div className="grid gap-6 xl:grid-cols-[2fr_1fr]">
        <div className="flex min-w-0 flex-col gap-6">
          <LeafCard tone="white">
            <CardTitle>Orders by stage</CardTitle>
            <ul className="mt-4 flex flex-wrap gap-3">
              {STATUSES.filter((s) => s !== "CANCELLED").map((s) => (
                <li key={s}>
                  <Link href={`/admin/orders?status=${s}`} className="flex items-center gap-3 rounded-pill bg-mint px-4 py-2 text-sm no-underline">
                    {STATUS_LABEL[s]}
                    <span className="grid size-6 place-items-center rounded-full bg-white text-xs font-bold">{d.byStatus[s] ?? 0}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </LeafCard>
          <LeafCard tone="white">
            <div className="flex items-center justify-between">
              <CardTitle>Recent orders</CardTitle>
              <Link href="/admin/orders" className="text-sm text-ocean">
                View all orders
              </Link>
            </div>
            {d.recent.length === 0 ? (
              <EmptyState title="No orders yet">Partner orders will show up here.</EmptyState>
            ) : (
              <Table className="mt-3">
                <thead>
                  <tr>
                    <Th>Order</Th>
                    <Th>Partner</Th>
                    <Th>Items</Th>
                    <Th>Value</Th>
                    <Th>Stage</Th>
                  </tr>
                </thead>
                <tbody>
                  {d.recent.map((o) => (
                    <tr key={o.id}>
                      <Td className="whitespace-nowrap">
                        <Link href={`/admin/orders/${o.id}`} className="text-ocean no-underline hover:underline">
                          {o.number}
                        </Link>
                      </Td>
                      <Td>{o.customer.companyName}</Td>
                      <Td>{itemsSummary(o.items)}</Td>
                      <Td className="whitespace-nowrap">{formatRupees(o.totalPaise)}</Td>
                      <Td>
                        <StatusPill status={o.status as Status} />
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )}
          </LeafCard>
        </div>
        <div className="flex min-w-0 flex-col gap-6">
          <LeafCard tone="white">
            <CardTitle>Needs your action</CardTitle>
            {d.actions.length === 0 && !d.failedAlerts ? (
              <EmptyState title="All caught up" />
            ) : (
              <ul className="mt-3 flex flex-col gap-2">
                {d.failedAlerts ? (
                  <li>
                    <Link href="/admin/integrations?tab=log" className="block rounded-field bg-strawberry p-3 text-sm no-underline">
                      <b>{d.failedAlerts} alert{d.failedAlerts === 1 ? "" : "s"} failed</b> in the last 7 days
                    </Link>
                  </li>
                ) : null}
                {d.actions.slice(0, 8).map((a) => (
                  <li key={`${a.orderId}-${a.kind}`}>
                    <Link href={`/admin/orders/${a.orderId}`} className={cn("block rounded-field p-3 text-sm no-underline", ACTION_TONE[a.kind])}>
                      <b>{a.text}</b>
                      <span className="block text-xs">
                        {a.number} · {a.company}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </LeafCard>
          <LeafCard tone="white">
            <CardTitle>Top partners · {periodLabel.toLowerCase()}</CardTitle>
            {d.topPartners.length ? (
              <ol className="mt-3 flex flex-col gap-2">
                {d.topPartners.map((p, i) => (
                  <li key={p.id} className="flex items-center justify-between gap-2 rounded-pill bg-mint-soft px-4 py-2 text-sm">
                    <span className="flex items-center gap-2">
                      <span className="grid size-6 place-items-center rounded-full bg-leaf text-xs text-white">{i + 1}</span>
                      <Link href={`/admin/customers/${p.id}`} className="no-underline">
                        {p.name}
                      </Link>
                    </span>
                    <b className="text-leaf-deep">{formatRupees(p.totalPaise)}</b>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="mt-2 text-sm text-ink/70">No orders in this period yet.</p>
            )}
          </LeafCard>
        </div>
      </div>
    </div>
  );
}
