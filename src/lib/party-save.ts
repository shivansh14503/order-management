import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import type { Parties, Place } from "@/lib/form-checks";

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
