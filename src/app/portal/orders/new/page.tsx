import type { Metadata } from "next";
import { BulkOrderForm } from "@/components/orders/bulk-order-form";
import { OrderWizard } from "@/components/orders/order-wizard";
import { getCurrentUser } from "@/lib/auth";
import { getCatalog } from "@/lib/catalog";
import { db } from "@/lib/db";
import { getPartyDetails } from "@/lib/party-details";
import { getSettings } from "@/lib/settings";

export const metadata: Metadata = { title: "New Order" };

export default async function NewOrderPage() {
  const user = (await getCurrentUser())!;
  const customerId = user.customer!.id;
  const [catalog, customer, defaultTerm, settings, party] = await Promise.all([
    getCatalog({ customerId }),
    db.customer.findUniqueOrThrow({
      where: { id: customerId },
      include: { brands: { orderBy: { name: "asc" } }, addresses: { orderBy: { createdAt: "asc" } }, paymentTerm: true },
    }),
    db.paymentTerm.findFirst({ where: { isDefault: true } }),
    getSettings(),
    getPartyDetails(customerId),
  ]);

  const termName = (customer.paymentTerm ?? defaultTerm)?.name ?? "As agreed with SnoBite";

  if (customer.type === "BULK") {
    return (
      <div className="mx-auto flex max-w-[1200px] flex-col gap-6 px-[15px] py-10 md:px-[50px]">
        <h1 className="text-[27px] text-leaf">New Bulk Order</h1>
        <BulkOrderForm
          products={catalog.products.flatMap((p) => (p.bulkRatePerKgPaise != null ? [{ ...p, bulkRatePerKgPaise: p.bulkRatePerKgPaise }] : []))}
          addresses={customer.addresses}
          rule={{ minKg: Number(settings.bulkMinKg) || 1, stepKg: Number(settings.bulkStepKg) || 1 }}
          termName={termName}
          orderTerms="Orders can't be cancelled once confirmed. We start packing once the advance in your payment term is received. GST is added on the invoice."
        />
      </div>
    );
  }

  return (
    <div className="mx-auto flex max-w-[1200px] flex-col gap-6 px-[15px] py-10 md:px-[50px]">
      <h1 className="text-[27px] text-leaf">Create Your Order</h1>
      <OrderWizard
        catalog={catalog}
        brands={customer.brands.map((b) => b.name)}
        savedAddresses={customer.addresses}
        party={party}
        termName={termName}
        orderTerms={settings.orderTerms}
      />
    </div>
  );
}
