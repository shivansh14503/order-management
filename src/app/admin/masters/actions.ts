"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { back, dateIST, int, optStr, paise, str } from "@/lib/forms";
import { checkFillRange } from "@/lib/pricing";

const PASTELS = ["pineapple", "mango", "orange", "strawberry", "kiwi", "apple", "banana"];

function done(tab: string, ok: string): never {
  revalidatePath("/admin/masters");
  revalidatePath("/portal/orders/new");
  back(`/admin/masters?tab=${tab}`, { ok });
}

/** Add a new dated rate for a product, pouch, label or shipping. Old rows stay as history. */
export async function addRate(fd: FormData) {
  const user = await requireRole("ADMIN");
  const kind = str(fd, "kind");
  const id = str(fd, "id");
  const tab = str(fd, "tab") || "products";
  const amount = paise(fd, "amount");
  const from = dateIST(fd, "effectiveFrom");
  if (amount == null || amount <= 0) back(`/admin/masters?tab=${tab}`, { error: "Enter a rate in rupees, like 5 or 3.50" });
  if (!from) back(`/admin/masters?tab=${tab}`, { error: "Pick the date the rate starts" });

  const base = { effectiveFrom: from, createdById: user.id };
  switch (kind) {
    case "product":
      await db.productRate.create({ data: { ...base, productId: id, ratePerKgPaise: amount } });
      break;
    case "bulk":
      await db.productBulkRate.create({ data: { ...base, productId: id, ratePerKgPaise: amount } });
      break;
    case "pouch":
      await db.pouchRate.create({ data: { ...base, pouchId: id, ratePaise: amount } });
      break;
    case "label":
      await db.labelRate.create({ data: { ...base, labelSpecId: id, ratePaise: amount } });
      break;
    case "shipping":
      await db.shippingRate.create({ data: { ...base, pouchId: id, ratePaise: amount } });
      break;
    default:
      back(`/admin/masters?tab=${tab}`, { error: "Unknown rate type" });
  }
  done(tab, "Rate saved. Orders already placed keep their old rate.");
}

export async function saveProduct(fd: FormData) {
  await requireRole("ADMIN");
  const id = str(fd, "id");
  const name = str(fd, "name");
  const gstPct = str(fd, "gstPct");
  const pastel = str(fd, "pastel");
  if (!name) back("/admin/masters?tab=products", { error: "Product name is required" });
  if (!/^\d+(\.\d{1,2})?$/.test(gstPct)) back("/admin/masters?tab=products", { error: "GST % must be a number like 5 or 12" });
  const data = {
    name,
    hsnCode: optStr(fd, "hsnCode"),
    gstBps: Math.round(Number(gstPct) * 100),
    pastel: PASTELS.includes(pastel) ? pastel : "banana",
    sortOrder: int(fd, "sortOrder") ?? 0,
    active: fd.get("active") === "on",
  };
  try {
    if (id) {
      await db.product.update({ where: { id }, data });
    } else {
      const rate = paise(fd, "ratePerKg");
      const from = dateIST(fd, "effectiveFrom");
      if (rate == null || rate <= 0 || !from) back("/admin/masters?tab=products", { error: "New products need a rate per kg and a start date" });
      await db.product.create({ data: { ...data, rates: { create: { ratePerKgPaise: rate, effectiveFrom: from } } } });
    }
  } catch (e) {
    if ((e as { code?: string }).code === "P2002") back("/admin/masters?tab=products", { error: `A product called ${name} already exists` });
    throw e;
  }
  done("products", id ? `${name} updated` : `${name} added. Set its fill weights next.`);
}

export async function savePouch(fd: FormData) {
  await requireRole("ADMIN");
  const id = str(fd, "id");
  const minQty = int(fd, "minQty");
  const qtyStep = int(fd, "qtyStep");
  if (!minQty || !qtyStep) back("/admin/masters?tab=packs", { error: "Minimum quantity and step must be whole numbers above 0" });
  const pct = (k: string) => {
    const n = Number(str(fd, k));
    return Number.isFinite(n) && n >= 0 && n <= 100 ? n / 100 : null;
  };
  const [x, y, w, h] = [pct("zoneX"), pct("zoneY"), pct("zoneW"), pct("zoneH")];
  if (x == null || y == null || !w || !h || x + w > 1.0001 || y + h > 1.0001) {
    back("/admin/masters?tab=packs", { error: "The label zone must fit inside the pouch (percentages from 0 to 100)" });
  }
  const fillMode = str(fd, "fillMode") === "ADJUSTABLE" ? "ADJUSTABLE" : "FIXED";
  const minFillGrams = int(fd, "minFillGrams");
  const maxFillGrams = int(fd, "maxFillGrams");
  const fillStepGrams = int(fd, "fillStepGrams") ?? 5;
  if (fillMode === "ADJUSTABLE") {
    const err = checkFillRange(minFillGrams ?? 0, maxFillGrams ?? 0, fillStepGrams);
    if (err) back("/admin/masters?tab=packs", { error: err });
  }
  await db.pouch.update({
    where: { id },
    data: {
      minQty,
      qtyStep,
      zoneX: x,
      zoneY: y,
      zoneW: w,
      zoneH: h,
      active: fd.get("active") === "on",
      fillMode,
      minFillGrams,
      maxFillGrams,
      fillStepGrams: fillStepGrams > 0 ? fillStepGrams : 5,
    },
  });
  done("packs", "Pouch saved");
}

/** Save the whole product × pouch fill-weight matrix. Empty cell = not offered. */
export async function saveFills(fd: FormData) {
  await requireRole("ADMIN");
  const [products, pouches] = await Promise.all([db.product.findMany(), db.pouch.findMany()]);
  const ops = [];
  for (const prod of products) {
    for (const pouch of pouches) {
      const key = `fill:${prod.id}:${pouch.id}`;
      if (!fd.has(key)) continue;
      const raw = str(fd, key);
      const where = { productId_pouchId: { productId: prod.id, pouchId: pouch.id } };
      if (raw === "") {
        ops.push(db.productPouchFill.deleteMany({ where: { productId: prod.id, pouchId: pouch.id } }));
        continue;
      }
      const grams = Number(raw);
      if (!Number.isInteger(grams) || grams <= 0 || grams > 100_000) {
        back("/admin/masters?tab=fills", { error: `${prod.name} in ${pouch.code}: enter whole grams, or leave empty` });
      }
      ops.push(db.productPouchFill.upsert({ where, update: { fillGrams: grams }, create: { productId: prod.id, pouchId: pouch.id, fillGrams: grams } }));
    }
  }
  await db.$transaction(ops);
  done("fills", "Fill weights saved");
}

export async function saveTerm(fd: FormData) {
  await requireRole("ADMIN");
  const id = str(fd, "id");
  const name = str(fd, "name");
  const type = str(fd, "type");
  if (!name || !["ADVANCE", "SPLIT", "CREDIT"].includes(type)) back("/admin/masters?tab=terms", { error: "Give the term a name and type" });
  const advancePct = type === "ADVANCE" ? 100 : type === "CREDIT" ? 0 : int(fd, "advancePct");
  if (advancePct == null || advancePct < 0 || advancePct > 100) back("/admin/masters?tab=terms", { error: "Advance % must be 0 to 100" });
  const creditDays = type === "CREDIT" ? int(fd, "creditDays") : null;
  if (type === "CREDIT" && !creditDays) back("/admin/masters?tab=terms", { error: "Credit terms need a number of days" });
  const isDefault = fd.get("isDefault") === "on";
  const data = {
    name,
    type: type as "ADVANCE" | "SPLIT" | "CREDIT",
    advancePct,
    creditDays,
    isDefault,
    active: fd.get("active") === "on" || !id,
  };
  try {
    await db.$transaction(async (tx) => {
      if (isDefault) await tx.paymentTerm.updateMany({ data: { isDefault: false } });
      if (id) await tx.paymentTerm.update({ where: { id }, data });
      else await tx.paymentTerm.create({ data });
    });
  } catch (e) {
    if ((e as { code?: string }).code === "P2002") back("/admin/masters?tab=terms", { error: `A term called ${name} already exists` });
    throw e;
  }
  done("terms", "Payment term saved");
}
