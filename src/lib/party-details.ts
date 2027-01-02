import "server-only";
import { db } from "@/lib/db";
import { EMPTY_BILL_TO, EMPTY_SHIP_TO, partyAddresses, type BillToValue, type ShipToValue } from "@/lib/party";
import { phoneInBox, stateName } from "@/lib/validate";

export type PartyDetails = {
  billTo: BillToValue;
  shipTo: ShipToValue;
  /** Where the details came from, shown to the partner. */
  source: "tally" | "profile";
};

/**
 * Hook for a live Tally lookup. When the portal can reach Tally, find the
 * ledger for this customer (by GSTIN, else by name) and return its billing and
 * shipping details here. Until then this returns null and the saved profile is used.
 */
async function lookupTallyParty(_customer: { companyName: string; gstin: string | null }): Promise<Omit<PartyDetails, "source"> | null> {
  return null;
}

/** Billing and shipping details to prefill at checkout: Tally first, then the customer's profile. */
export async function getPartyDetails(customerId: string): Promise<PartyDetails> {
  const customer = await db.customer.findUniqueOrThrow({
    where: { id: customerId },
    include: { addresses: { orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }] } },
  });
  const tally = await lookupTallyParty(customer);
  if (tally) return { ...tally, source: "tally" };

  const { billing, shipping } = partyAddresses(customer.addresses);
  // Saved before phones were kept as 10 digits and states picked from a list.
  const phone = (saved: string | null | undefined) => phoneInBox(saved ?? customer.phone ?? "");
  const place = (a: (typeof customer.addresses)[number] | null) =>
    a ? { line1: a.line1, line2: a.line2 ?? "", city: a.city, state: stateName(a.state) ?? "", pincode: a.pincode, phone: phone(a.phone) }
      : { ...EMPTY_SHIP_TO, phone: phone(null) };
  return {
    billTo: { ...EMPTY_BILL_TO, ...place(billing), name: billing?.name || customer.companyName, gstin: customer.gstin ?? "", email: customer.email ?? "" },
    shipTo: { ...place(shipping), name: shipping?.name || customer.contactName || customer.companyName },
    source: "profile",
  };
}
