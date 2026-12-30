import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";

type Line = { customerId: string; productId: string; pouchId: string; fillGrams: number };

/** MRPs are kept per partner, fruit, pouch and weight: a 40 g pouch isn't priced like a 15 g one. */
export const mrpKey = (l: Pick<Line, "productId" | "pouchId" | "fillGrams">) => `${l.productId}:${l.pouchId}:${l.fillGrams}`;

/** The MRP this partner last used for each fruit, pouch and weight, to start the next order with. */
export async function lastMrps(customerId: string, isTest: boolean): Promise<Record<string, number>> {
  const rows = await db.mrpChange.findMany({ where: { customerId, isTest }, orderBy: { createdAt: "asc" } });
  return Object.fromEntries(rows.map((r) => [mrpKey(r), r.newPaise]));
}

/**
 * Adds to the MRP log when the MRP is new or different. `oldPaise` is the MRP
 * the line had before; when the line had none, the partner's last MRP for the
 * same fruit, pouch and weight is what it changed from.
 */
export async function logMrp(
  tx: Prisma.TransactionClient,
  line: Line & { orderId: string; productName: string; pouchCode: string; isTest: boolean; oldPaise: number | null; newPaise: number },
  by: { id: string; name: string },
) {
  const { customerId, productId, pouchId, fillGrams, isTest } = line;
  const old =
    line.oldPaise ??
    (await tx.mrpChange.findFirst({ where: { customerId, productId, pouchId, fillGrams, isTest }, orderBy: { createdAt: "desc" } }))?.newPaise ??
    null;
  if (old === line.newPaise) return;
  await tx.mrpChange.create({
    data: {
      customerId,
      orderId: line.orderId,
      productId,
      pouchId,
      productName: line.productName,
      pouchCode: line.pouchCode,
      fillGrams,
      oldPaise: old,
      newPaise: line.newPaise,
      isTest,
      byUserId: by.id,
      byName: by.name,
    },
  });
}
