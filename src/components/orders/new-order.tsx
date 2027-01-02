import { BulkOrderForm } from "@/components/orders/bulk-order-form";
import { OrderWizard } from "@/components/orders/order-wizard";
import { getCatalog } from "@/lib/catalog";
import { db } from "@/lib/db";
import { lastMrps } from "@/lib/mrp";
import { isDeliveryAddress } from "@/lib/party";
import { getPartyDetails } from "@/lib/party-details";
import { getSettings } from "@/lib/settings";

/** The order form as this customer gets it, with their rates. `test`: the team is trying it out from Test orders. */
export async function NewOrder({ customerId, test = false }: { customerId: string; test?: boolean }) {
  const [catalog, customer, defaultTerm, settings, party, mrps] = await Promise.all([
    getCatalog({ customerId }),
    db.customer.findUniqueOrThrow({
      where: { id: customerId },
      include: { addresses: { orderBy: { createdAt: "asc" } }, paymentTerm: true },
    }),
    db.paymentTerm.findFirst({ where: { isDefault: true, active: true } }),
    getSettings(),
    getPartyDetails(customerId),
    lastMrps(customerId, test),
  ]);
  const termName = (customer.paymentTerm ?? defaultTerm)?.name ?? "As agreed with SnoBite";
  const addresses = customer.addresses.filter(isDeliveryAddress);
  const testCustomerId = test ? customerId : null;

  if (customer.type === "BULK") {
    return (
      <BulkOrderForm
        products={catalog.products.flatMap((p) => (p.bulkRatePerKgPaise != null ? [{ ...p, bulkRatePerKgPaise: p.bulkRatePerKgPaise }] : []))}
        addresses={addresses}
        rule={{ minKg: Number(settings.bulkMinKg) || 1, stepKg: Number(settings.bulkStepKg) || 1 }}
        termName={termName}
        orderTerms="Orders can't be cancelled once confirmed. We start packing once the advance in your payment term is received. GST is added on the invoice."
        testCustomerId={testCustomerId}
      />
    );
  }
  return (
    <OrderWizard
      catalog={catalog}
      savedAddresses={addresses}
      party={party}
      termName={termName}
      orderTerms={settings.orderTerms}
      lastMrps={mrps}
      testCustomerId={testCustomerId}
    />
  );
}
