import "server-only";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { getSettings } from "@/lib/settings";
import { statusFromArtwork, type ArtworkState, type Status } from "@/lib/workflow";

type Tx = Prisma.TransactionClient;
type Actor = { id: string; name: string } | null;

export async function nextOrderNumber(tx: Tx, type: "WHITE_LABEL" | "BULK" = "WHITE_LABEL", isTest = false): Promise<string> {
  const { orderPrefix, bulkPrefix } = await getSettings();
  // Test orders have their own numbers, so they leave no gaps in the real ones.
  const key = isTest ? "order-test" : type === "BULK" ? "order-bulk" : "order";
  const c = await tx.counter.upsert({
    where: { key },
    update: { value: { increment: 1 } },
    create: { key, value: 1 },
  });
  return `${isTest ? "TEST-" : type === "BULK" ? bulkPrefix : orderPrefix}${String(c.value).padStart(4, "0")}`;
}

export async function logStatus(tx: Tx, orderId: string, from: Status | null, to: Status, by: Actor, note?: string | null) {
  await tx.orderStatusEvent.create({
    data: { orderId, fromStatus: from, toStatus: to, byUserId: by?.id, byName: by?.name, note: note ?? null },
  });
}

/** Re-derive an order's artwork-stage status from its lines' latest artwork. */
export async function syncArtworkStatus(tx: Tx, orderId: string, by: Actor, note?: string): Promise<{ from: Status; to: Status }> {
  const order = await tx.order.findUniqueOrThrow({
    where: { id: orderId },
    include: { items: { include: { artworks: { orderBy: { version: "desc" }, take: 1 } } } },
  });
  const latest = order.items.map((i) => (i.artworks[0]?.status as ArtworkState | undefined) ?? null);
  const to = statusFromArtwork(order.status, latest);
  if (to !== order.status) {
    await tx.order.update({ where: { id: orderId }, data: { status: to } });
    await logStatus(tx, orderId, order.status, to, by, note);
  }
  return { from: order.status, to };
}

export async function paidPaise(orderId: string): Promise<number> {
  const agg = await db.payment.aggregate({ where: { orderId }, _sum: { amountPaise: true } });
  return agg._sum.amountPaise ?? 0;
}

/** What a customer owes on open orders other than `exceptOrderId`. */
export async function outstandingPaise(customerId: string, exceptOrderId?: string): Promise<number> {
  const orders = await db.order.findMany({
    where: { customerId, isTest: false, status: { not: "CANCELLED" }, id: exceptOrderId ? { not: exceptOrderId } : undefined },
    select: { totalPaise: true, payments: { select: { amountPaise: true } } },
  });
  return orders.reduce((s, o) => s + Math.max(0, o.totalPaise - o.payments.reduce((p, x) => p + x.amountPaise, 0)), 0);
}
