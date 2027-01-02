import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArtworkBadge, ArtworkHistory, BillTo, ItemsTable, LatestArtwork, ShipTo, StageTracker, Timeline } from "@/components/orders/order-parts";
import { MrpEditor } from "@/components/orders/mrp-editor";
import { ReuploadArtwork } from "@/components/orders/reupload-artwork";
import { StatusPill } from "@/components/orders/status-pill";
import { Flash } from "@/components/ui/flash";
import { CardTitle, LeafCard } from "@/components/ui/leaf-card";
import { requirePartner } from "@/lib/auth";
import { formatDay } from "@/lib/dates";
import { formatCount, formatPaise } from "@/lib/format";
import { getOrderView } from "@/lib/order-view";
import { customerCanUpload, isArtworkStage } from "@/lib/workflow";

export const metadata: Metadata = { title: "Order" };

export default async function PortalOrderPage({ params, searchParams }: PageProps<"/portal/orders/[id]">) {
  const [{ id }, sp, user] = await Promise.all([params, searchParams, requirePartner()]);
  const order = await getOrderView(id, user.customer.id);
  if (!order) notFound();
  const cancelled = order.status === "CANCELLED";

  return (
    <div className="mx-auto flex max-w-[1200px] flex-col gap-6 px-[15px] py-10 md:px-[50px]">
      <Link href="/portal" className="text-sm text-ocean no-underline hover:underline">
        ← My orders
      </Link>
      <div className="flex flex-wrap items-center gap-4">
        <h1 className="text-[27px] text-leaf">{order.number}</h1>
        <StatusPill status={order.status} className="text-sm" />
      </div>
      <p className="-mt-4 text-sm text-ink/70">
        Placed {formatDay(order.placedAt)}
      </p>
      <Flash ok={sp.ok} error={sp.error} />
      <StageTracker status={order.status} bulk={order.type === "BULK"} />

      {order.items.filter((item) => item.unit === "pcs").map((item) => {
        const latest = item.artworks[0];
        const canUpload = customerCanUpload(order.status, latest?.status ?? null);
        const back = { productName: item.productName, fillGrams: item.fillGrams, mrpPaise: item.mrpPaise };
        const lastComment = latest?.reviews.at(-1)?.comment;
        const caption = `${item.productName} ${item.pouchCode} · ${item.fillGrams} g · ${formatCount(item.quantity)} pcs`;
        return (
          <LeafCard key={item.id} tone="white" className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <CardTitle>{caption}</CardTitle>
              {cancelled ? null : latest ? <ArtworkBadge status={latest.status} /> : <span className="rounded-pill bg-pineapple px-3 py-0.5 text-xs">Label needed</span>}
            </div>
            {latest?.status === "CHANGES_REQUESTED" && lastComment && !cancelled ? (
              <p className="rounded-field bg-pineapple px-5 py-3 text-[15px]">
                <b>Changes requested:</b> {lastComment}
              </p>
            ) : null}
            <MrpEditor orderItemId={item.id} mrpPaise={item.mrpPaise} canEdit={isArtworkStage(order.status)} />
            {canUpload ? (
              <ReuploadArtwork orderItemId={item.id} pouch={item.pouch} back={back} />
            ) : (
              <div className="flex flex-col gap-5">
                <LatestArtwork art={latest} pouch={item.pouch} back={back} caption={latest ? `Version ${latest.version}` : "no label yet"} />
                <div>
                  <h3 className="mb-2 font-sans text-xs uppercase tracking-[1px] text-ink/70">Artwork versions</h3>
                  <ArtworkHistory artworks={item.artworks} />
                </div>
              </div>
            )}
            {canUpload && item.artworks.length ? (
              <details>
                <summary className="cursor-pointer text-sm text-ocean">Earlier versions</summary>
                <div className="mt-2">
                  <ArtworkHistory artworks={item.artworks} />
                </div>
              </details>
            ) : null}
          </LeafCard>
        );
      })}

      <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
        <LeafCard tone="white">
          <CardTitle>Price breakdown</CardTitle>
          <p className="mb-3 text-xs text-ink/60">Rates are fixed at the time you ordered.</p>
          <ItemsTable items={order.items} subtotal={order.subtotalPaise} gst={order.gstEstimatePaise} total={order.totalPaise} />
        </LeafCard>
        <div className="flex min-w-0 flex-col gap-6">
          <LeafCard tone="mint">
            <CardTitle>Payment</CardTitle>
            <p className="mt-2 text-sm">{order.termName}</p>
            <dl className="mt-3 grid grid-cols-2 gap-1 text-sm">
              <dt>Paid</dt>
              <dd className="text-right">{formatPaise(order.money.paid)}</dd>
              {order.termType !== "CREDIT" ? (
                <>
                  <dt>Advance due</dt>
                  <dd className="text-right">{formatPaise(order.money.advanceOutstanding)}</dd>
                </>
              ) : null}
              <dt>Balance</dt>
              <dd className="text-right">{formatPaise(order.money.balance)}</dd>
            </dl>
            {order.payments.length ? (
              <ul className="mt-3 border-t border-ink/10 pt-2 text-xs">
                {order.payments.map((p) => (
                  <li key={p.id}>
                    {formatDay(p.receivedAt)} · {p.method} · {formatPaise(p.amountPaise)}
                  </li>
                ))}
              </ul>
            ) : null}
          </LeafCard>
          <LeafCard tone="white">
            <CardTitle>Delivery</CardTitle>
            <div className="mt-2 text-sm">
              <ShipTo value={order.shipTo} />
            </div>
            {order.billTo ? (
              <div className="mt-3 border-t border-ink/10 pt-3 text-sm">
                <p className="mb-1 text-xs uppercase tracking-[1px] text-ink/60">Bill to</p>
                <BillTo value={order.billTo} />
              </div>
            ) : null}
            {order.dispatch ? (
              <p className="mt-3 rounded-field bg-mint-soft p-3 text-sm">
                Dispatched {formatDay(order.dispatch.dispatchedAt)} with {order.dispatch.courier}
                {order.dispatch.awb ? `, AWB ${order.dispatch.awb}` : ""}.
                {order.dispatch.trackingUrl ? (
                  <>
                    {" "}
                    <a href={order.dispatch.trackingUrl} target="_blank" rel="noreferrer" className="text-ocean underline">
                      Track it
                    </a>
                  </>
                ) : null}
              </p>
            ) : null}
          </LeafCard>
          <LeafCard tone="white">
            <CardTitle>Activity</CardTitle>
            <div className="mt-3">
              <Timeline events={order.events} />
            </div>
          </LeafCard>
        </div>
      </div>
    </div>
  );
}
