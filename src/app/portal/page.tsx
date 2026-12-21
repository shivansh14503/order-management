import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Info } from "lucide-react";
import { Snowflake } from "@/components/brand/snowflake";
import { ProductPhoto } from "@/components/orders/product-photo";
import { StatusPill } from "@/components/orders/status-pill";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { LeafCard } from "@/components/ui/leaf-card";
import { Table, Td, Th } from "@/components/ui/table";
import { getCurrentUser } from "@/lib/auth";
import { cn } from "@/lib/cn";
import { formatDay } from "@/lib/dates";
import { db } from "@/lib/db";
import { formatPaise } from "@/lib/format";
import { itemsSummary } from "@/lib/order-view";
import { pastelStyle } from "@/lib/pastel";
import { advanceDuePaise, isArtworkStage, type Status } from "@/lib/workflow";

export const metadata: Metadata = { title: "My Orders" };

const FILTERS: { key: string; label: string; statuses?: Status[] }[] = [
  { key: "all", label: "All" },
  { key: "artwork", label: "Awaiting artwork", statuses: ["PLACED", "ARTWORK_REVIEW", "CHANGES_REQUESTED", "APPROVED"] },
  { key: "production", label: "In production", statuses: ["IN_PRODUCTION", "PACKED"] },
  { key: "dispatched", label: "Dispatched", statuses: ["DISPATCHED"] },
  { key: "delivered", label: "Delivered", statuses: ["DELIVERED"] },
];

export default async function PortalHome({ searchParams }: PageProps<"/portal">) {
  const [user, sp] = await Promise.all([getCurrentUser(), searchParams]);
  const customerId = user!.customer!.id;
  const company = user!.customer!.companyName;
  // Bulk customers never upload artwork, so drop the artwork filter and tile for them.
  const bulk = user!.customer!.type === "BULK";
  const filters = bulk ? FILTERS.filter((f) => f.key !== "artwork") : FILTERS;
  const filter = filters.find((f) => f.key === sp.f) ?? filters[0];

  const fruits = await db.product.findMany({
    where: { active: true, imageUrl: { not: null }, fills: { some: {} } },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: { id: true, name: true, pastel: true, imageUrl: true },
  });
  const orders = await db.order.findMany({
    where: { customerId },
    orderBy: { placedAt: "desc" },
    include: {
      items: { include: { artworks: { orderBy: { version: "desc" }, take: 1, include: { reviews: { orderBy: { createdAt: "desc" }, take: 1 } } } } },
      payments: { select: { amountPaise: true } },
    },
  });

  const open = orders.filter((o) => !["DELIVERED", "CANCELLED"].includes(o.status));
  const needsArtwork = open.filter(
    (o) => isArtworkStage(o.status as Status) && o.items.some((i) => i.unit === "pcs" && (!i.artworks[0] || i.artworks[0].status === "CHANGES_REQUESTED")),
  );
  const inProduction = open.filter((o) => o.status === "IN_PRODUCTION" || o.status === "PACKED");
  const advanceDue = open.reduce((s, o) => {
    const paid = o.payments.reduce((p, x) => p + x.amountPaise, 0);
    return s + Math.max(0, advanceDuePaise(o) - paid);
  }, 0);
  const changes = open.flatMap((o) =>
    o.items
      .filter((i) => i.artworks[0]?.status === "CHANGES_REQUESTED")
      .map((i) => ({ order: o, comment: i.artworks[0].reviews[0]?.comment, item: i })),
  );
  const shown = filter.statuses ? orders.filter((o) => filter.statuses!.includes(o.status as Status)) : orders;

  const tiles = [
    { eyebrow: "Active", label: "Open orders", value: String(open.length) },
    bulk
      ? { eyebrow: "Delivered", label: "Orders delivered", value: String(orders.filter((o) => o.status === "DELIVERED").length) }
      : { eyebrow: "Artwork", label: "Artwork needs you", value: String(needsArtwork.length) },
    { eyebrow: "Processing", label: "In production", value: String(inProduction.length) },
    { eyebrow: "Financial", label: "Advance due", value: formatPaise(advanceDue, { symbol: "Rs. " }) },
  ];

  return (
    <>
      <section className="bg-leaf text-white">
        <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-8 px-[15px] pb-28 pt-14 md:px-[50px]">
          <div className="flex flex-col gap-5">
            <h1 className="text-[27px] text-white">Hello, {company}…</h1>
            <p className="text-[17.5px]">Your crunchy creations, all in one place.</p>
            <ButtonLink href="/portal/orders/new" variant="on-color" className="w-fit">
              Start a new order
            </ButtonLink>
          </div>
          <Image
            src="/photos/freeze-dried-mix.jpg"
            alt="Freeze-dried fruit slices"
            width={260}
            height={260}
            priority
            className="leaf hidden size-[220px] object-cover md:block"
          />
        </div>
      </section>

      <div className="mx-auto -mt-16 flex max-w-[1200px] flex-col gap-10 px-[15px] pb-16 md:px-[50px]">
        <section aria-label="Your numbers" className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {tiles.map((t) => (
            <LeafCard key={t.label} tone="mint" className="flex flex-col gap-3 shadow-sm">
              <div className="flex items-center justify-between">
                <Snowflake className="size-8" />
                <span className="text-xs uppercase tracking-[1.3px]">{t.eyebrow}</span>
              </div>
              <span className="text-[15px]">{t.label}</span>
              <span className="font-display text-[30px] font-bold leading-none text-leaf-deep">{t.value}</span>
            </LeafCard>
          ))}
        </section>

        {fruits.length ? (
          <section aria-labelledby="fruits-heading" className="flex flex-col gap-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <h2 id="fruits-heading" className="text-[27px] text-leaf">
                Our Fruits
              </h2>
              <Link href="/portal/orders/new" className="text-sm text-ocean">
                Order now
              </Link>
            </div>
            <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
              {fruits.map((f) => (
                <li key={f.id}>
                  <Link href="/portal/orders/new" className="leaf flex flex-col items-center gap-2 overflow-hidden p-3 text-ink no-underline" style={pastelStyle(f.pastel)}>
                    <ProductPhoto src={f.imageUrl} name="" className="aspect-square w-full rounded-[14px]" />
                    <span className="font-display text-lg text-ocean">{f.name}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {changes.map((c) => (
          <div key={c.item.id} className="flex flex-wrap items-center justify-between gap-4 rounded-field border border-sun bg-pineapple/70 px-6 py-4">
            <p className="flex items-center gap-3 text-[15px]">
              <Info className="size-5 shrink-0 text-ocean" aria-hidden />
              Changes requested on {c.order.number} ({c.item.productName} {c.item.pouchCode}){c.comment ? `: ${c.comment}` : ""}
            </p>
            <ButtonLink href={`/portal/orders/${c.order.id}`} size="sm">
              Upload new version
            </ButtonLink>
          </div>
        ))}

        <section className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-[27px] text-leaf">Your Orders</h2>
            <nav className="flex flex-wrap gap-2" aria-label="Filter orders">
              {filters.map((f) => (
                <Link
                  key={f.key}
                  href={f.key === "all" ? "/portal" : `/portal?f=${f.key}`}
                  aria-current={f.key === filter.key ? "page" : undefined}
                  className={cn("rounded-pill px-4 py-1.5 text-sm no-underline", f.key === filter.key ? "bg-ink text-white" : "bg-mint")}
                >
                  {f.label}
                </Link>
              ))}
            </nav>
          </div>
          <LeafCard tone="white">
            {shown.length === 0 ? (
              <EmptyState title={orders.length ? "Nothing here" : "No orders yet"}>
                {orders.length ? "No orders in this stage." : "When you place an order, you'll follow its artwork, production and dispatch here."}
              </EmptyState>
            ) : (
              <Table>
                <thead>
                  <tr>
                    <Th>Order</Th>
                    <Th>Placed</Th>
                    <Th>Items</Th>
                    <Th>Total</Th>
                    <Th>Payment</Th>
                    <Th>Status</Th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((o) => {
                    const paid = o.payments.reduce((s, p) => s + p.amountPaise, 0);
                    const payState =
                      paid >= o.totalPaise ? "Paid" : paid > 0 ? `Paid ${Math.floor((paid / o.totalPaise) * 100)}%` : o.termType === "CREDIT" ? "On credit" : "Advance due";
                    return (
                      <tr key={o.id}>
                        <Td>
                          <Link href={`/portal/orders/${o.id}`} className="font-bold text-ocean no-underline hover:underline">
                            {o.number}
                          </Link>
                        </Td>
                        <Td>{formatDay(o.placedAt)}</Td>
                        <Td>{itemsSummary(o.items)}</Td>
                        <Td className="font-bold">{formatPaise(o.totalPaise, { symbol: "Rs. " })}</Td>
                        <Td>{payState}</Td>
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
        </section>
      </div>
    </>
  );
}
