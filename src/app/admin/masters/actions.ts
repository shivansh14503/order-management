"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { rateAt } from "@/lib/catalog";
import { db } from "@/lib/db";
import { formatPaise } from "@/lib/format";
import { back, dateIST, int, optStr, paise, str } from "@/lib/forms";
import { removePouchImage, savePouchImage, saveProductImage } from "@/lib/image-upload";
import { checkFillRange } from "@/lib/pricing";
import { defaultSizeName, toInches, type SizeUnit } from "@/lib/sizes";
import { INDIAN_STATES } from "@/lib/states";
import { volumeRatePerKg } from "@/lib/volume";

const MASTERS = "/admin/masters";
const tabPath = (tab: string) => `${MASTERS}?tab=${tab}`;

function refresh() {
  revalidatePath(MASTERS, "layout");
  revalidatePath("/portal/orders/new");
}

function done(tab: string, ok: string): never {
  refresh();
  back(tabPath(tab), { ok });
}

const isUnique = (e: unknown) => (e as { code?: string }).code === "P2002";

/** A positive decimal like "4" or "10.5", or null. */
function num(fd: FormData, key: string): number | null {
  const s = str(fd, key);
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  const n = Number(s);
  return n > 0 ? n : null;
}

const unitOf = (fd: FormData): SizeUnit => (str(fd, "unit") === "CM" ? "CM" : "IN");

// ───────────────────────────── Rates ─────────────────────────────

/** Add a new dated rate for a product, pouch, label or shipping. Old rows stay as history. */
export async function addRate(fd: FormData) {
  const user = await requireRole("ADMIN");
  const kind = str(fd, "kind");
  const id = str(fd, "id");
  const tab = str(fd, "tab") || "products";
  const amount = paise(fd, "amount");
  const from = dateIST(fd, "effectiveFrom");
  if (amount == null || amount < 0 || (amount === 0 && kind !== "shipping")) back(tabPath(tab), { error: "Enter a rate in rupees, like 5 or 3.50" });
  if (!from) back(tabPath(tab), { error: "Pick the date the rate starts" });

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
      back(tabPath(tab), { error: "Unknown rate type" });
  }
  done(tab, "Rate saved. Orders already placed keep their old rate.");
}

/** Remove one dated rate, for a rate typed wrongly. Orders keep their own copy of every rate, so none change. */
export async function deleteRate(fd: FormData) {
  await requireRole("ADMIN");
  const kind = str(fd, "kind");
  const rateId = str(fd, "rateId");
  const tab = str(fd, "tab") || "products";
  const where = { id: rateId };
  switch (kind) {
    case "product":
      await db.productRate.deleteMany({ where });
      break;
    case "bulk":
      await db.productBulkRate.deleteMany({ where });
      break;
    case "pouch":
      await db.pouchRate.deleteMany({ where });
      break;
    case "label":
      await db.labelRate.deleteMany({ where });
      break;
    case "shipping":
      await db.shippingRate.deleteMany({ where });
      break;
    default:
      back(tabPath(tab), { error: "Unknown rate type" });
  }
  done(tab, "Rate removed. Orders already placed are not changed.");
}

// ──────────────────────────── Quantity rates ────────────────────────────

/** Adds or changes one quantity rate of a product: from this many pouches, a cheaper rate per kg. */
export async function saveVolumeRate(fd: FormData) {
  await requireRole("ADMIN");
  const id = str(fd, "id");
  const productId = str(fd, "productId");
  const here = `${MASTERS}/products/${productId}`;
  const minQty = int(fd, "minQty");
  if (!minQty) back(here, { error: "Enter the number of pouches the cheaper rate starts from" });
  const pouchId = optStr(fd, "pouchId");
  const kinds = ["RATE", "AMOUNT_OFF", "PERCENT_OFF"] as const;
  const kind = kinds.find((k) => k === str(fd, "kind")) ?? "RATE";
  // Rupees become paise and percentages become basis points: both are the typed number × 100.
  const value = paise(fd, "value");
  if (!value) back(here, { error: kind === "PERCENT_OFF" ? "Enter the % off, like 5 or 7.5" : "Enter an amount in rupees, like 1100 or 50" });
  if (kind === "PERCENT_OFF" && value >= 10_000) back(here, { error: "The % off must be less than 100" });

  const product = await db.product.findUnique({ where: { id: productId }, include: { rates: true, volumeRates: true } });
  if (!product) back(tabPath("products"), { error: "That product no longer exists" });
  const standard = rateAt(product.rates, new Date())?.ratePerKgPaise;
  if (standard != null) {
    const rate = volumeRatePerKg({ kind, value }, standard);
    if (rate <= 0) back(here, { error: `That takes the whole ${formatPaise(standard)} per kg off` });
    if (rate >= standard) back(here, { error: `The rate must be lower than the standard ${formatPaise(standard)} per kg` });
  }
  if (product.volumeRates.some((v) => v.id !== id && v.minQty === minQty && v.pouchId === pouchId)) {
    back(here, { error: `There is already a rate from ${minQty.toLocaleString("en-IN")} pouches. Change that one instead.` });
  }
  const data = { pouchId, minQty, kind, value };
  if (id) await db.productVolumeRate.updateMany({ where: { id, productId }, data });
  else await db.productVolumeRate.create({ data: { ...data, productId } });
  refresh();
  back(here, { ok: "Quantity rate saved. Orders already placed keep their old rate." });
}

export async function deleteVolumeRate(fd: FormData) {
  await requireRole("ADMIN");
  const productId = str(fd, "productId");
  await db.productVolumeRate.deleteMany({ where: { id: str(fd, "id"), productId } });
  refresh();
  back(`${MASTERS}/products/${productId}`, { ok: "Quantity rate deleted" });
}

// ──────────────────────────── Products ────────────────────────────

export async function saveProduct(fd: FormData) {
  await requireRole("ADMIN");
  const id = str(fd, "id");
  const here = id ? `${MASTERS}/products/${id}` : tabPath("products");
  const name = str(fd, "name");
  const gstPct = str(fd, "gstPct");
  const image = fd.get("image");
  const photo = image instanceof File && image.size > 0 ? image : null;
  if (!name) back(here, { error: "Product name is required" });
  if (!/^\d+(\.\d{1,2})?$/.test(gstPct)) back(here, { error: "GST % must be a number like 5 or 12" });
  if (!id && !photo) back(here, { error: "Upload a photo of the product" });
  const data = {
    name,
    description: optStr(fd, "description"),
    hsnCode: optStr(fd, "hsnCode"),
    gstBps: Math.round(Number(gstPct) * 100),
    sortOrder: int(fd, "sortOrder") ?? 0,
    active: fd.get("active") === "on",
  };
  let productId = id;
  try {
    if (id) {
      await db.product.update({ where: { id }, data });
    } else {
      const rate = paise(fd, "ratePerKg");
      const from = dateIST(fd, "effectiveFrom");
      if (rate == null || rate <= 0 || !from) back(here, { error: "New products need a rate per kg and a start date" });
      const last = await db.product.aggregate({ _max: { sortOrder: true } });
      const created = await db.product.create({
        data: { ...data, sortOrder: (last._max.sortOrder ?? 0) + 1, rates: { create: { ratePerKgPaise: rate, effectiveFrom: from } } },
      });
      productId = created.id;
    }
  } catch (e) {
    if (isUnique(e)) back(here, { error: `A product called ${name} already exists` });
    throw e;
  }
  if (photo) {
    const err = await saveProductImage(productId, photo);
    if (err) back(`${MASTERS}/products/${productId}`, { error: id ? err : `${name} added, but the photo wasn't saved: ${err}` });
  }
  refresh();
  back(`${MASTERS}/products/${productId}`, { ok: id ? `${name} saved` : `${name} added. Now set how much goes in each pouch.` });
}

export async function deleteProduct(fd: FormData) {
  await requireRole("ADMIN");
  const id = str(fd, "id");
  const product = await db.product.findUnique({ where: { id } });
  if (!product) back(tabPath("products"), { error: "That product no longer exists" });
  const used = await db.orderItem.count({ where: { productId: id, order: { isTest: false } } });
  if (used > 0) {
    back(`${MASTERS}/products/${id}`, {
      error: `${product.name} is on ${used} order line${used === 1 ? "" : "s"}, so it can't be deleted. Untick "Offered to partners" to hide it instead.`,
    });
  }
  await db.product.delete({ where: { id } });
  done("products", `${product.name} deleted`);
}

/**
 * One fruit's pouches: fill weight and weight rule for each pouch size.
 * An empty weight means the fruit isn't sold in that pouch.
 */
export async function saveProductFills(fd: FormData) {
  await requireRole("ADMIN");
  const productId = str(fd, "productId");
  const here = `${MASTERS}/products/${productId}`;
  const pouches = await db.pouch.findMany();
  const ops = [];
  for (const pouch of pouches) {
    const key = (k: string) => `${k}:${pouch.id}`;
    if (!fd.has(key("grams"))) continue;
    const raw = str(fd, key("grams"));
    if (raw === "") {
      ops.push(db.productPouchFill.deleteMany({ where: { productId, pouchId: pouch.id } }));
      continue;
    }
    const grams = Number(raw);
    if (!Number.isInteger(grams) || grams <= 0 || grams > 100_000) back(here, { error: `${pouch.code}: enter whole grams, or leave empty` });
    const fillMode = str(fd, key("mode")) === "ADJUSTABLE" ? ("ADJUSTABLE" as const) : ("FIXED" as const);
    let range: { minFillGrams: number | null; maxFillGrams: number | null; fillStepGrams: number | null } = {
      minFillGrams: null,
      maxFillGrams: null,
      fillStepGrams: null,
    };
    if (fillMode === "ADJUSTABLE") {
      const min = int(fd, key("min")) ?? 0;
      const max = int(fd, key("max")) ?? 0;
      const step = int(fd, key("step")) ?? 5;
      const err = checkFillRange(min, max, step);
      if (err) back(here, { error: `${pouch.code}: ${err}` });
      range = { minFillGrams: min, maxFillGrams: max, fillStepGrams: step };
    }
    const data = { fillGrams: grams, fillMode, ...range };
    ops.push(
      db.productPouchFill.upsert({
        where: { productId_pouchId: { productId, pouchId: pouch.id } },
        update: data,
        create: { productId, pouchId: pouch.id, ...data },
      }),
    );
  }
  await db.$transaction(ops);
  refresh();
  back(here, { ok: "Pouch sizes saved" });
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
        back(tabPath("fills"), { error: `${prod.name} in ${pouch.code}: enter whole grams, or leave empty` });
      }
      ops.push(db.productPouchFill.upsert({ where, update: { fillGrams: grams }, create: { productId: prod.id, pouchId: pouch.id, fillGrams: grams } }));
    }
  }
  await db.$transaction(ops);
  done("fills", "Fill weights saved");
}

// ───────────────────────────── Pouches ─────────────────────────────

export async function savePouch(fd: FormData) {
  const user = await requireRole("ADMIN");
  const id = str(fd, "id");
  const here = `${MASTERS}/pouches/${id || "new"}`;
  const unit = unitOf(fd);
  const width = num(fd, "width");
  const height = num(fd, "height");
  if (!width || !height) back(here, { error: "Enter the pouch width and height as numbers above 0" });
  const code = str(fd, "code") || defaultSizeName(width, height, unit);
  if (code.length > 40) back(here, { error: "Keep the pouch name under 40 characters" });
  const labelSpecId = str(fd, "labelSpecId");
  if (!labelSpecId || !(await db.labelSpec.findUnique({ where: { id: labelSpecId } }))) {
    back(here, { error: "Choose the label size that goes on this pouch. Add one under Labels first if the list is empty." });
  }
  const minQty = int(fd, "minQty");
  const qtyStep = int(fd, "qtyStep");
  if (!minQty || !qtyStep) back(here, { error: "Minimum quantity and step must be whole numbers above 0" });
  const pct = (k: string) => {
    const n = Number(str(fd, k));
    return str(fd, k) !== "" && Number.isFinite(n) && n >= 0 && n <= 100 ? n / 100 : null;
  };
  const [x, y, w, h] = [pct("zoneX"), pct("zoneY"), pct("zoneW"), pct("zoneH")];
  if (x == null || y == null || !w || !h || x + w > 1.0001 || y + h > 1.0001) {
    back(here, { error: "The label area must fit inside the pouch" });
  }
  const [bx, by, bw, bh] = [pct("backZoneX"), pct("backZoneY"), pct("backZoneW"), pct("backZoneH")];
  if (bx == null || by == null || !bw || !bh || bx + bw > 1.0001 || by + bh > 1.0001) {
    back(here, { error: "The details and MRP area must fit inside the back of the pouch" });
  }
  const data = {
    code,
    type: optStr(fd, "type"),
    unit,
    widthIn: toInches(width, unit),
    heightIn: toInches(height, unit),
    labelSpecId,
    minQty,
    qtyStep,
    zoneX: x,
    zoneY: y,
    zoneW: w,
    zoneH: h,
    backZoneX: bx,
    backZoneY: by,
    backZoneW: bw,
    backZoneH: bh,
    active: fd.get("active") === "on",
    sortOrder: int(fd, "sortOrder") ?? 0,
  };
  let pouchId = id;
  try {
    if (id) {
      await db.pouch.update({ where: { id }, data });
    } else {
      const pouchRate = paise(fd, "pouchRate");
      const shippingRate = paise(fd, "shippingRate");
      const from = dateIST(fd, "effectiveFrom");
      if (pouchRate == null || pouchRate <= 0) back(here, { error: "Enter the pouch rate in rupees, like 5 or 3.50" });
      if (shippingRate == null) back(here, { error: "Enter the shipping rate per pouch in rupees (0 if shipping is free)" });
      if (!from) back(here, { error: "Pick the date the rates start" });
      const last = await db.pouch.aggregate({ _max: { sortOrder: true } });
      const base = { effectiveFrom: from, createdById: user.id };
      const created = await db.pouch.create({
        data: {
          ...data,
          sortOrder: int(fd, "sortOrder") ?? (last._max.sortOrder ?? 0) + 1,
          rates: { create: { ...base, ratePaise: pouchRate } },
          shippingRates: { create: { ...base, ratePaise: shippingRate } },
        },
      });
      pouchId = created.id;
    }
  } catch (e) {
    if (isUnique(e)) back(here, { error: `A pouch called ${code} already exists. Give this one a different name.` });
    throw e;
  }
  const sides = [
    { side: "front", field: "photo", remove: "removePhoto" },
    { side: "back", field: "backPhoto", remove: "removeBackPhoto" },
  ] as const;
  for (const { side, field, remove } of sides) {
    const photo = fd.get(field);
    if (photo instanceof File && photo.size > 0) {
      const err = await savePouchImage(pouchId, side, photo);
      if (err) back(`${MASTERS}/pouches/${pouchId}`, { error: `Pouch ${code} saved, but the ${side} photo wasn't: ${err}` });
    } else if (fd.get(remove) === "on") {
      await removePouchImage(pouchId, side);
    }
  }
  done("pouches", id ? `Pouch ${code} saved` : `Pouch ${code} added. Set its fill weights so partners can order it.`);
}

export async function deletePouch(fd: FormData) {
  await requireRole("ADMIN");
  const id = str(fd, "id");
  const pouch = await db.pouch.findUnique({ where: { id } });
  if (!pouch) back(tabPath("pouches"), { error: "That pouch no longer exists" });
  const used = await db.orderItem.count({ where: { pouchId: id, order: { isTest: false } } });
  if (used > 0) {
    back(`${MASTERS}/pouches/${id}`, {
      error: `Pouch ${pouch.code} is on ${used} order line${used === 1 ? "" : "s"}, so it can't be deleted. Untick "Offered to partners" to hide it instead.`,
    });
  }
  await db.pouch.delete({ where: { id } });
  done("pouches", `Pouch ${pouch.code} deleted`);
}

// ───────────────────────────── Labels ─────────────────────────────

export async function saveLabel(fd: FormData) {
  const user = await requireRole("ADMIN");
  const id = str(fd, "id");
  const unit = unitOf(fd);
  const width = num(fd, "width");
  const height = num(fd, "height");
  if (!width || !height) back(tabPath("labels"), { error: "Enter the label width and height as numbers above 0" });
  const code = str(fd, "code") || defaultSizeName(width, height, unit);
  const data = { code, unit, widthIn: toInches(width, unit), heightIn: toInches(height, unit) };
  try {
    if (id) {
      await db.labelSpec.update({ where: { id }, data });
    } else {
      const rate = paise(fd, "rate");
      const from = dateIST(fd, "effectiveFrom");
      if (rate == null || rate <= 0 || !from) back(tabPath("labels"), { error: "New labels need a rate per label and a start date" });
      await db.labelSpec.create({ data: { ...data, rates: { create: { ratePaise: rate, effectiveFrom: from, createdById: user.id } } } });
    }
  } catch (e) {
    if (isUnique(e)) back(tabPath("labels"), { error: `A label called ${code} already exists. Give this one a different name.` });
    throw e;
  }
  done("labels", id ? `Label ${code} saved` : `Label ${code} added. Choose it on a pouch to use it.`);
}

export async function deleteLabel(fd: FormData) {
  await requireRole("ADMIN");
  const id = str(fd, "id");
  const label = await db.labelSpec.findUnique({ where: { id }, include: { pouches: { select: { code: true } } } });
  if (!label) back(tabPath("labels"), { error: "That label no longer exists" });
  if (label.pouches.length) {
    back(tabPath("labels"), {
      error: `Label ${label.code} is used on pouch ${label.pouches.map((p) => p.code).join(", ")}. Give ${label.pouches.length === 1 ? "that pouch" : "those pouches"} another label first.`,
    });
  }
  await db.labelSpec.delete({ where: { id } });
  done("labels", `Label ${label.code} deleted`);
}

// ───────────────────────────── Shipping ─────────────────────────────

export async function saveZone(fd: FormData) {
  await requireRole("ADMIN");
  const id = str(fd, "id");
  const name = str(fd, "name");
  const known = new Set<string>(INDIAN_STATES);
  const states = fd.getAll("states").filter((s): s is string => typeof s === "string" && known.has(s));
  if (!name) back(tabPath("shipping"), { error: "Give the destination group a name, like North East" });
  if (!states.length) back(tabPath("shipping"), { error: `Tick at least one state for ${name}` });
  try {
    if (id) await db.shippingZone.update({ where: { id }, data: { name, states } });
    else await db.shippingZone.create({ data: { name, states } });
  } catch (e) {
    if (isUnique(e)) back(tabPath("shipping"), { error: `A destination group called ${name} already exists` });
    throw e;
  }
  done("shipping", `${name} saved`);
}

export async function deleteZone(fd: FormData) {
  await requireRole("ADMIN");
  const id = str(fd, "id");
  const zone = await db.shippingZone.findUnique({ where: { id }, include: { _count: { select: { rules: true } } } });
  if (!zone) back(tabPath("shipping"), { error: "That destination group no longer exists" });
  if (zone._count.rules) {
    back(tabPath("shipping"), { error: `${zone.name} is used by ${zone._count.rules} shipping rule${zone._count.rules === 1 ? "" : "s"}. Delete or change those first.` });
  }
  await db.shippingZone.delete({ where: { id } });
  done("shipping", `${zone.name} deleted`);
}

export async function saveShippingRule(fd: FormData) {
  await requireRole("ADMIN");
  const id = str(fd, "id");
  const rate = paise(fd, "rate");
  if (rate == null) back(tabPath("shipping"), { error: "Enter the shipping rate per pouch in rupees. Use 0 for free shipping." });
  const minQty = int(fd, "minQty") || 1;
  const pouchId = optStr(fd, "pouchId");
  const zoneId = optStr(fd, "zoneId");
  const data = { pouchId, zoneId, minQty, ratePaise: rate, sortOrder: int(fd, "sortOrder") ?? 0, active: fd.get("active") === "on" || !id };
  if (id) {
    await db.shippingRule.update({ where: { id }, data });
  } else {
    const last = await db.shippingRule.aggregate({ _max: { sortOrder: true } });
    await db.shippingRule.create({ data: { ...data, sortOrder: int(fd, "sortOrder") ?? (last._max.sortOrder ?? 0) + 1 } });
  }
  done("shipping", "Shipping rule saved");
}

export async function deleteShippingRule(fd: FormData) {
  await requireRole("ADMIN");
  await db.shippingRule.deleteMany({ where: { id: str(fd, "id") } });
  done("shipping", "Shipping rule deleted");
}

// ───────────────────────────── Terms ─────────────────────────────

export async function saveTerm(fd: FormData) {
  await requireRole("ADMIN");
  const id = str(fd, "id");
  const name = str(fd, "name");
  const type = str(fd, "type");
  if (!name || !["ADVANCE", "SPLIT", "CREDIT"].includes(type)) back(tabPath("terms"), { error: "Give the term a name and type" });
  const advancePct = type === "ADVANCE" ? 100 : type === "CREDIT" ? 0 : int(fd, "advancePct");
  if (advancePct == null || advancePct < 0 || advancePct > 100) back(tabPath("terms"), { error: "Advance % must be 0 to 100" });
  const creditDays = type === "CREDIT" ? int(fd, "creditDays") : null;
  if (type === "CREDIT" && !creditDays) back(tabPath("terms"), { error: "Credit terms need a number of days" });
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
    if (isUnique(e)) back(tabPath("terms"), { error: `A term called ${name} already exists` });
    throw e;
  }
  done("terms", "Payment term saved");
}

export async function deleteTerm(fd: FormData) {
  await requireRole("ADMIN");
  const id = str(fd, "id");
  const term = await db.paymentTerm.findUnique({ where: { id }, include: { _count: { select: { customers: true } } } });
  if (!term) back(tabPath("terms"), { error: "That term no longer exists" });
  if (term._count.customers) {
    back(tabPath("terms"), { error: `${term.name} is set on ${term._count.customers} customer${term._count.customers === 1 ? "" : "s"}. Move them to another term first, or untick Active.` });
  }
  await db.paymentTerm.delete({ where: { id } });
  done("terms", `${term.name} deleted`);
}

// ──────────────────────── Order in lists, shown or hidden ────────────────────────

type Listed = "product" | "pouch" | "rule";
const TAB_OF: Record<Listed, string> = { product: "products", pouch: "pouches", rule: "shipping" };
const listedKind = (fd: FormData): Listed => {
  const k = str(fd, "kind");
  return k === "pouch" || k === "rule" ? k : "product";
};

/** Moves a product, pouch or shipping rule one place up or down, renumbering the list 1, 2, 3… */
export async function moveItem(fd: FormData) {
  await requireRole("ADMIN");
  const kind = listedKind(fd);
  const id = str(fd, "id");
  const up = str(fd, "dir") === "up";
  const ids =
    kind === "product"
      ? (await db.product.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true } })).map((r) => r.id)
      : kind === "pouch"
        ? (await db.pouch.findMany({ orderBy: [{ sortOrder: "asc" }, { code: "asc" }], select: { id: true } })).map((r) => r.id)
        : (await db.shippingRule.findMany({ orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], select: { id: true } })).map((r) => r.id);
  const i = ids.indexOf(id);
  const j = up ? i - 1 : i + 1;
  if (i < 0 || j < 0 || j >= ids.length) done(TAB_OF[kind], "Order unchanged");
  [ids[i], ids[j]] = [ids[j], ids[i]];
  await db.$transaction(
    ids.map((rowId, n) =>
      kind === "product"
        ? db.product.update({ where: { id: rowId }, data: { sortOrder: n + 1 } })
        : kind === "pouch"
          ? db.pouch.update({ where: { id: rowId }, data: { sortOrder: n + 1 } })
          : db.shippingRule.update({ where: { id: rowId }, data: { sortOrder: n + 1 } }),
    ),
  );
  done(TAB_OF[kind], "Order saved");
}

/** Shows or hides a product or pouch for partners, or switches a shipping rule on or off. */
export async function setShown(fd: FormData) {
  await requireRole("ADMIN");
  const kind = listedKind(fd);
  const id = str(fd, "id");
  const active = str(fd, "active") === "true";
  if (kind === "product") await db.product.update({ where: { id }, data: { active } });
  else if (kind === "pouch") await db.pouch.update({ where: { id }, data: { active } });
  else await db.shippingRule.update({ where: { id }, data: { active } });
  const what = kind === "rule" ? "Shipping rule" : kind === "pouch" ? "Pouch" : "Product";
  done(TAB_OF[kind], kind === "rule" ? `${what} switched ${active ? "on" : "off"}` : `${what} ${active ? "shown to" : "hidden from"} partners`);
}
