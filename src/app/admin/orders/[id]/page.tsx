import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArtworkBadge, ArtworkHistory, BillTo, ItemsTable, LatestArtwork, ShipTo, StageTracker, Timeline } from "@/components/orders/order-parts";
import { MrpEditor } from "@/components/orders/mrp-editor";
import { ReuploadArtwork } from "@/components/orders/reupload-artwork";
import { StatusPill } from "@/components/orders/status-pill";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import { Button } from "@/components/ui/button";
import { DateInput } from "@/components/ui/date-input";
import { Input, Label, Select, Textarea, todayIST } from "@/components/ui/inputs";
import { CardTitle, LeafCard } from "@/components/ui/leaf-card";
import { CheckCheck } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { formatDay } from "@/lib/dates";
import { formatCount, formatPaise } from "@/lib/format";
import { getOrderView } from "@/lib/order-view";
import { outstandingPaise } from "@/lib/orders";
import { lacksFssai } from "@/lib/onboarding";
import { getPartnerSetup } from "@/lib/partner-setup";
import { getSettings, listSetting } from "@/lib/settings";
import { canCancel, customerCanUpload, dispatchBlocker, isArtworkStage, MANUAL_NEXT, productionBlocker, STATUS_LABEL } from "@/lib/workflow";
import { advanceStatus, approveAllArtwork, cancelOrder, deleteTestOrder, dispatchOrder, recordPayment, reviewArtwork } from "../actions";

export const metadata: Metadata = { title: "Order" };

export default async function AdminOrderPage({ params }: PageProps<"/admin/orders/[id]">) {
  const [{ id }, me] = await Promise.all([params, getCurrentUser()]);
  const [order, settings, setup] = await Promise.all([getOrderView(id), getSettings(), getPartnerSetup()]);
  const paymentMethods = listSetting(settings.paymentMethods);
  if (!order) notFound();

  const facts = {
    termType: order.termType,
    advancePct: order.advancePct,
    totalPaise: order.totalPaise,
    paidPaise: order.money.paid,
    creditLimitPaise: order.customer.creditLimitPaise,
    otherOutstandingPaise: order.termType === "CREDIT" ? await outstandingPaise(order.customerId, order.id) : 0,
    fssaiHold: lacksFssai(order.customer) && setup.noFssai === "hold",
  };
  const next = MANUAL_NEXT[order.status];
  const cancelled = order.status === "CANCELLED";
  const pendingCount = cancelled ? 0 : order.items.filter((i) => i.artworks[0]?.status === "PENDING").length;
  const prodBlock = order.status === "APPROVED" ? productionBlocker(facts) : null;
  const dispBlock = order.status === "PACKED" ? dispatchBlocker(facts) : null;

  return (
    <div className="flex flex-col gap-6">
      <Link href={order.isTest ? "/admin/testing" : "/admin/orders"} className="text-sm text-ocean no-underline hover:underline">
        ← {order.isTest ? "Test orders" : "All orders"}
      </Link>
      {order.isTest ? (
        <LeafCard tone="pineapple" className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-[15px]">
            <b>Test order.</b> {order.customer.companyName} can&apos;t see it, no alerts are sent, and it isn&apos;t counted in the dashboard or reports. You can do the partner&apos;s part here too.
          </p>
          <form action={deleteTestOrder}>
            <input type="hidden" name="orderId" value={order.id} />
            <ConfirmSubmit variant="outline" confirmLabel="Yes, delete" question="Delete this test order?">
              Delete test order
            </ConfirmSubmit>
          </form>
        </LeafCard>
      ) : null}
      <div className="flex flex-wrap items-center gap-4">
        <h1 className="text-[27px] text-leaf">{order.number}</h1>
        <StatusPill status={order.status} className="text-sm" />
      </div>
      <p className="-mt-4 text-sm text-ink/70">
        <Link href={`/admin/customers/${order.customerId}`} className="text-ocean">
          {order.customer.companyName}
        </Link>{" "}
        · placed {formatDay(order.placedAt)}
      </p>
      <StageTracker status={order.status} bulk={order.type === "BULK"} />
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_400px]">
        <div className="flex min-w-0 flex-col gap-6">
          {pendingCount > 1 ? (
            <LeafCard tone="orange" className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-[15px]">
                <b>{pendingCount} labels</b> are waiting for your review. Check each one below, or approve them all at once.
              </p>
              <form action={approveAllArtwork}>
                <input type="hidden" name="orderId" value={order.id} />
                <Button type="submit">
                  <CheckCheck className="size-4" aria-hidden /> Approve all {pendingCount}
                </Button>
              </form>
            </LeafCard>
          ) : null}
          {order.items.filter((item) => item.unit === "pcs").map((item) => {
            const latest = item.artworks[0];
            const caption = `${item.productName} ${item.pouchCode} · ${item.fillGrams} g · ${formatCount(item.quantity)} pcs`;
            const back = { productName: item.productName, fillGrams: item.fillGrams, mrpPaise: item.mrpPaise };
            const uploadAsPartner = order.isTest && customerCanUpload(order.status, latest?.status ?? null);
            return (
              <LeafCard key={item.id} tone="white" className="flex flex-col gap-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <CardTitle>{caption}</CardTitle>
                  {cancelled ? null : latest ? <ArtworkBadge status={latest.status} /> : <span className="rounded-pill bg-pineapple px-3 py-0.5 text-xs">Waiting for the partner&apos;s label</span>}
                </div>
                <MrpEditor orderItemId={item.id} mrpPaise={item.mrpPaise} canEdit={isArtworkStage(order.status)} />
                {uploadAsPartner ? (
                  <ReuploadArtwork orderItemId={item.id} pouch={item.pouch} back={back} />
                ) : (
                  <LatestArtwork art={latest} pouch={item.pouch} back={back} caption={latest ? `Version ${latest.version} · ${latest.fileName}` : "no label yet"} />
                )}
                <div className="flex flex-col gap-5">
                  <div className="flex flex-col gap-4">
                    {latest?.status === "PENDING" && !cancelled ? (
                      <form action={reviewArtwork} className="flex flex-col gap-3 rounded-field bg-mint-soft p-4">
                        <input type="hidden" name="artworkId" value={latest.id} />
                        <p className="font-display text-lg text-ocean">Review version {latest.version}</p>
                        <a href={`/api/files/${latest.fileKey}`} target="_blank" rel="noreferrer" className="text-sm text-ocean underline">
                          Open the original file
                        </a>
                        <Textarea name="comment" placeholder="Comment for the partner (needed when asking for changes)" aria-label="Comment" />
                        <div className="flex flex-wrap gap-2">
                          <Button type="submit" name="decision" value="APPROVED">
                            Approve
                          </Button>
                          <Button type="submit" name="decision" value="CHANGES_REQUESTED" variant="outline">
                            Request changes
                          </Button>
                        </div>
                      </form>
                    ) : null}
                    <div>
                      <h3 className="mb-2 font-sans text-xs uppercase tracking-[1px] text-ink/70">Versions</h3>
                      <ArtworkHistory artworks={item.artworks} />
                    </div>
                  </div>
                </div>
              </LeafCard>
            );
          })}
          <LeafCard tone="white">
            {/* On a bulk order this is the only place that says what was ordered. */}
            <details open={order.type === "BULK"}>
              <summary className="cursor-pointer list-none">
                <span className="flex flex-wrap items-baseline justify-between gap-2">
                  <CardTitle>Price details</CardTitle>
                  <span className="text-sm text-ink/70">
                    Total <b className="text-leaf-deep">{formatPaise(order.totalPaise)}</b> · <span className="text-ocean underline">show breakdown</span>
                  </span>
                </span>
              </summary>
              <p className="mb-3 mt-2 text-xs text-ink/60">Rates copied onto the order when it was placed. Master changes don&apos;t affect them.</p>
              <ItemsTable items={order.items} subtotal={order.subtotalPaise} gst={order.gstEstimatePaise} total={order.totalPaise} />
            </details>
          </LeafCard>
        </div>
        <aside className="flex flex-col gap-6" aria-label="Next step, payments and delivery">
          {next && next !== "DISPATCHED" ? (
            <LeafCard tone="pineapple" className="flex flex-col gap-3">
              <div>
                <p className="font-display text-xl">Next: {STATUS_LABEL[next]}</p>
                {prodBlock ? <p className="text-sm text-danger">{prodBlock}</p> : null}
              </div>
              <form action={advanceStatus} className="flex w-full flex-col gap-3">
                <input type="hidden" name="orderId" value={order.id} />
                <input type="hidden" name="to" value={next} />
                <Input name="note" placeholder="Note (optional)" aria-label="Note" />
                {prodBlock ? (
                  <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" name="override" className="size-4 accent-leaf" /> Start anyway
                  </label>
                ) : null}
                <Button type="submit" className="w-fit">
                  Move to {STATUS_LABEL[next].toLowerCase()}
                </Button>
              </form>
            </LeafCard>
          ) : null}
          {order.status === "PACKED" ? (
            <LeafCard tone="pineapple">
              <CardTitle>Dispatch</CardTitle>
              {dispBlock ? <p className="text-sm text-danger">{dispBlock}</p> : null}
              <form action={dispatchOrder} className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-1">
                <input type="hidden" name="orderId" value={order.id} />
                <Label text="Courier">
                  <Input name="courier" required />
                </Label>
                <Label text="AWB">
                  <Input name="awb" />
                </Label>
                <Label text="Tracking link">
                  <Input name="trackingUrl" placeholder="https://" />
                </Label>
                <Label text="Dispatched on">
                  <DateInput name="dispatchedAt" defaultValue={todayIST()} className="w-full" />
                </Label>
                {dispBlock ? (
                  <label className="flex items-center gap-2 pb-2 text-sm">
                    <input type="checkbox" name="override" className="size-4 accent-leaf" /> Dispatch anyway
                  </label>
                ) : null}
                <Button type="submit" className="w-fit">
                  Mark dispatched
                </Button>
              </form>
            </LeafCard>
          ) : null}
          <LeafCard tone="mint">
            <CardTitle>Payments</CardTitle>
            <p className="mt-1 text-sm">{order.termName}</p>
            <dl className="mt-3 grid grid-cols-2 gap-1 text-sm">
              <dt>Order total</dt>
              <dd className="text-right">{formatPaise(order.totalPaise)}</dd>
              <dt>Received</dt>
              <dd className="text-right">{formatPaise(order.money.paid)}</dd>
              {order.termType !== "CREDIT" ? (
                <>
                  <dt>Advance outstanding</dt>
                  <dd className="text-right">{formatPaise(order.money.advanceOutstanding)}</dd>
                </>
              ) : (
                <>
                  <dt>Credit limit</dt>
                  <dd className="text-right">{order.customer.creditLimitPaise != null ? formatPaise(order.customer.creditLimitPaise) : "None set"}</dd>
                </>
              )}
              <dt>Balance</dt>
              <dd className="text-right">{formatPaise(order.money.balance)}</dd>
            </dl>
            <ul className="mt-3 flex flex-col gap-1 border-t border-ink/10 pt-2 text-xs">
              {order.payments.map((p) => (
                <li key={p.id}>
                  {formatDay(p.receivedAt)} · {p.method}
                  {p.reference ? ` (${p.reference})` : ""} · {formatPaise(p.amountPaise)}
                </li>
              ))}
            </ul>
            {!cancelled ? (
              <form action={recordPayment} className="mt-4 grid grid-cols-2 gap-2">
                <input type="hidden" name="orderId" value={order.id} />
                <Input name="amount" inputMode="decimal" placeholder="Amount ₹" aria-label="Amount" required />
                <DateInput name="receivedAt" defaultValue={todayIST()} aria-label="Received on" required />
                <Select name="method" aria-label="Method">
                  {paymentMethods.map((m) => (
                    <option key={m}>{m}</option>
                  ))}
                </Select>
                <Input name="reference" placeholder="UTR / reference" aria-label="Reference" />
                <Button type="submit" size="sm" className="col-span-2">
                  Record payment
                </Button>
              </form>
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
            {order.notes ? <p className="mt-3 rounded-field bg-mint-soft p-3 text-sm">Partner note: {order.notes}</p> : null}
            {order.dispatch ? (
              <p className="mt-3 text-sm">
                {order.dispatch.courier}
                {order.dispatch.awb ? ` · AWB ${order.dispatch.awb}` : ""} · {formatDay(order.dispatch.dispatchedAt)}
                {order.dispatch.trackingUrl ? (
                  <>
                    {" "}
                    ·{" "}
                    <a href={order.dispatch.trackingUrl} target="_blank" rel="noreferrer" className="text-ocean underline">
                      tracking
                    </a>
                  </>
                ) : null}
              </p>
            ) : null}
            <a href={`/api/tally/${order.id}`} className="mt-4 inline-block text-sm text-ocean underline">
              Download Tally vouchers (XML)
            </a>
            {me?.role === "ADMIN" && canCancel(order.status) ? (
              <details className="mt-4">
                <summary className="cursor-pointer text-sm text-danger">Cancel this order</summary>
                <form action={cancelOrder} className="mt-2 flex flex-col gap-2">
                  <input type="hidden" name="orderId" value={order.id} />
                  <Input name="reason" placeholder="Reason" aria-label="Reason" required />
                  <Button type="submit" size="sm" variant="outline" className="w-fit">
                    Cancel order
                  </Button>
                </form>
              </details>
            ) : null}
          </LeafCard>
          <LeafCard tone="white">
            <CardTitle>Activity</CardTitle>
            <div className="mt-3">
              <Timeline events={order.events} />
            </div>
          </LeafCard>
        </aside>
      </div>
    </div>
  );
}
