import type { Metadata } from "next";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Pencil, X } from "lucide-react";
import { AddressForm } from "@/components/customers/address-form";
import { PartyFields } from "@/components/customers/party-fields";
import { CustomerFields } from "@/components/customers/customer-form";
import { FileLinks } from "@/components/onboarding/details";
import { Button, ButtonLink } from "@/components/ui/button";
import { DateInput } from "@/components/ui/date-input";
import { Input, Label, Select, todayIST } from "@/components/ui/inputs";
import { CardTitle, LeafCard } from "@/components/ui/leaf-card";
import { PageHeader } from "@/components/ui/page-header";
import { TabLinks } from "@/components/ui/tabs";
import { StatusPill } from "@/components/orders/status-pill";
import { Table, Td, Th } from "@/components/ui/table";
import { getCurrentUser } from "@/lib/auth";
import { formatDay, formatShortDay } from "@/lib/dates";
import { db } from "@/lib/db";
import { formatPaise, formatRupees } from "@/lib/format";
import { partyAddresses } from "@/lib/party";
import { rateAt } from "@/lib/rates";
import {
  addSpecialRate,
  createLogin,
  endSpecialRate,
  removeAddress,
  resetPassword,
  setLoginActive,
  updateCustomer,
  updateParties,
} from "../actions";

export const metadata: Metadata = { title: "Customer" };

const TABS = [
  { key: "overview", label: "Overview" },
  { key: "details", label: "Details" },
  { key: "access", label: "Logins" },
  { key: "addresses", label: "Addresses" },
  { key: "rates", label: "Special rates" },
] as const;
type TabKey = (typeof TABS)[number]["key"];

export default async function CustomerPage({ params, searchParams }: PageProps<"/admin/customers/[id]">) {
  const [{ id }, sp, me] = await Promise.all([params, searchParams, getCurrentUser()]);
  const isAdmin = me?.role === "ADMIN";
  const [c, terms, products] = await Promise.all([
    db.customer.findUnique({
      where: { id },
      include: {
        addresses: { orderBy: { createdAt: "asc" } },
        users: { orderBy: { createdAt: "asc" } },
        specialRates: { include: { product: true }, orderBy: [{ effectiveFrom: "desc" }, { createdAt: "desc" }] },
        orders: { where: { isTest: false }, orderBy: { placedAt: "desc" }, include: { payments: { select: { amountPaise: true } } } },
        paymentTerm: true,
        documents: { orderBy: { createdAt: "asc" } },
      },
    }),
    db.paymentTerm.findMany({ where: { OR: [{ active: true }, { customers: { some: { id } } }] }, orderBy: { name: "asc" } }),
    db.product.findMany({ orderBy: { name: "asc" } }),
  ]);
  if (!c) notFound();
  if (!c.portalOpen) redirect(`/admin/customers/${c.id}/setup`);
  const now = new Date();
  const tab = TABS.some((t) => t.key === sp.tab) ? (sp.tab as TabKey) : "overview";
  const live = c.orders.filter((o) => o.status !== "CANCELLED");
  const dueOf = (o: (typeof c.orders)[number]) => (o.status === "CANCELLED" ? 0 : Math.max(0, o.totalPaise - o.payments.reduce((s, p) => s + p.amountPaise, 0)));
  const totalValue = live.reduce((s, o) => s + o.totalPaise, 0);
  const totalDue = live.reduce((s, o) => s + dueOf(o), 0);
  const lastOrder = c.orders[0]?.placedAt;
  const { billing, shipping } = partyAddresses(c.addresses);
  // The key redraws the form with the saved values after a save.
  const parties = { billing, shipping, same: billing?.id === shipping?.id, key: JSON.stringify([billing, shipping]) };
  // Of a product's rates in date, the one that started last is used.
  const inDate = c.specialRates.filter((r) => !r.effectiveTo || r.effectiveTo > now);
  const liveRates = new Set(products.map((p) => rateAt(inDate.filter((r) => r.productId === p.id), now)?.id));
  const otherAddresses = c.addresses.filter((a) => a.id !== billing?.id && a.id !== shipping?.id);
  const tabField = <input type="hidden" name="tab" value={tab} />;

  return (
    <div className="flex flex-col gap-6">
      <Link href="/admin/customers" className="text-sm text-ocean no-underline hover:underline">
        ← All customers
      </Link>
      <PageHeader title={c.companyName} subtitle={`${c.paymentTerm?.name ?? "Default payment term"}${c.active ? "" : " · inactive"}`} />
      {c.onboarding === "APPROVED" ? null : (
        <LeafCard tone="orange" className="flex flex-wrap items-center justify-between gap-3 py-4">
          <p className="text-[15px]">
            <b>{c.onboarding === "SENT" ? "Their details are waiting to be checked." : "You asked them for a fix."}</b> They can already order.
          </p>
          <ButtonLink href={`/admin/customers/${c.id}/setup`} size="sm" className="min-h-11">
            {c.onboarding === "SENT" ? "Check" : "See it"}
          </ButtonLink>
        </LeafCard>
      )}
      <section aria-label="Summary" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: "Orders", value: String(live.length), tone: "bg-pineapple" },
          { label: "Total value", value: formatRupees(totalValue), tone: "bg-kiwi" },
          { label: "Amount due", value: formatRupees(totalDue), tone: totalDue ? "bg-strawberry" : "bg-mint" },
          { label: "Last order", value: lastOrder ? formatShortDay(lastOrder) : "None yet", tone: "bg-orange" },
        ].map((t) => (
          <div key={t.label} className={`leaf flex flex-col gap-1 px-5 py-4 ${t.tone}`}>
            <span className="text-xs uppercase tracking-[1.3px] text-ink/80">{t.label}</span>
            <span className="font-display text-[24px] leading-tight">{t.value}</span>
          </div>
        ))}
      </section>
      <TabLinks tabs={TABS.map((t) => ({ ...t, href: `/admin/customers/${c.id}${t.key === "overview" ? "" : `?tab=${t.key}`}` }))} active={tab} />
      {tab === "overview" ? (
        <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <LeafCard tone="white">
            <CardTitle>Orders{c.orders.length > 20 ? " (latest 20)" : ""}</CardTitle>
            {c.orders.length ? (
              <Table className="mt-3">
                <thead>
                  <tr>
                    <Th>Order</Th>
                    <Th>Placed</Th>
                    <Th className="text-right">Total</Th>
                    <Th className="text-right">Due</Th>
                    <Th>Status</Th>
                  </tr>
                </thead>
                <tbody>
                  {c.orders.slice(0, 20).map((o) => (
                    <tr key={o.id}>
                      <Td>
                        <Link href={`/admin/orders/${o.id}`} className="whitespace-nowrap text-ocean no-underline hover:underline">
                          {o.number}
                        </Link>
                      </Td>
                      <Td className="whitespace-nowrap">{formatShortDay(o.placedAt)}</Td>
                      <Td className="whitespace-nowrap text-right">{formatRupees(o.totalPaise)}</Td>
                      <Td className={`whitespace-nowrap text-right ${dueOf(o) ? "text-ink" : "text-ink/50"}`}>{dueOf(o) ? formatRupees(dueOf(o)) : "–"}</Td>
                      <Td>
                        <StatusPill status={o.status} />
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            ) : (
              <p className="mt-2 text-sm text-ink/70">No orders yet.</p>
            )}
          </LeafCard>
          <LeafCard tone="mint">
            <div className="flex items-start justify-between gap-3">
              <CardTitle>Contact and terms</CardTitle>
              <ButtonLink href={`/admin/customers/${c.id}?tab=details`} size="sm" variant="outline">
                <Pencil className="size-3" aria-hidden /> Edit
              </ButtonLink>
            </div>
            <dl className="mt-3 grid gap-x-6 gap-y-2 text-[15px] sm:grid-cols-[auto_1fr]">
              <dt className="text-ink/60">Contact</dt>
              <dd>{c.contactName ?? "–"}</dd>
              <dt className="text-ink/60">Email</dt>
              <dd className="break-all">{c.email ?? "–"}</dd>
              <dt className="text-ink/60">Phone</dt>
              <dd>
                {c.phone ?? "–"}
                {c.phone && c.whatsappOptIn ? <span className="ml-2 text-xs text-leaf-deep">WhatsApp alerts on</span> : null}
              </dd>
              <dt className="text-ink/60">GSTIN</dt>
              <dd>{c.gstin ?? "–"}</dd>
              {c.pan ? (
                <>
                  <dt className="text-ink/60">PAN</dt>
                  <dd>{c.pan}</dd>
                </>
              ) : null}
              <dt className="text-ink/60">FSSAI</dt>
              <dd>
                {c.fssaiNumber ?? (c.hasFssai === false ? <span className="text-danger">Not yet</span> : "–")}
                {c.fssaiValidUntil ? <span className={`block text-xs ${c.fssaiValidUntil < now ? "text-danger" : "text-ink/60"}`}>Valid until {formatShortDay(c.fssaiValidUntil)}</span> : null}
              </dd>
              <dt className="text-ink/60">Type</dt>
              <dd>{c.type === "BULK" ? "Bulk" : "White label"}</dd>
              <dt className="text-ink/60">Payment term</dt>
              <dd>{c.paymentTerm?.name ?? "Default"}</dd>
              {c.creditLimitPaise != null ? (
                <>
                  <dt className="text-ink/60">Credit limit</dt>
                  <dd>{formatRupees(c.creditLimitPaise)}</dd>
                </>
              ) : null}
              <dt className="text-ink/60">Logins</dt>
              <dd>
                {c.users.length ? (
                  c.users.length
                ) : (
                  <Link href={`/admin/customers/${c.id}?tab=access`} className="text-danger">
                    None yet. Create one
                  </Link>
                )}
              </dd>
            </dl>
            {c.notes ? <p className="mt-3 rounded-field bg-white p-3 text-sm">{c.notes}</p> : null}
            {c.documents.length ? (
              <div className="mt-4 rounded-field bg-white p-4">
                <p className="mb-1 font-display text-base">Documents</p>
                <FileLinks files={c.documents} />
              </div>
            ) : null}
          </LeafCard>
        </div>
      ) : null}
      {tab === "details" ? (
        <>
      <LeafCard tone="white">
        <CardTitle>Business details</CardTitle>
        <form action={updateCustomer} className="mt-4 flex flex-col gap-4">
          {tabField}
          <input type="hidden" name="id" value={c.id} />
          <CustomerFields terms={terms} v={c} />
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="active" defaultChecked={c.active} className="size-4 accent-leaf" /> Active (inactive customers can&apos;t log in)
          </label>
          <Button type="submit" className="w-fit">
            Save details
          </Button>
        </form>
      </LeafCard>
        </>
      ) : null}
      {tab === "access" ? (
        <>
      <div className="grid gap-6 xl:grid-cols-2">
        <LeafCard tone="white">
          <CardTitle>Logins</CardTitle>
          <ul className="mt-3 flex flex-col gap-3">
            {c.users.map((u) => (
              <li key={u.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-ink/5 pb-3">
                <span>
                  <span className="font-bold">{u.name}</span> <span className="text-sm text-ink/70">{u.email}</span>
                  <span className="block text-xs text-ink/60">
                    {u.active ? "Active" : "Switched off"} · last login {u.lastLoginAt ? formatDay(u.lastLoginAt) : "never"}
                  </span>
                </span>
                {isAdmin ? (
                  <span className="flex flex-wrap items-center gap-2">
                    <form action={setLoginActive}>
                      {tabField}
                      <input type="hidden" name="id" value={u.id} />
                      <input type="hidden" name="customerId" value={c.id} />
                      <input type="hidden" name="active" value={String(!u.active)} />
                      {u.active ? (
                        <ConfirmSubmit confirmLabel="Yes, switch off" question="They won't be able to log in.">
                          Switch off
                        </ConfirmSubmit>
                      ) : (
                        <Button type="submit" size="sm" variant="ghost">
                          Switch on
                        </Button>
                      )}
                    </form>
                    <details>
                      <summary className="cursor-pointer text-sm text-ocean">New password</summary>
                      <form action={resetPassword} className="mt-2 flex gap-2">
                        {tabField}
                        <input type="hidden" name="id" value={u.id} />
                        <input type="hidden" name="customerId" value={c.id} />
                        <Input name="password" type="text" minLength={10} placeholder="10+ characters" aria-label="New password" required />
                        <Button type="submit" size="sm">
                          Set
                        </Button>
                      </form>
                    </details>
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
          {isAdmin ? (
            <form action={createLogin} className="mt-4 grid gap-2 sm:grid-cols-2">
              {tabField}
              <input type="hidden" name="customerId" value={c.id} />
              <Input name="name" placeholder="Name" aria-label="Name" required />
              <Input name="email" type="email" placeholder="Email" aria-label="Email" required />
              <Input name="password" type="text" minLength={10} placeholder="Password (10+ characters)" aria-label="Password" required />
              <Button type="submit" size="sm">
                Create login
              </Button>
            </form>
          ) : null}
        </LeafCard>
      </div>
        </>
      ) : null}
      {tab === "addresses" ? (
        <>
      <LeafCard tone="white">
        <CardTitle>Bill to and ship to</CardTitle>
        <p className="mt-1 text-sm text-ink/70">Filled in for the partner at checkout. They can still change them for one order.</p>
        <form action={updateParties} className="mt-4 flex flex-col gap-4">
          {tabField}
          <input type="hidden" name="customerId" value={c.id} />
          <PartyFields key={parties.key} billing={parties.billing} shipping={parties.shipping} same={parties.same} />
          <Button type="submit" className="w-fit">
            Save bill to and ship to
          </Button>
        </form>
      </LeafCard>
      <LeafCard tone="white">
        <CardTitle>Other delivery addresses</CardTitle>
        <p className="mt-1 text-sm text-ink/70">Partners can pick one of these at checkout instead.</p>
        <ul className="mt-3 grid gap-3 md:grid-cols-2">
          {otherAddresses.map((a) => (
            <li key={a.id} className="leaf flex justify-between gap-3 bg-mint-soft p-4 text-sm">
              <span>
                <span className="font-bold">{a.label}</span>
                <span className="block">
                  {a.line1}
                  {a.line2 ? `, ${a.line2}` : ""}, {a.city}, {a.state} {a.pincode}
                </span>
                {a.phone ? <span className="block text-ink/70">{a.phone}</span> : null}
              </span>
              <form action={removeAddress}>
                {tabField}
                <input type="hidden" name="id" value={a.id} />
                <input type="hidden" name="customerId" value={c.id} />
                <ConfirmSubmit plain confirmLabel="Remove address" aria-label="Remove address" className="grid size-7 place-items-center rounded-full hover:bg-mint">
                  <X className="size-4" />
                </ConfirmSubmit>
              </form>
            </li>
          ))}
        </ul>
        <AddressForm customerId={c.id} tab={tab} />
      </LeafCard>
        </>
      ) : null}
      {tab === "rates" ? (
        <>
      <LeafCard tone="white">
        <CardTitle>Special rates</CardTitle>
        <p className="mt-1 text-sm text-ink/70">A special rate per kg replaces the standard rate for this customer while it is in date.</p>
        {c.specialRates.length ? (
          <Table className="mt-3">
            <thead>
              <tr>
                <Th>Product</Th>
                <Th>Rate per kg</Th>
                <Th>From</Th>
                <Th>Until</Th>
                <Th />
              </tr>
            </thead>
            <tbody>
              {c.specialRates.map((r) => {
                return (
                  <tr key={r.id} className={liveRates.has(r.id) ? "" : "text-ink/50"}>
                    <Td>{r.product.name}</Td>
                    <Td>{formatPaise(r.ratePerKgPaise)}</Td>
                    <Td>{formatDay(r.effectiveFrom)}</Td>
                    <Td>{r.effectiveTo ? formatDay(r.effectiveTo) : "No end"}</Td>
                    <Td>
                      {isAdmin && (!r.effectiveTo || r.effectiveTo > now) ? (
                        <form action={endSpecialRate}>
                          {tabField}
                          <input type="hidden" name="id" value={r.id} />
                          <input type="hidden" name="customerId" value={c.id} />
                          <ConfirmSubmit confirmLabel="Yes, end today">End today</ConfirmSubmit>
                        </form>
                      ) : null}
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        ) : null}
        {isAdmin ? (
          <form action={addSpecialRate} className="mt-4 flex flex-wrap items-end gap-2">
            {tabField}
            <input type="hidden" name="customerId" value={c.id} />
            <Label text="Product">
              <Select name="productId">
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </Select>
            </Label>
            <Label text="Rate per kg (₹)">
              <Input name="ratePerKg" inputMode="decimal" className="w-28" required />
            </Label>
            <Label text="From">
              <DateInput name="effectiveFrom" defaultValue={todayIST()} required />
            </Label>
            <Label text="Until (optional)">
              <DateInput name="effectiveTo" />
            </Label>
            <Button type="submit" size="sm">
              Add special rate
            </Button>
          </form>
        ) : null}
      </LeafCard>
        </>
      ) : null}





    </div>
  );
}
