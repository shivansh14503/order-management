"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatPaise } from "@/lib/format";
import { back, dateIST, optStr, paise, str } from "@/lib/forms";
import { notifyOrder } from "@/lib/notify";
import { lacksFssai } from "@/lib/onboarding";
import { getPartnerSetup } from "@/lib/partner-setup";
import { logStatus, outstandingPaise, paidPaise, syncArtworkStatus } from "@/lib/orders";
import { removeFile } from "@/lib/storage";
import { canCancel, dispatchBlocker, MANUAL_NEXT, productionBlocker, STATUS_LABEL, type Status } from "@/lib/workflow";

const path = (id: string) => `/admin/orders/${id}`;

function refresh(orderId: string) {
  revalidatePath(path(orderId));
  revalidatePath("/admin/orders");
  revalidatePath("/admin");
}

export async function reviewArtwork(fd: FormData) {
  const user = await requireRole("ADMIN", "STAFF");
  const artworkId = str(fd, "artworkId");
  const decision = str(fd, "decision") === "APPROVED" ? "APPROVED" : "CHANGES_REQUESTED";
  const comment = optStr(fd, "comment");

  const art = await db.artwork.findUnique({
    where: { id: artworkId },
    include: { orderItem: { include: { order: { select: { status: true } }, artworks: { orderBy: { version: "desc" }, take: 1 } } } },
  });
  if (!art) back("/admin/orders", { error: "Artwork not found" });
  const orderId = art.orderItem.orderId;
  if (art.orderItem.order.status === "CANCELLED") back(path(orderId), { error: "This order was cancelled, so its labels can't be reviewed" });
  if (art.orderItem.artworks[0]?.id !== art.id) back(path(orderId), { error: "Only the latest version can be reviewed" });
  if (art.status !== "PENDING") back(path(orderId), { error: "This version has already been reviewed" });
  if (decision === "CHANGES_REQUESTED" && !comment) back(path(orderId), { error: "Tell the partner what to change" });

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
  back(path(orderId), { ok: decision === "APPROVED" ? "Artwork approved" : "Changes requested. The partner has been told." });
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

/** Move an order one step on: production, packed, delivered. Dispatch has its own form. */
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

export async function advanceStatus(fd: FormData) {
  const user = await requireRole("ADMIN", "STAFF");
  const orderId = str(fd, "orderId");
  const to = str(fd, "to") as Status;
  const { order, facts } = await gateFacts(orderId);
  const from = order.status as Status;
  if (MANUAL_NEXT[from] !== to || to === "DISPATCHED") back(path(orderId), { error: `Can't move from ${STATUS_LABEL[from]} to ${STATUS_LABEL[to] ?? to}` });
  if (to === "IN_PRODUCTION") {
    const blocker = productionBlocker(facts);
    if (blocker && fd.get("override") !== "on") back(path(orderId), { error: `${blocker}. Tick “start anyway” to override.` });
  }
  const note = optStr(fd, "note");
  await db.$transaction(async (tx) => {
    await tx.order.update({ where: { id: orderId }, data: { status: to } });
    if (to === "DELIVERED") await tx.dispatch.updateMany({ where: { orderId }, data: { deliveredAt: new Date() } });
    await logStatus(tx, orderId, from, to, { id: user.id, name: user.name }, note);
  });
  if (to === "IN_PRODUCTION") await notifyOrder("order.in_production", orderId);
  if (to === "DELIVERED") await notifyOrder("order.delivered", orderId);
  refresh(orderId);
  back(path(orderId), { ok: `Moved to ${STATUS_LABEL[to]}` });
}

export async function dispatchOrder(fd: FormData) {
  const user = await requireRole("ADMIN", "STAFF");
  const orderId = str(fd, "orderId");
  const { order, facts } = await gateFacts(orderId);
  if (order.status !== "PACKED") back(path(orderId), { error: "Only packed orders can be dispatched" });
  const blocker = dispatchBlocker(facts);
  if (blocker && fd.get("override") !== "on") back(path(orderId), { error: `${blocker}. Tick “dispatch anyway” to override.` });
  const courier = str(fd, "courier");
  const trackingUrl = optStr(fd, "trackingUrl");
  if (!courier) back(path(orderId), { error: "Enter the courier" });
  if (trackingUrl && !/^https?:\/\//.test(trackingUrl)) back(path(orderId), { error: "The tracking link must start with https://" });
  const dispatchedAt = dateIST(fd, "dispatchedAt") ?? new Date();
  const data = { courier, awb: optStr(fd, "awb"), trackingUrl, dispatchedAt };
  await db.$transaction(async (tx) => {
    await tx.dispatch.upsert({ where: { orderId }, update: data, create: { ...data, orderId } });
    await tx.order.update({ where: { id: orderId }, data: { status: "DISPATCHED" } });
    await logStatus(tx, orderId, "PACKED", "DISPATCHED", { id: user.id, name: user.name }, `${courier}${data.awb ? ` · AWB ${data.awb}` : ""}`);
  });
  await notifyOrder("order.dispatched", orderId);
  refresh(orderId);
  back(path(orderId), { ok: "Dispatched. The partner has the tracking details." });
}

export async function recordPayment(fd: FormData) {
  const user = await requireRole("ADMIN", "STAFF");
  const orderId = str(fd, "orderId");
  const amount = paise(fd, "amount");
  const receivedAt = dateIST(fd, "receivedAt");
  const method = str(fd, "method") || "Not stated";
  if (!amount || amount <= 0) back(path(orderId), { error: "Enter the amount received in rupees" });
  if (!receivedAt) back(path(orderId), { error: "Enter the date it was received" });
  if (!(await db.order.count({ where: { id: orderId, status: { not: "CANCELLED" } } }))) back(path(orderId), { error: "This order was cancelled, so payments can't be added to it" });
  await db.payment.create({
    data: { orderId, amountPaise: amount, method, reference: optStr(fd, "reference"), note: optStr(fd, "note"), receivedAt, recordedById: user.id },
  });
  await notifyOrder("payment.recorded", orderId, { amount: formatPaise(amount) });
  refresh(orderId);
  back(path(orderId), { ok: `${formatPaise(amount)} recorded` });
}

export async function cancelOrder(fd: FormData) {
  const user = await requireRole("ADMIN");
  const orderId = str(fd, "orderId");
  const reason = str(fd, "reason");
  const order = await db.order.findUniqueOrThrow({ where: { id: orderId } });
  if (!canCancel(order.status as Status)) back(path(orderId), { error: "Orders in production or later can't be cancelled" });
  if (!reason) back(path(orderId), { error: "Give a reason for cancelling" });
  await db.$transaction(async (tx) => {
    await tx.order.update({ where: { id: orderId }, data: { status: "CANCELLED" } });
    await logStatus(tx, orderId, order.status, "CANCELLED", { id: user.id, name: user.name }, reason);
  });
  refresh(orderId);
  back(path(orderId), { ok: "Order cancelled" });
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
