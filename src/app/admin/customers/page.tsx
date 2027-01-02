import type { Metadata } from "next";
import Link from "next/link";
import { Download, Plus, Search, X } from "lucide-react";
import { SaveForm } from "@/components/admin/save-form";
import { CustomerFields } from "@/components/customers/customer-form";
import { PartyFields } from "@/components/customers/party-fields";
import { AutoSubmitSelect } from "@/components/ui/auto-submit-select";
import { Button, ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { LeafCard } from "@/components/ui/leaf-card";
import { PageHeader } from "@/components/ui/page-header";
import { SidePanel } from "@/components/ui/side-panel";
import { Table, Td, Th } from "@/components/ui/table";
import { TabLinks } from "@/components/ui/tabs";
import { getCurrentUser } from "@/lib/auth";
import { cn } from "@/lib/cn";
import { formatShortDay } from "@/lib/dates";
import { db } from "@/lib/db";
import { formatRupees } from "@/lib/format";
import { customerFilters, customersWhere } from "@/lib/admin-queries";
import { MAX_TEXT } from "@/lib/limits";
import { BEING_SET_UP } from "@/lib/onboarding";
import { createCustomer } from "./actions";
import { InviteForm } from "./login-panels";
import { SetupList } from "./setup-list";

export const metadata: Metadata = { title: "Customers" };

export default async function CustomersPage({ searchParams }: PageProps<"/admin/customers">) {
  const sp = await searchParams;
  const filters = customerFilters(sp);
  const { q, type, state } = filters;
  const adding = sp.add === "1";
  const inviting = sp.invite === "1";
  const setupList = sp.list === "setup";
  const id = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);

  const [me, settingUp, customers, terms] = await Promise.all([
    getCurrentUser(),
    db.customer.count({ where: { onboarding: { in: [...BEING_SET_UP] } } }),
    db.customer.findMany({
      where: customersWhere(filters),
      orderBy: { companyName: "asc" },
      include: {
        paymentTerm: true,
        _count: { select: { users: true } },
        orders: {
          where: { isTest: false, status: { not: "CANCELLED" } },
          select: { totalPaise: true, placedAt: true, payments: { select: { amountPaise: true } } },
          orderBy: { placedAt: "desc" },
        },
      },
    }),
    db.paymentTerm.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
  ]);
  const isAdmin = me?.role === "ADMIN";
  const base = setupList ? "/admin/customers?list=setup" : "/admin/customers";
  const filtered = Boolean(q || type || state !== "active");

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Customers"
        subtitle="Partners and bulk buyers."
        actions={
          // Only admins can make logins, so staff get the full form.
          <ButtonLink href={isAdmin ? `${base}${setupList ? "&" : "?"}invite=1` : "/admin/customers?add=1"} scroll={false}>
            <Plus className="size-4" aria-hidden /> {isAdmin ? "Invite a partner" : "Add customer"}
          </ButtonLink>
        }
      />
      <div className="self-start">
        <TabLinks
          active={setupList ? "setup" : "all"}
          tabs={[
            { key: "all", label: "Customers", href: "/admin/customers" },
            { key: "setup", label: `Being set up · ${settingUp}`, href: "/admin/customers?list=setup" },
          ]}
        />
      </div>
      {setupList ? (
        <SetupList declined={sp.declined === "1"} panel={{ remind: id(sp.remind), resend: id(sp.resend) }} isAdmin={isAdmin} />
      ) : (
        <>
      <form className="flex flex-wrap items-center gap-2" action="/admin/customers" role="search">
        <span className="relative">
          <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-ink/50" aria-hidden />
          <input
            name="q"
            defaultValue={q}
            maxLength={MAX_TEXT.medium}
            placeholder="Search customers"
            aria-label="Search customers"
            className="min-h-[45px] w-72 rounded-field border border-ink bg-white pl-10 pr-4 outline-none focus:shadow-focus"
          />
        </span>
        <AutoSubmitSelect name="type" defaultValue={type ?? ""} aria-label="Customer type">
          <option value="">All types</option>
          <option value="WHITE_LABEL">White label</option>
          <option value="BULK">Bulk</option>
        </AutoSubmitSelect>
        <AutoSubmitSelect name="state" defaultValue={state} aria-label="Status">
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
          <option value="all">Active and inactive</option>
        </AutoSubmitSelect>
        <Button type="submit" size="sm" variant="outline">
          Search
        </Button>
        {filtered ? (
          <Link href="/admin/customers" className="flex items-center gap-1 text-sm text-ocean">
            <X className="size-4" aria-hidden /> Clear
          </Link>
        ) : null}
      </form>
      <LeafCard tone="white">
        {customers.length === 0 ? (
          filtered ? (
            <EmptyState title="No customers match">Try another search or filter.</EmptyState>
          ) : (
            <EmptyState title="No customers yet">Use “Invite a partner” to add your first one.</EmptyState>
          )
        ) : (
          <>
          <ul className="flex flex-col divide-y divide-ink/5 md:hidden" aria-label="Customers">
            {customers.map((c) => {
              const due = c.orders.reduce((s, o) => s + Math.max(0, o.totalPaise - o.payments.reduce((p, x) => p + x.amountPaise, 0)), 0);
              return (
                <li key={c.id} className="relative flex flex-col gap-1 py-3">
                  <span className="flex items-center justify-between gap-2">
                    <Link href={`/admin/customers/${c.id}`} className="font-bold text-ocean no-underline after:absolute after:inset-0">
                      {c.companyName}
                    </Link>
                    <span className={`rounded-pill px-3 py-0.5 text-xs ${c.active ? "bg-mint" : "bg-ink/10"}`}>{c.active ? "Active" : "Inactive"}</span>
                  </span>
                  <span className="text-sm text-ink/70">
                    {c.type === "BULK" ? "Bulk" : "White label"} · {c.orders.length} order{c.orders.length === 1 ? "" : "s"}
                    {c._count.users === 0 ? <span className="text-danger"> · no login yet</span> : null}
                  </span>
                  {due ? <span className="text-sm">{formatRupees(due)} due</span> : null}
                </li>
              );
            })}
          </ul>
          <div className="hidden md:block">
            <Table>
              <thead>
                <tr>
                  <Th>Company</Th>
                  <Th>Type</Th>
                  <Th>Payment term</Th>
                  <Th className="text-right">Orders</Th>
                  <Th className="text-right">Due</Th>
                  <Th>Last order</Th>
                  <Th>Status</Th>
                </tr>
              </thead>
              <tbody>
                {customers.map((c) => {
                  const due = c.orders.reduce((s, o) => s + Math.max(0, o.totalPaise - o.payments.reduce((p, x) => p + x.amountPaise, 0)), 0);
                  const last = c.orders[0]?.placedAt;
                  return (
                    <tr key={c.id} className="relative transition-colors hover:bg-mint-soft">
                      <Td>
                        <Link href={`/admin/customers/${c.id}`} className="font-bold text-ocean no-underline after:absolute after:inset-0 hover:underline">
                          {c.companyName}
                        </Link>
                        <span className="block text-xs text-ink/60">
                          {c.contactName ?? c.email ?? ""}
                          {c._count.users === 0 ? <span className="ml-1 text-danger">· no login yet</span> : null}
                        </span>
                      </Td>
                      <Td>{c.type === "BULK" ? "Bulk" : "White label"}</Td>
                      <Td className="text-sm">{c.paymentTerm?.name ?? "Default"}</Td>
                      <Td className="text-right">{c.orders.length}</Td>
                      <Td className={cn("whitespace-nowrap text-right", !due && "text-ink/50")}>{due ? formatRupees(due) : "–"}</Td>
                      <Td className="whitespace-nowrap">{last ? formatShortDay(last) : <span className="text-ink/50">None yet</span>}</Td>
                      <Td>
                        <span className={`rounded-pill px-3 py-1 text-xs ${c.active ? "bg-mint" : "bg-ink/10"}`}>{c.active ? "Active" : "Inactive"}</span>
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
      <p className="flex flex-wrap items-center gap-3 text-sm text-ink/70">
        {customers.length} customer{customers.length === 1 ? "" : "s"}
        <a href={`/api/admin/export/customers?${new URLSearchParams(Object.entries({ q, type: type ?? "", state }).filter(([, v]) => v)).toString()}`} className="inline-flex items-center gap-1 text-ocean">
          <Download className="size-4" aria-hidden /> Download CSV
        </a>
      </p>
        </>
      )}

      {inviting && isAdmin ? (
        <SidePanel title="Invite a partner" closeHref={base}>
          <InviteForm terms={terms} />
        </SidePanel>
      ) : null}

      {adding ? (
        <SidePanel title="Add a customer" closeHref="/admin/customers">
          <SaveForm check="newCustomer" action={createCustomer} className="flex flex-col gap-4">
            <CustomerFields terms={terms} />
            <PartyFields same />
            <div className="flex flex-wrap gap-3">
              <Button type="submit">Add customer</Button>
              <ButtonLink href="/admin/customers" variant="outline" scroll={false}>
                Cancel
              </ButtonLink>
            </div>
            <p className="text-sm text-ink/70">Next you can create their login. More delivery addresses can be added on their page.</p>
          </SaveForm>
        </SidePanel>
      ) : null}
    </div>
  );
}
