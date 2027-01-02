"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { dayIST, formatShortDay } from "@/lib/dates";
import { db } from "@/lib/db";
import { FORMS } from "@/lib/form-checks";
import { formatPaise } from "@/lib/format";
import { back, saving, str, type SaveResult } from "@/lib/forms";
import { notifyOrder } from "@/lib/notify";
import { lacksFssai } from "@/lib/onboarding";
import { getPartnerSetup } from "@/lib/partner-setup";
import { logStatus, outstandingPaise, paidPaise, syncArtworkStatus } from "@/lib/orders";
import { overDue } from "@/lib/pricing";
import { removeFile } from "@/lib/storage";
import { midnightIST } from "@/lib/validate";
import { canCancel, dispatchBlocker, MANUAL_NEXT, productionBlocker, STATUS_LABEL, type Status } from "@/lib/workflow";

const path = (id: string) => `/admin/orders/${id}`;

function refresh(orderId: string) {
  revalidatePath(path(orderId));
  revalidatePath("/admin/orders");
  revalidatePath("/admin");
}

export async function reviewArtwork(fd: FormData): Promise<SaveResult> {
  const user = await requireRole("ADMIN", "STAFF");
  const form = FORMS.review(fd);
  if ("errors" in form) return form;
  const { decision, comment } = form.data;

  const art = await db.artwork.findUnique({
    where: { id: str(fd, "artworkId") },
    include: { orderItem: { include: { order: { select: { status: true } }, artworks: { orderBy: { version: "desc" }, take: 1 } } } },
  });
  if (!art) return { error: "That label isn’t there any more. Reload the page." };
  const orderId = art.orderItem.orderId;
  if (art.orderItem.order.status === "CANCELLED") return { error: "This order was cancelled, so its labels can't be reviewed" };
  if (art.orderItem.artworks[0]?.id !== art.id) return { error: "The partner has sent a newer version. Reload the page to see it." };
  if (art.status !== "PENDING") return { error: "This version has already been reviewed. Reload the page." };

  const actor = { id: user.id, name: user.name };
  const { to } = await db.$transaction(async (tx) => {
    await tx.artwork.update({ where: { id: art.id }, data: { status: decision } });
    await tx.artworkReview.create({ data: { artworkId: art.id, reviewerId: user.id, reviewerName: user.name, decision, comment } });
    return syncArtworkStatus(
      tx,
      orderId,
      actor,
      `${art.orderItem.productName} ${art.orderItem.pouchCode} v${art.version} ${decision === "APPROVED" ? "approved" : "needs changes"}`,
    );
  });

  if (decision === "CHANGES_REQUESTED") await notifyOrder("artwork.changes_requested", orderId, { comment: comment ?? "" });
  else if (to === "APPROVED") await notifyOrder("artwork.approved", orderId);
  refresh(orderId);
  return { ok: decision === "APPROVED" ? "Artwork approved" : "Changes requested. The partner has been told." };
}

async function gateFacts(orderId: string) {
  const order = await db.order.findUniqueOrThrow({ where: { id: orderId }, include: { customer: true } });
  const paid = await paidPaise(orderId);
  const facts = {
    termType: order.termType,
    advancePct: order.advancePct,
    totalPaise: order.totalPaise,
    paidPaise: paid,
    creditLimitPaise: order.customer.creditLimitPaise,
    otherOutstandingPaise: order.termType === "CREDIT" ? await outstandingPaise(order.customerId, orderId) : 0,
    fssaiHold: lacksFssai(order.customer) && (await getPartnerSetup()).noFssai === "hold",
  };
  return { order, facts };
}

/** Approves the latest version of every label on the order that is waiting for review, in one go. */
export async function approveAllArtwork(fd: FormData) {
  const user = await requireRole("ADMIN", "STAFF");
  const orderId = str(fd, "orderId");
  const items = await db.orderItem.findMany({
    where: { orderId, order: { status: { not: "CANCELLED" } } },
    include: { artworks: { orderBy: { version: "desc" }, take: 1 } },
  });
  const pending = items.flatMap((i) => (i.artworks[0]?.status === "PENDING" ? [{ item: i, art: i.artworks[0] }] : []));
  if (!pending.length) back(path(orderId), { error: "No labels are waiting for review" });

  const actor = { id: user.id, name: user.name };
  const { to } = await db.$transaction(async (tx) => {
    let result: { from: Status; to: Status } | null = null;
    for (const { item, art } of pending) {
      await tx.artwork.update({ where: { id: art.id }, data: { status: "APPROVED" } });
      await tx.artworkReview.create({ data: { artworkId: art.id, reviewerId: user.id, reviewerName: user.name, decision: "APPROVED", comment: null } });
      result = await syncArtworkStatus(tx, orderId, actor, `${item.productName} ${item.pouchCode} v${art.version} approved`);
    }
    return result!;
  });

  if (to === "APPROVED") await notifyOrder("artwork.approved", orderId);
  refresh(orderId);
  back(path(orderId), { ok: `${pending.length} label${pending.length === 1 ? "" : "s"} approved` });
}

/** Move an order one step on: production, packed, delivered. Dispatch has its own form. */
export async function advanceStatus(fd: FormData): Promise<SaveResult> {
  const user = await requireRole("ADMIN", "STAFF");
  const form = FORMS.statusNote(fd);
  if ("errors" in form) return form;
  const orderId = str(fd, "orderId");
  const to = str(fd, "to") as Status;
  const { order, facts } = await gateFacts(orderId);
  const from = order.status as Status;
  if (MANUAL_NEXT[from] !== to || to === "DISPATCHED") return { error: `Can’t move from ${STATUS_LABEL[from]} to ${STATUS_LABEL[to] ?? to}. Reload the page.` };
  if (to === "IN_PRODUCTION") {
    const blocker = productionBlocker(facts);
    if (blocker && fd.get("override") !== "on") return { error: `${blocker}. Tick “Start anyway” to go on.` };
  }
  await db.$transaction(async (tx) => {
    await tx.order.update({ where: { id: orderId }, data: { status: to } });
    if (to === "DELIVERED") await tx.dispatch.updateMany({ where: { orderId }, data: { deliveredAt: new Date() } });
    await logStatus(tx, orderId, from, to, { id: user.id, name: user.name }, form.data.note);
  });
  if (to === "IN_PRODUCTION") await notifyOrder("order.in_production", orderId);
  if (to === "DELIVERED") await notifyOrder("order.delivered", orderId);
  refresh(orderId);
  return { ok: `Moved to ${STATUS_LABEL[to]}` };
}

export async function dispatchOrder(fd: FormData): Promise<SaveResult> {
  const user = await requireRole("ADMIN", "STAFF");
  const form = FORMS.dispatch(fd);
  if ("errors" in form) return form;
  const { data } = form;
  const orderId = str(fd, "orderId");
  const { order, facts } = await gateFacts(orderId);
  if (order.status !== "PACKED") return { error: "Only packed orders can be dispatched. Reload the page." };
  if (data.dispatchedAt < midnightIST(dayIST(order.placedAt))) return { errors: { dispatchedAt: `The order was placed on ${formatShortDay(order.placedAt)}. This is before that.` } };
  const blocker = dispatchBlocker(facts);
  if (blocker && fd.get("override") !== "on") return { error: `${blocker}. Tick “Dispatch anyway” to go on.` };
  await db.$transaction(async (tx) => {
    await tx.dispatch.upsert({ where: { orderId }, update: data, create: { ...data, orderId } });
    await tx.order.update({ where: { id: orderId }, data: { status: "DISPATCHED" } });
    await logStatus(tx, orderId, "PACKED", "DISPATCHED", { id: user.id, name: user.name }, `${data.courier}${data.awb ? ` · AWB ${data.awb}` : ""}`);
  });
  await notifyOrder("order.dispatched", orderId);
  refresh(orderId);
  return { ok: "Dispatched. The partner has the tracking details." };
}

/** An advance can be paid before the order is placed, but not this long before. */
const EARLY_PAYMENT_DAYS = 180;

export async function recordPayment(fd: FormData): Promise<SaveResult> {
  const user = await requireRole("ADMIN", "STAFF");
  const form = FORMS.payment(fd);
  if ("errors" in form) return form;
  const { amount, receivedAt, method, reference, over } = form.data;
  const orderId = str(fd, "orderId");
  const order = await db.order.findUnique({ where: { id: orderId } });
  if (!order) return { error: "That order isn’t there any more" };
  if (order.status === "CANCELLED") return { error: "This order was cancelled, so payments can't be added to it" };
  if (receivedAt.getTime() < order.placedAt.getTime() - EARLY_PAYMENT_DAYS * 864e5) {
    return { errors: { receivedAt: `The order was placed on ${formatShortDay(order.placedAt)}, more than 6 months later. Check the year.` } };
  }
  const tooMuch = overDue(amount, Math.max(0, order.totalPaise - (await paidPaise(orderId))));
  if (tooMuch && !over) {
    // Someone may have recorded a payment since this page was opened.
    refresh(orderId);
    return { errors: { over: `${tooMuch} If that is right, tick the box.` } };
  }
  return saving(async () => {
    await db.payment.create({ data: { orderId, amountPaise: amount, method, reference, receivedAt, recordedById: user.id } });
    await notifyOrder("payment.recorded", orderId, { amount: formatPaise(amount) });
    refresh(orderId);
    return { ok: `${formatPaise(amount)} recorded` };
  });
}

export async function cancelOrder(fd: FormData): Promise<SaveResult> {
  const user = await requireRole("ADMIN");
  const form = FORMS.cancelOrder(fd);
  if ("errors" in form) return form;
  const { reason } = form.data;
  const orderId = str(fd, "orderId");
  const order = await db.order.findUniqueOrThrow({ where: { id: orderId } });
  if (!canCancel(order.status as Status)) return { error: "Orders in production or later can’t be cancelled" };
  await db.$transaction(async (tx) => {
    await tx.order.update({ where: { id: orderId }, data: { status: "CANCELLED" } });
    await logStatus(tx, orderId, order.status, "CANCELLED", { id: user.id, name: user.name }, reason);
  });
  refresh(orderId);
  return { ok: "Order cancelled" };
}

/** Removes a test order and its files. Real orders can only be cancelled. */
export async function deleteTestOrder(fd: FormData) {
  await requireRole("ADMIN", "STAFF");
  const id = str(fd, "orderId");
  const order = await db.order.findFirst({ where: { id, isTest: true }, include: { items: { include: { artworks: { select: { fileKey: true } } } } } });
  if (!order) back("/admin/testing", { error: "That test order no longer exists" });
  await db.order.delete({ where: { id: order.id } });
  await Promise.all(order.items.flatMap((i) => i.artworks).map((a) => removeFile(a.fileKey)));
  revalidatePath("/admin/testing");
  back("/admin/testing", { ok: `${order.number} deleted` });
}
