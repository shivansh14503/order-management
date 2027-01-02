import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Search } from "lucide-react";
import { StatusPill } from "@/components/orders/status-pill";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { CardTitle, LeafCard } from "@/components/ui/leaf-card";
import { PageHeader } from "@/components/ui/page-header";
import { phoneContains, searchText } from "@/lib/admin-queries";
import { formatShortDay } from "@/lib/dates";
import { db } from "@/lib/db";
import { formatRupees } from "@/lib/format";
import { MAX_TEXT } from "@/lib/limits";
import { SETUP_STATUS } from "@/lib/onboarding";

export const metadata: Metadata = { title: "Search" };

export default async function SearchPage({ searchParams }: PageProps<"/admin/search">) {
  const sp = await searchParams;
  const q = searchText(sp.q);

  const contains = { contains: q, mode: "insensitive" as const };
  const [orders, customers] = q
    ? await Promise.all([
        db.order.findMany({
          where: { isTest: false, OR: [{ number: contains }, { customer: { companyName: contains } }] },
          orderBy: { placedAt: "desc" },
          take: 20,
          include: { customer: { select: { companyName: true } } },
        }),
        db.customer.findMany({
          where: { OR: [{ companyName: contains }, { contactName: contains }, { email: contains }, ...phoneContains(q)] },
          orderBy: { companyName: "asc" },
          take: 20,
        }),
      ])
    : [[], []];

  // An exact order number goes straight to the order.
  const exact = orders.find((o) => o.number.toLowerCase() === q.toLowerCase());
  if (exact) redirect(`/admin/orders/${exact.id}`);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Search" subtitle="Orders and partners." />
      <form action="/admin/search" role="search" className="flex flex-wrap gap-2">
        <span className="relative">
          <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-ink/50" aria-hidden />
          <input
            name="q"
            defaultValue={q}
            maxLength={MAX_TEXT.medium}
            autoFocus={!q}
            placeholder="Order number or partner"
            aria-label="Search"
            className="min-h-[45px] w-80 max-w-full rounded-field border border-ink bg-white pl-10 pr-4 outline-none focus:shadow-focus"
          />
        </span>
        <Button type="submit" size="sm" variant="outline">
          Search
        </Button>
      </form>

      {q ? (
        orders.length + customers.length === 0 ? (
          <LeafCard tone="white">
            <EmptyState title={`Nothing matches “${q}”`}>Try part of an order number or a partner name.</EmptyState>
          </LeafCard>
        ) : (
          <div className="grid items-start gap-6 xl:grid-cols-2">
            <LeafCard tone="white">
              <CardTitle>Orders ({orders.length}{orders.length === 20 ? "+" : ""})</CardTitle>
              <ul className="mt-3 flex flex-col divide-y divide-ink/5">
                {orders.map((o) => (
                  <li key={o.id} className="relative flex flex-wrap items-center justify-between gap-2 py-3 hover:bg-mint-soft">
                    <span>
                      <Link href={`/admin/orders/${o.id}`} className="text-ocean no-underline after:absolute after:inset-0">
                        {o.number}
                      </Link>
                      <span className="block text-sm text-ink/70">
                        {o.customer.companyName} · {formatShortDay(o.placedAt)}
                      </span>
                    </span>
                    <span className="flex items-center gap-3">
                      <span className="text-sm">{formatRupees(o.totalPaise)}</span>
                      <StatusPill status={o.status} />
                    </span>
                  </li>
                ))}
                {orders.length === 0 ? <li className="py-3 text-sm text-ink/60">No orders match.</li> : null}
              </ul>
            </LeafCard>
            <LeafCard tone="white">
              <CardTitle>Partners ({customers.length}{customers.length === 20 ? "+" : ""})</CardTitle>
              <ul className="mt-3 flex flex-col divide-y divide-ink/5">
                {customers.map((c) => (
                  <li key={c.id} className="relative py-3 hover:bg-mint-soft">
                    <Link href={`/admin/customers/${c.id}`} className="font-bold text-ocean no-underline after:absolute after:inset-0">
                      {c.companyName || c.contactName || c.email}
                    </Link>
                    <span className="block text-sm text-ink/70">
                      {[c.contactName, c.email].filter(Boolean).join(" · ")}
                      {c.portalOpen ? (c.active ? "" : " · inactive") : ` · ${SETUP_STATUS[c.onboarding].label.toLowerCase()}`}
                    </span>
                  </li>
                ))}
                {customers.length === 0 ? <li className="py-3 text-sm text-ink/60">No partners match.</li> : null}
              </ul>
            </LeafCard>
          </div>
        )
      ) : null}
    </div>
  );
}
