import type { Metadata } from "next";
import { OrderWizard } from "@/components/orders/order-wizard";
import { getCurrentUser } from "@/lib/auth";
import { getCatalog } from "@/lib/catalog";
import { db } from "@/lib/db";
import { getSettings } from "@/lib/settings";

export const metadata: Metadata = { title: "New Order" };

export default async function NewOrderPage() {
  const user = (await getCurrentUser())!;
  const customerId = user.customer!.id;
  const [catalog, customer, defaultTerm, settings] = await Promise.all([
    getCatalog({ customerId }),
    db.customer.findUniqueOrThrow({
      where: { id: customerId },
      include: { brands: { orderBy: { name: "asc" } }, addresses: { orderBy: { createdAt: "asc" } }, paymentTerm: true },
    }),
    db.paymentTerm.findFirst({ where: { isDefault: true } }),
    getSettings(),
  ]);

  return (
    <div className="mx-auto flex max-w-[1200px] flex-col gap-6 px-6 py-10 lg:px-10">
      <h1 className="text-[36px] text-leaf">Create Your Order</h1>
      <OrderWizard
        catalog={catalog}
        brands={customer.brands.map((b) => b.name)}
        addresses={customer.addresses}
        termName={(customer.paymentTerm ?? defaultTerm)?.name ?? "As agreed with SnoBite"}
        orderTerms={settings.orderTerms}
      />
    </div>
  );
}
