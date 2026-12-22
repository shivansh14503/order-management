import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { NewOrder } from "@/components/orders/new-order";
import { LeafCard } from "@/components/ui/leaf-card";
import { PageHeader } from "@/components/ui/page-header";
import { requirePageRole } from "@/lib/auth";
import { db } from "@/lib/db";

export const metadata: Metadata = { title: "New test order" };

export default async function NewTestOrderPage({ searchParams }: PageProps<"/admin/testing/new">) {
  await requirePageRole("ADMIN", "STAFF");
  const { customer: id } = await searchParams;
  const customer = typeof id === "string" ? await db.customer.findUnique({ where: { id }, select: { id: true, companyName: true } }) : null;
  if (!customer) notFound();
  return (
    <div className="flex flex-col gap-6">
      <Link href="/admin/testing" className="text-sm text-ocean no-underline hover:underline">
        ← Test orders
      </Link>
      <PageHeader title="New test order" />
      <LeafCard tone="pineapple" className="py-4 text-[15px]">
        <b>Testing as {customer.companyName}.</b> This is the form they see, with their rates. Nothing here reaches them.
      </LeafCard>
      <NewOrder customerId={customer.id} test />
    </div>
  );
}
