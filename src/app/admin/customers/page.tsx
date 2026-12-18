import type { Metadata } from "next";
import Link from "next/link";
import { CustomerFields } from "@/components/customers/customer-form";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Flash } from "@/components/ui/flash";
import { CardTitle, LeafCard } from "@/components/ui/leaf-card";
import { PageHeader } from "@/components/ui/page-header";
import { Table, Td, Th } from "@/components/ui/table";
import { db } from "@/lib/db";
import { createCustomer } from "./actions";

export const metadata: Metadata = { title: "Customers" };

export default async function CustomersPage({ searchParams }: PageProps<"/admin/customers">) {
  const sp = await searchParams;
  const [customers, terms] = await Promise.all([
    db.customer.findMany({
      orderBy: { companyName: "asc" },
      include: { paymentTerm: true, _count: { select: { users: true, orders: true } } },
    }),
    db.paymentTerm.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Customers" subtitle="White-label partners and bulk buyers." />
      <Flash ok={sp.ok} error={sp.error} />
      <LeafCard tone="white">
        {customers.length === 0 ? (
          <EmptyState title="No customers yet">Add your first partner below.</EmptyState>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Company</Th>
                <Th>Type</Th>
                <Th>Payment term</Th>
                <Th>Logins</Th>
                <Th>Orders</Th>
                <Th>Status</Th>
              </tr>
            </thead>
            <tbody>
              {customers.map((c) => (
                <tr key={c.id}>
                  <Td>
                    <Link href={`/admin/customers/${c.id}`} className="font-bold text-ocean no-underline hover:underline">
                      {c.companyName}
                    </Link>
                    <span className="block text-xs text-ink/60">{c.contactName ?? c.email ?? ""}</span>
                  </Td>
                  <Td>{c.type === "BULK" ? "Bulk" : "White label"}</Td>
                  <Td>{c.paymentTerm?.name ?? "Default"}</Td>
                  <Td>{c._count.users}</Td>
                  <Td>{c._count.orders}</Td>
                  <Td>
                    <span className={`rounded-pill px-3 py-1 text-xs ${c.active ? "bg-mint" : "bg-ink/10"}`}>{c.active ? "Active" : "Inactive"}</span>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </LeafCard>
      <LeafCard tone="mint">
        <CardTitle>Add a customer</CardTitle>
        <form action={createCustomer} className="mt-4 flex flex-col gap-4">
          <CustomerFields terms={terms} />
          <Button type="submit" className="w-fit">
            Add customer
          </Button>
        </form>
      </LeafCard>
    </div>
  );
}
