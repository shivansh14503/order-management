import type { Metadata } from "next";
import Link from "next/link";
import { FlaskConical } from "lucide-react";
import { StatusPill } from "@/components/orders/status-pill";
import { Button } from "@/components/ui/button";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import { EmptyState } from "@/components/ui/empty-state";
import { Label, Select } from "@/components/ui/inputs";
import { CardTitle, LeafCard } from "@/components/ui/leaf-card";
import { PageHeader } from "@/components/ui/page-header";
import { Table, Td, Th } from "@/components/ui/table";
import { requirePageRole } from "@/lib/auth";
import { formatShortDay } from "@/lib/dates";
import { db } from "@/lib/db";
import { formatPaise } from "@/lib/format";
import { itemsSummary } from "@/lib/order-view";
import type { Status } from "@/lib/workflow";
import { deleteTestOrder } from "../orders/actions";

export const metadata: Metadata = { title: "Test orders" };

/** Try the partner's order flow from the admin side, without touching real numbers. */
export default async function TestingPage() {
  await requirePageRole("ADMIN", "STAFF");
  const [customers, orders] = await Promise.all([
    db.customer.findMany({ where: { active: true, portalOpen: true }, orderBy: { companyName: "asc" }, select: { id: true, companyName: true, type: true } }),
    db.order.findMany({
      where: { isTest: true },
      orderBy: { placedAt: "desc" },
      take: 100,
      include: { customer: { select: { companyName: true } }, items: { select: { productName: true, pouchCode: true, quantity: true, unit: true } } },
    }),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Test orders" subtitle="Go through the same order form partners use, from start to finish." />
      <LeafCard tone="mint">
        <CardTitle>Start a test order</CardTitle>
        <p className="mt-1 text-sm">
          Choose whose rates and addresses to use. The partner never sees a test order, no alerts are sent, and it stays out of the dashboard, reports and amounts due.
        </p>
        {customers.length ? (
          <form action="/admin/testing/new" className="mt-4 flex flex-wrap items-end gap-3">
            <Label text="Order as">
              <Select name="customer" className="w-72" required>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.companyName}
                    {c.type === "BULK" ? " (bulk)" : ""}
                  </option>
                ))}
              </Select>
            </Label>
            <Button type="submit">
              <FlaskConical className="size-4" aria-hidden /> Start test order
            </Button>
          </form>
        ) : (
          <p className="mt-4 text-sm">
            Add a customer first.{" "}
            <Link href="/admin/customers?add=1" className="text-ocean underline">
              Add a customer
            </Link>
          </p>
        )}
      </LeafCard>
      <LeafCard tone="white">
        <CardTitle>Placed test orders</CardTitle>
        {orders.length === 0 ? (
          <EmptyState title="No test orders yet" />
        ) : (
          <Table className="mt-3">
            <thead>
              <tr>
                <Th>Order</Th>
                <Th>As partner</Th>
                <Th>Items</Th>
                <Th className="text-right">Total</Th>
                <Th>Placed</Th>
                <Th>Stage</Th>
                <Th />
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => (
                <tr key={o.id}>
                  <Td className="whitespace-nowrap">
                    <Link href={`/admin/orders/${o.id}`} className="font-bold text-ocean no-underline hover:underline">
                      {o.number}
                    </Link>
                  </Td>
                  <Td>{o.customer.companyName}</Td>
                  <Td className="text-sm">{itemsSummary(o.items)}</Td>
                  <Td className="whitespace-nowrap text-right">{formatPaise(o.totalPaise)}</Td>
                  <Td className="whitespace-nowrap">{formatShortDay(o.placedAt)}</Td>
                  <Td>
                    <StatusPill status={o.status as Status} />
                  </Td>
                  <Td>
                    <form action={deleteTestOrder}>
                      <input type="hidden" name="orderId" value={o.id} />
                      <ConfirmSubmit confirmLabel="Yes, delete" aria-label={`Delete ${o.number}`}>
                        Delete
                      </ConfirmSubmit>
                    </form>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </LeafCard>
    </div>
  );
}
