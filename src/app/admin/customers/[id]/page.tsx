import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { X } from "lucide-react";
import { AddressForm } from "@/components/customers/address-form";
import { CustomerFields } from "@/components/customers/customer-form";
import { Button } from "@/components/ui/button";
import { Flash } from "@/components/ui/flash";
import { Input, Label, Select, todayIST } from "@/components/ui/inputs";
import { CardTitle, LeafCard } from "@/components/ui/leaf-card";
import { PageHeader } from "@/components/ui/page-header";
import { StatusPill } from "@/components/orders/status-pill";
import { Table, Td, Th } from "@/components/ui/table";
import { getCurrentUser } from "@/lib/auth";
import { formatDay } from "@/lib/dates";
import { db } from "@/lib/db";
import { formatPaise } from "@/lib/format";
import {
  addBrand,
  addSpecialRate,
  createLogin,
  endSpecialRate,
  removeAddress,
  removeBrand,
  resetPassword,
  setLoginActive,
  updateCustomer,
} from "../actions";

export const metadata: Metadata = { title: "Customer" };

export default async function CustomerPage({ params, searchParams }: PageProps<"/admin/customers/[id]">) {
  const [{ id }, sp, me] = await Promise.all([params, searchParams, getCurrentUser()]);
  const isAdmin = me?.role === "ADMIN";
  const [c, terms, products] = await Promise.all([
    db.customer.findUnique({
      where: { id },
      include: {
        brands: { orderBy: { name: "asc" } },
        addresses: { orderBy: { createdAt: "asc" } },
        users: { orderBy: { createdAt: "asc" } },
        specialRates: { include: { product: true }, orderBy: { effectiveFrom: "desc" } },
        orders: { orderBy: { placedAt: "desc" }, take: 20 },
        paymentTerm: true,
      },
    }),
    db.paymentTerm.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
    db.product.findMany({ orderBy: { name: "asc" } }),
  ]);
  if (!c) notFound();
  const now = new Date();

  return (
    <div className="flex flex-col gap-6">
      <Link href="/admin/customers" className="text-sm text-ocean no-underline hover:underline">
        ← All customers
      </Link>
      <PageHeader title={c.companyName} subtitle={`${c.paymentTerm?.name ?? "Default payment term"}${c.active ? "" : " · inactive"}`} />
      <Flash ok={sp.ok} error={sp.error} />

      <LeafCard tone="white">
        <CardTitle>Business details</CardTitle>
        <form action={updateCustomer} className="mt-4 flex flex-col gap-4">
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

      <div className="grid gap-6 xl:grid-cols-2">
        <LeafCard tone="mint">
          <CardTitle>Brands</CardTitle>
          <ul className="mt-3 flex flex-wrap gap-2">
            {c.brands.map((b) => (
              <li key={b.id} className="flex items-center gap-1 rounded-pill bg-white px-3 py-1 text-sm">
                {b.name}
                <form action={removeBrand}>
                  <input type="hidden" name="id" value={b.id} />
                  <input type="hidden" name="customerId" value={c.id} />
                  <button type="submit" aria-label={`Remove ${b.name}`} className="grid size-5 place-items-center rounded-full hover:bg-mint">
                    <X className="size-3" />
                  </button>
                </form>
              </li>
            ))}
            {c.brands.length === 0 ? <li className="text-sm text-ink/70">No brands yet. Partners can also type one when ordering.</li> : null}
          </ul>
          <form action={addBrand} className="mt-4 flex gap-2">
            <input type="hidden" name="customerId" value={c.id} />
            <Input name="name" placeholder="Brand name" aria-label="Brand name" required />
            <Button type="submit" size="sm">
              Add
            </Button>
          </form>
        </LeafCard>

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
                      <input type="hidden" name="id" value={u.id} />
                      <input type="hidden" name="customerId" value={c.id} />
                      <input type="hidden" name="active" value={String(!u.active)} />
                      <Button type="submit" size="sm" variant="ghost">
                        {u.active ? "Switch off" : "Switch on"}
                      </Button>
                    </form>
                    <details>
                      <summary className="cursor-pointer text-sm text-ocean">New password</summary>
                      <form action={resetPassword} className="mt-2 flex gap-2">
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

      <LeafCard tone="white">
        <CardTitle>Delivery addresses</CardTitle>
        <ul className="mt-3 grid gap-3 md:grid-cols-2">
          {c.addresses.map((a) => (
            <li key={a.id} className="leaf flex justify-between gap-3 bg-mint-soft p-4 text-sm">
              <span>
                <span className="font-bold">{a.label}</span>
                {a.isDefault ? <span className="ml-2 rounded-pill bg-mint px-2 text-xs">Default</span> : null}
                <span className="block">
                  {a.line1}
                  {a.line2 ? `, ${a.line2}` : ""}, {a.city}, {a.state} {a.pincode}
                </span>
                {a.phone ? <span className="block text-ink/70">{a.phone}</span> : null}
              </span>
              <form action={removeAddress}>
                <input type="hidden" name="id" value={a.id} />
                <input type="hidden" name="customerId" value={c.id} />
                <button type="submit" aria-label="Remove address" className="grid size-7 place-items-center rounded-full hover:bg-mint">
                  <X className="size-4" />
                </button>
              </form>
            </li>
          ))}
        </ul>
        <AddressForm customerId={c.id} />
      </LeafCard>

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
                const live = r.effectiveFrom <= now && (!r.effectiveTo || r.effectiveTo > now);
                return (
                  <tr key={r.id} className={live ? "" : "text-ink/50"}>
                    <Td>{r.product.name}</Td>
                    <Td>{formatPaise(r.ratePerKgPaise)}</Td>
                    <Td>{formatDay(r.effectiveFrom)}</Td>
                    <Td>{r.effectiveTo ? formatDay(r.effectiveTo) : "No end"}</Td>
                    <Td>
                      {isAdmin && (!r.effectiveTo || r.effectiveTo > now) ? (
                        <form action={endSpecialRate}>
                          <input type="hidden" name="id" value={r.id} />
                          <input type="hidden" name="customerId" value={c.id} />
                          <Button type="submit" size="sm" variant="ghost">
                            End today
                          </Button>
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
              <Input type="date" name="effectiveFrom" defaultValue={todayIST()} required />
            </Label>
            <Label text="Until (optional)">
              <Input type="date" name="effectiveTo" />
            </Label>
            <Button type="submit" size="sm">
              Add special rate
            </Button>
          </form>
        ) : null}
      </LeafCard>

      <LeafCard tone="white">
        <CardTitle>Orders</CardTitle>
        {c.orders.length ? (
          <Table className="mt-3">
            <thead>
              <tr>
                <Th>Order</Th>
                <Th>Placed</Th>
                <Th>Total</Th>
                <Th>Status</Th>
              </tr>
            </thead>
            <tbody>
              {c.orders.map((o) => (
                <tr key={o.id}>
                  <Td>
                    <Link href={`/admin/orders/${o.id}`} className="text-ocean no-underline hover:underline">
                      {o.number}
                    </Link>
                  </Td>
                  <Td>{formatDay(o.placedAt)}</Td>
                  <Td>{formatPaise(o.totalPaise)}</Td>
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
    </div>
  );
}
