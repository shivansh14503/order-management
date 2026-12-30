import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { str } from "@/lib/forms";
import { ShipTo } from "@/lib/party";

type Place = { name: string | null; line1: string; line2: string | null; city: string; state: string; pincode: string; phone: string | null };
/** `shipping` null = ship to the billing address. */
export type Parties = { billing: Place; shipping: Place | null };

function place(fd: FormData, prefix: "bill" | "ship"): Place | { error: string } {
  const f = (k: string) => str(fd, `${prefix}_${k}`);
  // The name is optional here: an empty one follows the customer's own name.
  const parsed = ShipTo.safeParse({ name: f("name") || "-", line1: f("line1"), line2: f("line2"), city: f("city"), state: f("state"), pincode: f("pincode"), phone: f("phone") });
  if (!parsed.success) return { error: `${prefix === "bill" ? "Bill to" : "Ship to"}: ${parsed.error.issues[0].message}` };
  const p = parsed.data;
  return { name: f("name") ? p.name : null, line1: p.line1, line2: p.line2 || null, city: p.city, state: p.state, pincode: p.pincode, phone: p.phone || null };
}

/** Reads the fields of PartyFields. */
export function readParties(fd: FormData): Parties | { error: string } {
  const billing = place(fd, "bill");
  if ("error" in billing) return billing;
  if (fd.get("shipSame") === "on") return { billing, shipping: null };
  const shipping = place(fd, "ship");
  return "error" in shipping ? shipping : { billing, shipping };
}

/** Saves a customer's bill-to and default ship-to. Their other delivery addresses are left alone. */
export async function saveParties(tx: Prisma.TransactionClient, customerId: string, { billing, shipping }: Parties) {
  const rows = await tx.address.findMany({ where: { customerId }, orderBy: { createdAt: "asc" } });
  const shipRow = rows.find((a) => a.isDefault);
  // A row that is only for bills. When one row was both, it stays the ship-to.
  const billRow = rows.find((a) => a.isBilling && a.id !== shipRow?.id);
  const put = (row: { id: string } | undefined, label: string, data: Place & { isBilling: boolean; isDefault: boolean }) =>
    row ? tx.address.update({ where: { id: row.id }, data }) : tx.address.create({ data: { ...data, label, customerId } });

  if (!shipping) {
    const row = shipRow ?? billRow;
    await put(row, "Billing and shipping", { ...billing, isBilling: true, isDefault: true });
    if (billRow && billRow.id !== row?.id) await tx.address.delete({ where: { id: billRow.id } });
    return;
  }
  await put(shipRow, "Shipping", { ...shipping, isBilling: false, isDefault: true });
  await put(billRow, "Billing", { ...billing, isBilling: true, isDefault: false });
}
