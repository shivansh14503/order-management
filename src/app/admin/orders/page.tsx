import type { Metadata } from "next";
import Link from "next/link";
import { StatusPill } from "@/components/orders/status-pill";
import { EmptyState } from "@/components/ui/empty-state";
import { LeafCard } from "@/components/ui/leaf-card";
import { PageHeader } from "@/components/ui/page-header";
import { TabLinks } from "@/components/ui/tabs";
import { Table, Td, Th } from "@/components/ui/table";
import { cn } from "@/lib/cn";
import { formatDay } from "@/lib/dates";
import { db } from "@/lib/db";
import { formatPaise } from "@/lib/format";
import { itemsSummary } from "@/lib/order-view";
import { STATUSES, STATUS_LABEL, type Status } from "@/lib/workflow";

export const metadata: Metadata = { title: "Orders" };

const BOARD: Status[] = ["PLACED", "ARTWORK_REVIEW", "CHANGES_REQUESTED", "APPROVED", "IN_PRODUCTION", "PACKED", "DISPATCHED"];

export default async function OrdersPage({ searchParams }: PageProps<"/admin/orders">) {
  const sp = await searchParams;
  const view = sp.view === "board" ? "board" : "table";
  const status = STATUSES.includes(sp.status as Status) ? (sp.status as Status) : null;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";

  const orders = await db.order.findMany({
    where: {
      ...(status ? { status } : view === "board" ? { status: { in: BOARD } } : {}),
      ...(q ? { OR: [{ number: { contains: q, mode: "insensitive" } }, { customer: { companyName: { contains: q, mode: "insensitive" } } }, { brandName: { contains: q, mode: "insensitive" } }] } : {}),
    },
    orderBy: { placedAt: "desc" },
    take: 300,
    include: { customer: { select: { companyName: true } }, items: { select: { productName: true, pouchCode: true, quantity: true, unit: true } }, payments: { select: { amountPaise: true } } },
  });
  const counts = await db.order.groupBy({ by: ["status"], _count: true });
  const count = (s: Status) => counts.find((c) => c.status === s)?._count ?? 0;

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
      <form className="flex flex-wrap items-center gap-2" action="/admin/orders">
        <input type="hidden" name="view" value={view} />
        <input name="q" defaultValue={q} placeholder="Search order number, partner or brand" className="min-h-[40px] w-80 rounded-field border-[1.5px] border-ink/50 bg-white px-4 outline-none focus:shadow-focus" />
      </form>
      {view === "table" ? (
        <>
          <nav className="flex flex-wrap gap-2" aria-label="Filter by stage">
            <Link href="/admin/orders" className={cn("rounded-pill px-4 py-1.5 text-sm no-underline", !status ? "bg-ink text-white" : "bg-mint")}>
              All
            </Link>
            {STATUSES.map((s) => (
              <Link key={s} href={`/admin/orders?status=${s}`} className={cn("flex items-center gap-2 rounded-pill px-4 py-1.5 text-sm no-underline", status === s ? "bg-ink text-white" : "bg-mint")}>
                {STATUS_LABEL[s]} <span className="rounded-full bg-white px-1.5 text-xs text-ink">{count(s)}</span>
              </Link>
            ))}
          </nav>
          <LeafCard tone="white">
            {orders.length === 0 ? (
              <EmptyState title="No orders here" />
            ) : (
              <Table>
                <thead>
                  <tr>
                    <Th>Order</Th>
                    <Th>Partner</Th>
                    <Th>Items</Th>
                    <Th>Value</Th>
                    <Th>Paid</Th>
                    <Th>Placed</Th>
                    <Th>Stage</Th>
                  </tr>
                </thead>
                <tbody>
                  {orders.map((o) => {
                    const paid = o.payments.reduce((s, p) => s + p.amountPaise, 0);
                    return (
                      <tr key={o.id}>
                        <Td>
                          <Link href={`/admin/orders/${o.id}`} className="font-bold text-ocean no-underline hover:underline">
                            {o.number}
                          </Link>
                        </Td>
                        <Td>
                          {o.customer.companyName}
                          <span className="block text-xs text-ink/60">{o.brandName}</span>
                        </Td>
                        <Td>{itemsSummary(o.items)}</Td>
                        <Td>{formatPaise(o.totalPaise)}</Td>
                        <Td>{formatPaise(paid)}</Td>
                        <Td>{formatDay(o.placedAt)}</Td>
                        <Td>
                          <StatusPill status={o.status as Status} />
                        </Td>
                      </tr>
                    );
                  })}
                </tbody>
              </Table>
            )}
          </LeafCard>
        </>
      ) : (
        <div className="flex gap-4 overflow-x-auto pb-4">
          {BOARD.map((s) => {
            const col = orders.filter((o) => o.status === s);
            return (
              <section key={s} className="leaf flex w-64 shrink-0 flex-col gap-3 bg-mint p-4">
                <h2 className="flex items-center justify-between text-lg text-ocean">
                  {STATUS_LABEL[s]} <span className="rounded-full bg-white px-2 font-sans text-sm text-ink">{col.length}</span>
                </h2>
                {col.map((o) => (
                  <Link key={o.id} href={`/admin/orders/${o.id}`} className="rounded-[18px] bg-white p-3 text-sm no-underline shadow-sm hover:-translate-y-0.5 transition-transform">
                    <b className="text-ocean">{o.number}</b>
                    <span className="block">{o.customer.companyName}</span>
                    <span className="block text-xs text-ink/60">{itemsSummary(o.items)}</span>
                    <span className="mt-1 block text-xs">{formatPaise(o.totalPaise)}</span>
                  </Link>
                ))}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
