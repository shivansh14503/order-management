import type { Metadata } from "next";
import Link from "next/link";
import { Search, X } from "lucide-react";
import { StatusPill } from "@/components/orders/status-pill";
import { AutoSubmitSelect } from "@/components/ui/auto-submit-select";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { LeafCard } from "@/components/ui/leaf-card";
import { PageHeader } from "@/components/ui/page-header";
import { TabLinks } from "@/components/ui/tabs";
import { Table, Td, Th } from "@/components/ui/table";
import { cn } from "@/lib/cn";
import { formatShortDay } from "@/lib/dates";
import { db } from "@/lib/db";
import { formatRupees } from "@/lib/format";
import { itemsSummary } from "@/lib/order-view";
import { ORDER_GROUPS, type OrderGroup } from "@/lib/order-groups";
import { orderFilters, ordersWhere } from "@/lib/admin-queries";
import { OrdersFrame } from "@/components/orders/orders-frame";
import { Download } from "lucide-react";
import { STATUSES, STATUS_LABEL, type Status } from "@/lib/workflow";

export const metadata: Metadata = { title: "Orders" };

const BOARD: Status[] = ["PLACED", "ARTWORK_REVIEW", "CHANGES_REQUESTED", "APPROVED", "IN_PRODUCTION", "PACKED", "DISPATCHED"];

export default async function OrdersPage({ searchParams }: PageProps<"/admin/orders">) {
  const sp = await searchParams;
  const view = sp.view === "board" ? "board" : "table";
  const filters = orderFilters(sp);
  const { status, group, q } = filters;

  const orders = await db.order.findMany({
    where: ordersWhere(filters, view === "board" ? BOARD : undefined),
    orderBy: { placedAt: "desc" },
    take: 300,
    include: { customer: { select: { companyName: true } }, items: { select: { productName: true, pouchCode: true, quantity: true, unit: true } }, payments: { select: { amountPaise: true } } },
  });
  const counts = await db.order.groupBy({ by: ["status"], _count: true });
  const count = (s: Status) => counts.find((c) => c.status === s)?._count ?? 0;
  const groupCount = (g: OrderGroup) => ORDER_GROUPS[g].statuses.reduce((n, s) => n + count(s), 0);
  const total = counts.reduce((n, c) => n + c._count, 0);

  const href = (params: Record<string, string | null>) => {
    const u = new URLSearchParams();
    for (const [k, v] of Object.entries({ q: q || null, ...params })) if (v) u.set(k, v);
    const qs = u.toString();
    return `/admin/orders${qs ? `?${qs}` : ""}`;
  };
  const exportQuery = new URLSearchParams(Object.entries({ q, group: group ?? "", status: status ?? "" }).filter(([, v]) => v)).toString();
  const quick: { key: OrderGroup | "all"; label: string; n: number; href: string; active: boolean }[] = [
    ...(Object.keys(ORDER_GROUPS) as OrderGroup[]).map((g) => ({ key: g, label: ORDER_GROUPS[g].label, n: groupCount(g), href: href({ group: g }), active: group === g })),
    { key: "all", label: "All", n: total, href: href({}), active: !group && !status },
  ];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Orders"
        actions={
          <TabLinks
            active={view}
            tabs={[
              { key: "table", label: "Table", href: "/admin/orders" },
              { key: "board", label: "Board", href: "/admin/orders?view=board" },
            ]}
          />
        }
      />
      {view === "table" ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <nav className="flex flex-wrap gap-2" aria-label="Quick filters">
              {quick.map((t) => (
                <Link
                  key={t.key}
                  href={t.href}
                  aria-current={t.active ? "page" : undefined}
                  className={cn("flex items-center gap-2 whitespace-nowrap rounded-pill px-4 py-2 text-[15px] no-underline", t.active ? "bg-ink text-white" : "bg-mint text-ink hover:bg-mint-strong/40")}
                >
                  {t.label} <span className="rounded-full bg-white px-2 text-xs text-ink">{t.n}</span>
                </Link>
              ))}
            </nav>
            <form className="flex flex-wrap items-center gap-2" action="/admin/orders" role="search">
              {group ? <input type="hidden" name="group" value={group} /> : null}
              <span className="relative">
                <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-ink/50" aria-hidden />
                <input
                  name="q"
                  defaultValue={q}
                  placeholder="Search orders"
                  aria-label="Search orders"
                  className="min-h-[45px] w-64 rounded-field border border-ink bg-white pl-10 pr-10 outline-none focus:shadow-focus"
                />
                {q ? (
                  <Link href={href({ q: null, group, status })} aria-label="Clear search" className="absolute right-2 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-full text-ink/60 hover:bg-mint">
                    <X className="size-4" aria-hidden />
                  </Link>
                ) : null}
              </span>
              <AutoSubmitSelect name="status" defaultValue={status ?? ""} aria-label="Stage" className="w-52">
                <option value="">Any stage</option>
                {STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {STATUS_LABEL[s]} ({count(s)})
                  </option>
                ))}
              </AutoSubmitSelect>
              <Button type="submit" size="sm" variant="outline">
                Search
              </Button>
            </form>
          </div>
          <OrdersFrame>
            <LeafCard tone="white" className="p-4 sm:p-6">
              {orders.length === 0 ? (
                <EmptyState title={q ? `No orders match “${q}”` : "No orders here"} />
              ) : (
                <>
                  <ul className="flex flex-col divide-y divide-ink/5 md:hidden" aria-label="Orders">
                    {orders.map((o) => {
                      const paid = o.payments.reduce((s, p) => s + p.amountPaise, 0);
                      const due = o.status === "CANCELLED" ? 0 : Math.max(0, o.totalPaise - paid);
                      return (
                        <li key={o.id} className="relative flex flex-col gap-1 py-3">
                          <span className="flex items-center justify-between gap-2">
                            <Link href={`/admin/orders/${o.id}`} className="font-bold text-ocean no-underline after:absolute after:inset-0">
                              {o.number}
                            </Link>
                            <StatusPill status={o.status as Status} />
                          </span>
                          <span className="text-[15px]">
                            {o.customer.companyName} <span className="text-xs text-ink/60">· {o.brandName}</span>
                          </span>
                          <span className="text-sm text-ink/70">{itemsSummary(o.items)}</span>
                          <span className="flex justify-between text-sm">
                            <span>
                              {formatRupees(o.totalPaise)} · {formatShortDay(o.placedAt)}
                            </span>
                            <span className={due ? "font-bold" : "text-ink/50"}>{due ? `${formatRupees(due)} due` : "Paid"}</span>
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                  <div className="hidden md:block">
                    <Table>
                      <thead>
                        <tr>
                          <Th>Order</Th>
                          <Th>Partner</Th>
                          <Th className="group-data-[hide-items]/cols:hidden">Items</Th>
                          <Th className="group-data-[hide-value]/cols:hidden text-right">Value</Th>
                          <Th className="group-data-[hide-due]/cols:hidden text-right">Due</Th>
                          <Th className="group-data-[hide-placed]/cols:hidden">Placed</Th>
                          <Th>Stage</Th>
                        </tr>
                      </thead>
                      <tbody>
                        {orders.map((o) => {
                          const paid = o.payments.reduce((s, p) => s + p.amountPaise, 0);
                          const due = o.status === "CANCELLED" ? 0 : Math.max(0, o.totalPaise - paid);
                          return (
                            <tr key={o.id} className="relative transition-colors hover:bg-mint-soft">
                              <Td className="whitespace-nowrap">
                                <Link href={`/admin/orders/${o.id}`} className="font-bold text-ocean no-underline after:absolute after:inset-0 hover:underline">
                                  {o.number}
                                </Link>
                              </Td>
                              <Td>
                                {o.customer.companyName}
                                <span className="group-data-[hide-brand]/cols:hidden block text-xs text-ink/60">{o.brandName}</span>
                              </Td>
                              <Td className="group-data-[hide-items]/cols:hidden text-sm">{itemsSummary(o.items)}</Td>
                              <Td className="group-data-[hide-value]/cols:hidden whitespace-nowrap text-right">{formatRupees(o.totalPaise)}</Td>
                              <Td className={cn("group-data-[hide-due]/cols:hidden whitespace-nowrap text-right", due ? "font-bold" : "text-ink/50")}>{due ? formatRupees(due) : "Paid"}</Td>
                              <Td className="group-data-[hide-placed]/cols:hidden whitespace-nowrap">{formatShortDay(o.placedAt)}</Td>
                              <Td>
                                <StatusPill status={o.status as Status} />
                              </Td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </Table>
                  </div>
                </>
              )}
            </LeafCard>
          </OrdersFrame>
          <p className="flex flex-wrap items-center gap-3 text-sm text-ink/70">
            {orders.length === 300 ? "Showing the latest 300. Search or filter to narrow it down." : `${orders.length} order${orders.length === 1 ? "" : "s"}`}
            <a href={`/api/admin/export/orders?${exportQuery}`} className="inline-flex items-center gap-1 text-ocean">
              <Download className="size-4" aria-hidden /> Download CSV
            </a>
          </p>
        </>
      ) : (
        <>
          <form className="flex flex-wrap items-center gap-2" action="/admin/orders" role="search">
            <input type="hidden" name="view" value="board" />
            <input name="q" defaultValue={q} placeholder="Search orders" aria-label="Search orders" className="min-h-[45px] w-64 rounded-field border border-ink bg-white px-4 outline-none focus:shadow-focus" />
            <Button type="submit" size="sm" variant="outline">
              Search
            </Button>
          </form>
        <div className="flex gap-4 overflow-x-auto pb-4">
          {BOARD.map((s) => {
            const col = orders.filter((o) => o.status === s);
            return (
              <section key={s} className="leaf flex w-64 shrink-0 flex-col gap-3 bg-mint p-4">
                <h2 className="flex items-center justify-between text-lg text-ocean">
                  {STATUS_LABEL[s]} <span className="rounded-full bg-white px-2 font-sans text-sm text-ink">{col.length}</span>
                </h2>
                {col.map((o) => (
                  <Link key={o.id} href={`/admin/orders/${o.id}`} className="rounded-field bg-white p-3 text-sm no-underline shadow-sm hover:-translate-y-0.5 transition-transform">
                    <b className="text-ocean">{o.number}</b>
                    <span className="block">{o.customer.companyName}</span>
                    <span className="block text-xs text-ink/60">{itemsSummary(o.items)}</span>
                    <span className="mt-1 block text-xs">{formatRupees(o.totalPaise)}</span>
                  </Link>
                ))}
              </section>
            );
          })}
        </div>
        </>
      )}
    </div>
  );
}
