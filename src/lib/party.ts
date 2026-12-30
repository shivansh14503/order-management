import { z } from "zod";

/** GSTIN: 2-digit state code, PAN, entity number, "Z", check character. */
export const GSTIN_RE = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][0-9A-Z]Z[0-9A-Z]$/;

const text = (max: number) => z.string().trim().max(max);

const Place = {
  name: text(120).min(1, "Enter a name"),
  line1: text(200).min(1, "Enter the address"),
  line2: text(200).optional().default(""),
  city: text(80).min(1, "Enter the city"),
  state: text(80).min(1, "Enter the state"),
  pincode: z.string().trim().regex(/^\d{6}$/, "Pincode must be 6 digits"),
  phone: text(20).optional().default(""),
};

export const BillTo = z.object({
  ...Place,
  gstin: z
    .string()
    .trim()
    .toUpperCase()
    .refine((g) => g === "" || GSTIN_RE.test(g), "That GSTIN doesn't look right (15 characters, like 06ABCDE1234F1Z5)")
    .optional()
    .default(""),
  email: z.union([z.literal(""), z.string().trim().email("Enter a valid billing email")]).optional().default(""),
});

export const ShipTo = z.object({ ...Place });

export type BillToInput = z.input<typeof BillTo>;
export type BillToValue = z.output<typeof BillTo>;
export type ShipToValue = z.output<typeof ShipTo>;

export const EMPTY_BILL_TO: BillToValue = { name: "", gstin: "", email: "", line1: "", line2: "", city: "", state: "", pincode: "", phone: "" };
export const EMPTY_SHIP_TO: ShipToValue = { name: "", line1: "", line2: "", city: "", state: "", pincode: "", phone: "" };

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
