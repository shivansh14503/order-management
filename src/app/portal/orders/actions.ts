"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { getCatalog } from "@/lib/catalog";
import { db } from "@/lib/db";
import { notifyOrder } from "@/lib/notify";
import { logStatus, nextOrderNumber, syncArtworkStatus } from "@/lib/orders";
import { checkQuantity, lineTotal, orderTotals } from "@/lib/pricing";
import { moveFile } from "@/lib/storage";
import { customerCanUpload, type ArtworkState, type Status } from "@/lib/workflow";

const Placement = z.object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1), scale: z.number().min(0.2).max(2) });
const Artwork = z.object({ key: z.string(), name: z.string().max(200), mime: z.string(), size: z.number().int().nonnegative() });

const OrderInput = z.object({
  lines: z
    .array(
      z.object({
        productId: z.string(),
        pouchId: z.string(),
        quantity: z.number().int().positive(),
        artwork: Artwork.nullable(),
        placement: Placement,
      }),
    )
    .min(1, "Add at least one line")
    .max(20),
  brandName: z.string().trim().min(1, "Enter the brand name for the label").max(80),
  addressId: z.string().min(1, "Choose a delivery address"),
  notes: z.string().trim().max(1000).optional(),
  acceptTerms: z.literal(true, { message: "Please accept the order terms" }),
});

export type PlaceOrderResult = { error: string } | undefined;

export async function placeOrder(input: unknown): Promise<PlaceOrderResult> {
  const user = await requireRole("CUSTOMER");
  const customerId = user.customer!.id;
  const parsed = OrderInput.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Something is missing in the order" };
  const data = parsed.data;

  // Never trust prices from the browser: price everything again here.
  const [catalog, customer, address] = await Promise.all([
    getCatalog({ customerId }),
    db.customer.findUniqueOrThrow({ where: { id: customerId }, include: { paymentTerm: true } }),
    db.address.findFirst({ where: { id: data.addressId, customerId } }),
  ]);
  if (!address) return { error: "Choose one of your delivery addresses" };
  const term = customer.paymentTerm ?? (await db.paymentTerm.findFirst({ where: { isDefault: true, active: true } }));
  if (!term) return { error: "Your account has no payment term yet. Please contact SnoBite." };

  type Priced = {
    l: (typeof data.lines)[number];
    product: (typeof catalog.products)[number];
    pouch: (typeof catalog.pouches)[number];
    option: (typeof catalog.products)[number]["options"][number];
    lineTotalPaise: number;
  };
  const lines: Priced[] = [];
  for (const [i, l] of data.lines.entries()) {
    const product = catalog.products.find((p) => p.id === l.productId);
    const pouch = catalog.pouches.find((p) => p.id === l.pouchId);
    const option = product?.options.find((o) => o.pouchId === l.pouchId);
    if (!product || !pouch || !option) return { error: `Line ${i + 1} is no longer available. Please pick it again.` };
    const qtyErr = checkQuantity(l.quantity, pouch);
    if (qtyErr) return { error: `${product.name} ${pouch.code}: ${qtyErr}` };
    if (l.artwork && !l.artwork.key.startsWith(`tmp/${user.id}/`)) return { error: "Please upload the label again" };
    lines.push({ l, product, pouch, option, lineTotalPaise: lineTotal(option.price.unitPricePaise, l.quantity) });
  }
  const totals = orderTotals(lines.map((x) => ({ lineTotalPaise: x.lineTotalPaise, gstBps: x.product.gstBps })));

  const actor = { id: user.id, name: user.name };
  const order = await db.$transaction(async (tx) => {
    const number = await nextOrderNumber(tx);
    await tx.customerBrand.upsert({
      where: { customerId_name: { customerId, name: data.brandName } },
      update: {},
      create: { customerId, name: data.brandName },
    });
    const created = await tx.order.create({
      data: {
        number,
        customerId,
        brandName: data.brandName,
        termName: term.name,
        termType: term.type,
        advancePct: term.advancePct,
        creditDays: term.creditDays,
        shipTo: {
          label: address.label,
          line1: address.line1,
          line2: address.line2,
          city: address.city,
          state: address.state,
          pincode: address.pincode,
          phone: address.phone,
        },
        notes: data.notes || null,
        ...totals,
        placedById: user.id,
        items: {
          create: lines.map(({ l, product, pouch, option, lineTotalPaise }) => ({
            productId: product.id,
            pouchId: pouch.id,
            productName: product.name,
            pouchCode: pouch.code,
            labelCode: pouch.labelCode,
            fillGrams: option.fillGrams,
            ratePerKgPaise: option.price.ratePerKgPaise,
            pouchRatePaise: option.price.pouchRatePaise,
            labelRatePaise: option.price.labelRatePaise,
            shippingRatePaise: option.price.shippingRatePaise,
            unitPricePaise: option.price.unitPricePaise,
            quantity: l.quantity,
            lineTotalPaise,
            hsnCode: product.hsnCode,
            gstBps: product.gstBps,
          })),
        },
      },
      include: { items: true },
    });
    await logStatus(tx, created.id, null, "PLACED", actor, "Order placed");
    return created;
  });

  // Claim uploaded files, then record them as version 1 of each line's artwork.
  for (const [i, item] of order.items.entries()) {
    const art = lines[i].l.artwork;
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
  revalidatePath("/portal");
  revalidatePath("/admin");
  redirect(`/portal/orders/${order.id}?ok=${encodeURIComponent(`Order ${order.number} placed. Thank you!`)}`);
}

/** Partner uploads a new artwork version for one line. */
export async function uploadArtworkVersion(input: unknown): Promise<PlaceOrderResult> {
  const user = await requireRole("CUSTOMER");
  const parsed = z.object({ orderItemId: z.string(), artwork: Artwork, placement: Placement }).safeParse(input);
  if (!parsed.success) return { error: "Please choose a file" };
  const { orderItemId, artwork, placement } = parsed.data;
  if (!artwork.key.startsWith(`tmp/${user.id}/`)) return { error: "Please upload the label again" };

  const item = await db.orderItem.findFirst({
    where: { id: orderItemId, order: { customerId: user.customer!.id } },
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
  revalidatePath(`/portal/orders/${item.orderId}`);
}
