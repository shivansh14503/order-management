"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireRole, type CurrentUser } from "@/lib/auth";
import { getCatalog } from "@/lib/catalog";
import { db } from "@/lib/db";
import type { SaveResult } from "@/lib/forms";
import { FORMS } from "@/lib/form-checks";
import { MAX_LINES } from "@/lib/limits";
import { notifyOrder } from "@/lib/notify";
import { logStatus, nextOrderNumber, syncArtworkStatus } from "@/lib/orders";
import { lacksFssai } from "@/lib/onboarding";
import { getPartnerSetup } from "@/lib/partner-setup";
import { checkDelivery } from "@/lib/party";
import { getPartyDetails } from "@/lib/party-details";
import { priceLines } from "@/lib/line-price";
import { logMrp } from "@/lib/mrp";
import { checkBulkKg, checkFillGrams, checkMrp, checkQuantity, checkTotal, lineTotal, orderTotals, rupeesToPaise } from "@/lib/pricing";
import { getSettings } from "@/lib/settings";
import { confirmUpload, moveFile } from "@/lib/storage";
import { cleanText } from "@/lib/validate";
import { customerCanUpload, isArtworkStage, type ArtworkState, type Status } from "@/lib/workflow";

const Placement = z.object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1), scale: z.number().min(0.2).max(2) });
/** A label that was uploaded but isn't on an order yet. What it is and how big is looked up where it is stored. */
const Label = z.object({ key: z.string().regex(/^tmp\/[\w-]+\/[\w-]+\.(png|jpg|pdf)$/), name: z.string().max(200) });
/** A group of boxes, each checked by the rules of its form. */
const Boxes = z.record(z.string(), z.unknown());

/** Said when something arrives that our own pages don't send. */
const BROKEN = "Part of the order didn’t arrive. Reload the page and try again.";
const TOO_MANY = `One order can have up to ${MAX_LINES} fruits. Place another order for the rest.`;
const ACCEPTED = z.literal(true, { message: "Tick the box to accept the order terms" });

const OrderInput = z.object({
  lines: z
    .array(
      z.object({
        productId: z.string(),
        pouchId: z.string(),
        fillGrams: z.number(),
        quantity: z.number(),
        artwork: Label.nullable(),
        mrpPaise: z.number().nullable(),
        placement: Placement,
      }),
    )
    .min(1, "Add at least one fruit")
    .max(MAX_LINES, TOO_MANY),
  billTo: Boxes,
  shipTo: Boxes,
  notes: z.unknown(),
  acceptTerms: ACCEPTED,
});

/** Reads what the browser sent, or gives one message for what is wrong with it. */
function read<T>(schema: z.ZodType<T>, input: unknown): { data: T } | { error: string } {
  const res = schema.safeParse(input, { error: () => BROKEN });
  return res.success ? { data: res.data } : { error: res.error.issues[0]?.message ?? BROKEN };
}

/** A label this person uploaded, checked where it is stored. */
async function uploadedLabel(label: z.output<typeof Label>, userId: string) {
  const file = label.key.startsWith(`tmp/${userId}/`) ? await confirmUpload(label.key) : null;
  return file?.ok ? { ...label, name: cleanText(label.name) || "label", mime: file.mime, size: file.size } : null;
}

/**
 * Who an order is for. A partner always orders for their own company. The team
 * can only place test orders, for the partner they picked under Test orders.
 */
function orderingFor(user: CurrentUser, testCustomerId: string | null): { customerId: string; isTest: boolean } | { error: string } {
  if (user.role === "CUSTOMER") return { customerId: user.customer!.id, isTest: false };
  return testCustomerId ? { customerId: testCustomerId, isTest: true } : { error: "Choose a partner under Test orders first" };
}

/** Settings can keep ordering closed until a partner adds their FSSAI number. Test orders are let through. */
async function orderingClosed(customer: { hasFssai: boolean | null; fssaiNumber: string | null }, isTest: boolean): Promise<string | null> {
  if (isTest || !lacksFssai(customer) || (await getPartnerSetup()).noFssai !== "block") return null;
  return "Add your FSSAI number on your Profile page to start ordering";
}

/** Send whoever placed the order to it, on their own side of the portal. */
function openPlacedOrder(order: { id: string; number: string }, isTest: boolean): never {
  if (isTest) {
    revalidatePath("/admin/testing");
    redirect(`/admin/orders/${order.id}?ok=${encodeURIComponent(`Test order ${order.number} placed`)}`);
  }
  revalidatePath("/portal");
  revalidatePath("/admin");
  redirect(`/portal/orders/${order.id}?ok=${encodeURIComponent(`Order ${order.number} placed. Thank you!`)}`);
}

/** The order lines `user` may change: a partner's own, or any for the team (`testOnly`: only on test orders). */
function itemScope(user: CurrentUser, testOnly = false) {
  if (user.role === "CUSTOMER") return { customerId: user.customer!.id, isTest: false };
  return testOnly ? { isTest: true } : {};
}

function refreshOrder(orderId: string) {
  revalidatePath(`/portal/orders/${orderId}`);
  revalidatePath(`/admin/orders/${orderId}`);
}

export async function placeOrder(input: unknown, testCustomerId: string | null = null): Promise<SaveResult> {
  const user = await requireRole("CUSTOMER", "ADMIN", "STAFF");
  const target = orderingFor(user, testCustomerId);
  if ("error" in target) return target;
  const { customerId, isTest } = target;
  const sent = read(OrderInput, input);
  if ("error" in sent) return sent;
  const { data } = sent;
  // The same checks as on the billing and shipping step.
  const delivery = checkDelivery({ billTo: data.billTo, shipTo: data.shipTo, notes: data.notes });
  if ("errors" in delivery) {
    const [[box, message]] = Object.entries(delivery.errors);
    return { error: `${box.startsWith("bill_") ? "Billing details: " : box.startsWith("ship_") ? "Shipping details: " : ""}${message}` };
  }
  const { billTo, shipTo, notes } = delivery.data;

  // Never trust prices from the browser: price everything again here.
  const [catalog, customer] = await Promise.all([
    getCatalog({ customerId }),
    db.customer.findUnique({ where: { id: customerId }, include: { paymentTerm: true } }),
  ]);
  if (!customer) return { error: "That partner no longer exists" };
  const closed = await orderingClosed(customer, isTest);
  if (closed) return { error: closed };
  if (customer.type === "BULK") return { error: "This account orders in bulk. Please use the bulk order form." };
  const term = customer.paymentTerm ?? (await db.paymentTerm.findFirst({ where: { isDefault: true, active: true } }));
  if (!term) return { error: "Your account has no payment term yet. Please contact SnoBite." };

  type Checked = {
    l: (typeof data.lines)[number];
    label: Awaited<ReturnType<typeof uploadedLabel>>;
    product: (typeof catalog.products)[number];
    pouch: (typeof catalog.pouches)[number];
    /** The rate per kg before the order's weight lowered it. */
    usualRatePerKgPaise: number;
  };
  const checked: Checked[] = [];
  for (const [i, l] of data.lines.entries()) {
    const product = catalog.products.find((p) => p.id === l.productId);
    const pouch = catalog.pouches.find((p) => p.id === l.pouchId);
    const option = product?.options.find((o) => o.pouchId === l.pouchId);
    if (!product || !pouch || !option) return { error: `Line ${i + 1} is no longer available. Please pick it again.` };
    const qtyErr = checkQuantity(l.quantity, pouch);
    if (qtyErr) return { error: `${product.name} ${pouch.code}: ${qtyErr}` };
    const fillErr = checkFillGrams(l.fillGrams, option.rule);
    if (fillErr) return { error: `${product.name} ${pouch.code}: ${fillErr}` };
    const label = l.artwork && (await uploadedLabel(l.artwork, user.id));
    if (l.artwork && !label) return { error: `${product.name} ${pouch.code}: the label isn’t there any more. Take this fruit off the order and add it again.` };
    const mrpErr = l.mrpPaise == null ? null : checkMrp(l.mrpPaise);
    if (mrpErr) return { error: `${product.name} ${pouch.code}: ${mrpErr}` };
    checked.push({ l, label, product, pouch, usualRatePerKgPaise: option.price.ratePerKgPaise });
  }
  // Priced together: all of a fruit on the order counts towards its weight rates.
  const prices = priceLines(data.lines, catalog, shipTo.state);
  const lines = checked.map(({ usualRatePerKgPaise, ...line }, i) => ({
    ...line,
    price: prices[i],
    baseRatePerKgPaise: prices[i].ratePerKgPaise < usualRatePerKgPaise ? usualRatePerKgPaise : null,
    lineTotalPaise: lineTotal(prices[i].unitPricePaise, line.l.quantity),
  }));
  const totals = orderTotals(lines.map((x) => ({ lineTotalPaise: x.lineTotalPaise, gstBps: x.product.gstBps })));
  const tooMuch = checkTotal(totals.totalPaise);
  if (tooMuch) return { error: tooMuch };

  const actor = { id: user.id, name: user.name };
  const order = await db.$transaction(async (tx) => {
    const number = await nextOrderNumber(tx, "WHITE_LABEL", isTest);
    const created = await tx.order.create({
      data: {
        number,
        isTest,
        customerId,
        termName: term.name,
        termType: term.type,
        advancePct: term.advancePct,
        creditDays: term.creditDays,
        // `label` keeps older readers of shipTo working.
        shipTo: { label: shipTo.name, ...shipTo },
        billTo,
        notes: notes || null,
        ...totals,
        placedById: user.id,
        items: {
          create: lines.map(({ l, product, pouch, price, baseRatePerKgPaise, lineTotalPaise }) => ({
            productId: product.id,
            pouchId: pouch.id,
            productName: product.name,
            pouchCode: pouch.code,
            labelCode: pouch.labelCode,
            fillGrams: price.fillGrams,
            ratePerKgPaise: price.ratePerKgPaise,
            baseRatePerKgPaise,
            pouchRatePaise: price.pouchRatePaise,
            labelRatePaise: price.labelRatePaise,
            shippingRatePaise: price.shippingRatePaise,
            unitPricePaise: price.unitPricePaise,
            quantity: l.quantity,
            lineTotalPaise,
            hsnCode: product.hsnCode,
            gstBps: product.gstBps,
            mrpPaise: l.mrpPaise,
          })),
        },
      },
      include: { items: true },
    });
    await logStatus(tx, created.id, null, "PLACED", actor, isTest ? "Test order placed" : "Order placed");
    for (const { l, product, pouch } of lines) {
      if (l.mrpPaise == null) continue;
      await logMrp(
        tx,
        { customerId, orderId: created.id, productId: product.id, pouchId: pouch.id, productName: product.name, pouchCode: pouch.code, fillGrams: l.fillGrams, isTest, oldPaise: null, newPaise: l.mrpPaise },
        actor,
      );
    }
    return created;
  });

  // Claim uploaded files, then record them as version 1 of each line's artwork.
  for (const [i, item] of order.items.entries()) {
    const art = lines[i].label;
    if (!art) continue;
    const key = await moveFile(art.key, `artwork/${order.id}`);
    await db.artwork.create({
      data: {
        orderItemId: item.id,
        version: 1,
        fileKey: key,
        fileName: art.name,
        mimeType: art.mime,
        sizeBytes: art.size,
        placeX: lines[i].l.placement.x,
        placeY: lines[i].l.placement.y,
        scale: lines[i].l.placement.scale,
        uploadedById: user.id,
      },
    });
  }
  await db.$transaction((tx) => syncArtworkStatus(tx, order.id, actor, "Artwork received"));

  await notifyOrder("order.placed", order.id);
  openPlacedOrder(order, isTest);
}

/** A partner uploads a new artwork version for one line. The team can do the partner's part on a test order. */
export async function uploadArtworkVersion(input: unknown): Promise<SaveResult> {
  const user = await requireRole("CUSTOMER", "ADMIN", "STAFF");
  const parsed = z.object({ orderItemId: z.string(), artwork: Label, placement: Placement }).safeParse(input);
  if (!parsed.success) return { error: "Please choose a file" };
  const { orderItemId, placement } = parsed.data;
  const artwork = await uploadedLabel(parsed.data.artwork, user.id);
  if (!artwork) return { error: "Please upload the label again" };

  const item = await db.orderItem.findFirst({
    where: { id: orderItemId, order: itemScope(user, true) },
    include: { order: true, artworks: { orderBy: { version: "desc" }, take: 1 } },
  });
  if (!item) return { error: "That order line wasn't found" };
  const latest = (item.artworks[0]?.status as ArtworkState | undefined) ?? null;
  if (!customerCanUpload(item.order.status as Status, latest)) return { error: "This artwork is already with our team" };

  const key = await moveFile(artwork.key, `artwork/${item.orderId}`);
  const actor = { id: user.id, name: user.name };
  await db.$transaction(async (tx) => {
    await tx.artwork.create({
      data: {
        orderItemId,
        version: (item.artworks[0]?.version ?? 0) + 1,
        fileKey: key,
        fileName: artwork.name,
        mimeType: artwork.mime,
        sizeBytes: artwork.size,
        placeX: placement.x,
        placeY: placement.y,
        scale: placement.scale,
        uploadedById: user.id,
      },
    });
    await syncArtworkStatus(tx, item.orderId, actor, `New artwork for ${item.productName} ${item.pouchCode}`);
  });
  await notifyOrder("artwork.uploaded", item.orderId);
  refreshOrder(item.orderId);
  return { ok: "Label sent for review" };
}

/** Sets or changes the MRP on one order line, until production starts. Every change goes in the MRP log. */
export async function setItemMrp(orderItemId: string, rupees: string): Promise<SaveResult> {
  const user = await requireRole("CUSTOMER", "ADMIN", "STAFF");
  const newPaise = rupeesToPaise(String(rupees));
  const err = checkMrp(newPaise);
  if (err || newPaise == null) return { error: err ?? "Enter the MRP" };
  const item = await db.orderItem.findFirst({ where: { id: String(orderItemId), order: itemScope(user) }, include: { order: true } });
  if (!item?.pouchId) return { error: "That order line wasn't found" };
  if (!isArtworkStage(item.order.status as Status)) return { error: "Production has started, so the MRP can't be changed" };
  const { pouchId, productId, productName, pouchCode, fillGrams, orderId, mrpPaise: oldPaise } = item;
  const { customerId, isTest } = item.order;
  await db.$transaction(async (tx) => {
    await tx.orderItem.update({ where: { id: item.id }, data: { mrpPaise: newPaise } });
    await logMrp(tx, { customerId, orderId, productId, pouchId, productName, pouchCode, fillGrams, isTest, oldPaise, newPaise }, { id: user.id, name: user.name });
  });
  refreshOrder(orderId);
  // The page shows "Saved" next to the MRP itself.
  return { ok: "" };
}

const BulkInput = z.object({
  lines: z
    .array(z.object({ productId: z.string(), kg: z.number() }))
    .min(1, "Add at least one fruit")
    .max(MAX_LINES, TOO_MANY)
    .refine((lines) => new Set(lines.map((l) => l.productId)).size === lines.length, "Each fruit can be on a bulk order once"),
  addressId: z.string().min(1, "Choose a delivery address"),
  notes: z.unknown(),
  acceptTerms: ACCEPTED,
});

/** Bulk (per kg, no label) order. No artwork step, so it starts approved. */
export async function placeBulkOrder(input: unknown, testCustomerId: string | null = null): Promise<SaveResult> {
  const user = await requireRole("CUSTOMER", "ADMIN", "STAFF");
  const target = orderingFor(user, testCustomerId);
  if ("error" in target) return target;
  const { customerId, isTest } = target;
  const sent = read(BulkInput, input);
  if ("error" in sent) return sent;
  const { data } = sent;
  const extra = FORMS.orderNotes({ notes: data.notes });
  if ("errors" in extra) return extra;

  const [catalog, customer, address, settings, party] = await Promise.all([
    getCatalog({ customerId }),
    db.customer.findUniqueOrThrow({ where: { id: customerId }, include: { paymentTerm: true } }),
    db.address.findFirst({ where: { id: data.addressId, customerId } }),
    getSettings(),
    getPartyDetails(customerId),
  ]);
  if (customer.type !== "BULK") return { error: "Bulk ordering isn't open on your account" };
  const closed = await orderingClosed(customer, isTest);
  if (closed) return { error: closed };
  if (!address) return { error: "Choose one of your delivery addresses" };
  const term = customer.paymentTerm ?? (await db.paymentTerm.findFirst({ where: { isDefault: true, active: true } }));
  if (!term) return { error: "Your account has no payment term yet. Please contact SnoBite." };
  const rule = { minKg: Number(settings.bulkMinKg) || 1, stepKg: Number(settings.bulkStepKg) || 1 };

  const lines: { product: (typeof catalog.products)[number]; kg: number; rate: number; lineTotalPaise: number }[] = [];
  for (const l of data.lines) {
    const product = catalog.products.find((p) => p.id === l.productId);
    if (!product || product.bulkRatePerKgPaise == null) return { error: "One of the fruits is no longer available in bulk" };
    const err = checkBulkKg(l.kg, rule);
    if (err) return { error: `${product.name}: ${err}` };
    lines.push({ product, kg: l.kg, rate: product.bulkRatePerKgPaise, lineTotalPaise: lineTotal(product.bulkRatePerKgPaise, l.kg) });
  }
  const totals = orderTotals(lines.map((x) => ({ lineTotalPaise: x.lineTotalPaise, gstBps: x.product.gstBps })));
  const tooMuch = checkTotal(totals.totalPaise);
  if (tooMuch) return { error: tooMuch };
  const actor = { id: user.id, name: user.name };

  const order = await db.$transaction(async (tx) => {
    const number = await nextOrderNumber(tx, "BULK", isTest);
    const created = await tx.order.create({
      data: {
        number,
        type: "BULK",
        isTest,
        customerId,
        status: "APPROVED",
        termName: term.name,
        termType: term.type,
        advancePct: term.advancePct,
        creditDays: term.creditDays,
        shipTo: {
          label: address.label,
          name: address.name || customer.contactName || customer.companyName,
          line1: address.line1,
          line2: address.line2,
          city: address.city,
          state: address.state,
          pincode: address.pincode,
          phone: address.phone || customer.phone,
        },
        billTo: party.billTo,
        notes: extra.data.notes,
        ...totals,
        placedById: user.id,
        items: {
          create: lines.map((x) => ({
            productId: x.product.id,
            pouchId: null,
            unit: "kg",
            productName: x.product.name,
            pouchCode: "Bulk",
            labelCode: null,
            fillGrams: 1000,
            ratePerKgPaise: x.rate,
            pouchRatePaise: 0,
            labelRatePaise: 0,
            shippingRatePaise: 0,
            unitPricePaise: x.rate,
            quantity: x.kg,
            lineTotalPaise: x.lineTotalPaise,
            hsnCode: x.product.hsnCode,
            gstBps: x.product.gstBps,
          })),
        },
      },
    });
    await logStatus(tx, created.id, null, "APPROVED", actor, "Bulk order placed (no artwork needed)");
    return created;
  });

  await notifyOrder("order.placed", order.id);
  openPlacedOrder(order, isTest);
}
