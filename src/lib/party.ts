import { wrong, type Checked, type FieldErrors, type Source } from "@/lib/field-checks";
import { FORMS, type FormValues } from "@/lib/form-checks";

/** Who an order is billed to and where it goes, as checked by FORMS.billTo and FORMS.shipTo. Empty boxes are "". */
export type BillToValue = FormValues<"billTo">;
export type ShipToValue = FormValues<"shipTo">;

export const EMPTY_BILL_TO: BillToValue = { name: "", gstin: "", email: "", line1: "", line2: "", city: "", state: "", pincode: "", phone: "" };
export const EMPTY_SHIP_TO: ShipToValue = { name: "", line1: "", line2: "", city: "", state: "", pincode: "", phone: "" };

/** The receiver when goods go to the billing address. */
export const shipToBilling = ({ name, line1, line2, city, state, pincode, phone }: BillToValue): ShipToValue => ({ name, line1, line2, city, state, pincode, phone });

const named = (prefix: string, errors: FieldErrors): FieldErrors => Object.fromEntries(Object.entries(errors).map(([k, message]) => [prefix + k, message]));

/**
 * The billing and shipping step of an order. What is wrong carries the name of
 * its box there, like bill_city. With `same`, goods go to the billing address
 * and there is nothing to check about another one.
 */
export function checkDelivery(from: { billTo: Source; shipTo: Source; same?: boolean; notes: unknown }): Checked<{ billTo: BillToValue; shipTo: ShipToValue; notes: string }> {
  const bill = FORMS.billTo(from.billTo);
  const ship = from.same ? null : FORMS.shipTo(from.shipTo);
  const extra = FORMS.orderNotes({ notes: from.notes });
  if ("errors" in bill || (ship && "errors" in ship) || "errors" in extra) {
    return { errors: { ...named("bill_", wrong(bill)), ...(ship ? named("ship_", wrong(ship)) : {}), ...wrong(extra) } };
  }
  return { data: { billTo: bill.data, shipTo: ship ? ship.data : shipToBilling(bill.data), notes: extra.data.notes ?? "" } };
}

type AddressFlags = { isDefault: boolean; isBilling: boolean };

/** Goods can go to any saved address except one that is only for bills. */
export const isDeliveryAddress = (a: AddressFlags) => a.isDefault || !a.isBilling;

/**
 * The bill-to and ship-to among a customer's saved addresses. Customers added
 * before bill-to existed have only delivery addresses: the default serves as both.
 */
export function partyAddresses<T extends AddressFlags>(addresses: T[]): { billing: T | null; shipping: T | null } {
  const shipping = addresses.find((a) => a.isDefault) ?? addresses.find(isDeliveryAddress) ?? null;
  const billing = addresses.find((a) => a.isBilling) ?? shipping;
  return { billing, shipping: shipping ?? billing };
}
