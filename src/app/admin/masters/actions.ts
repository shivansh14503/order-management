"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { FORMS } from "@/lib/form-checks";
import { formatGrams, formatPaise } from "@/lib/format";
import { back, saving, str, type SaveResult } from "@/lib/forms";
import { preparePhoto, removePouchImage, savePouchImage, saveProductImage } from "@/lib/image-upload";
import { readFill } from "@/lib/pricing";
import { rateAt } from "@/lib/rates";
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

/** The photo chosen in a form, ready to store; null when none was chosen. */
async function photoIn(fd: FormData, field: string, shape: "square" | "pouch") {
  const file = fd.get(field);
  return file instanceof File && file.size > 0 ? preparePhoto(file, shape) : null;
}

// ───────────────────────────── Rates ─────────────────────────────

/** Add a new dated rate for a product, pouch, label or shipping. Old rows stay as history. */
export async function addRate(fd: FormData): Promise<SaveResult> {
  const user = await requireRole("ADMIN");
  const form = FORMS.rate(fd);
  if ("errors" in form) return form;
  const { kind, amount, effectiveFrom } = form.data;
  const id = str(fd, "id");
  const base = { effectiveFrom, createdById: user.id };
  return saving(async () => {
    if (kind === "product") await db.productRate.create({ data: { ...base, productId: id, ratePerKgPaise: amount } });
    else if (kind === "bulk") await db.productBulkRate.create({ data: { ...base, productId: id, ratePerKgPaise: amount } });
    else if (kind === "pouch") await db.pouchRate.create({ data: { ...base, pouchId: id, ratePaise: amount } });
    else if (kind === "label") await db.labelRate.create({ data: { ...base, pouchId: id, ratePaise: amount } });
    else await db.shippingRate.create({ data: { ...base, pouchId: id, ratePaise: amount } });
    refresh();
    return { ok: "Rate saved. Orders already placed keep their old rate." };
  });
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

// ──────────────────────── Special rates by weight ────────────────────────

/** Adds or changes one rate by weight of a product: from this many kg on one order, a cheaper rate per kg. */
export async function saveVolumeRate(fd: FormData): Promise<SaveResult> {
  await requireRole("ADMIN");
  const id = str(fd, "id");
  const productId = str(fd, "productId");
  const form = FORMS.volumeRate(fd);
  if ("errors" in form) return form;
  const { kg: minGrams, kind, value } = form.data;

  const product = await db.product.findUnique({ where: { id: productId }, include: { rates: true, volumeRates: true } });
  if (!product) return { error: "That product no longer exists" };
  const standard = rateAt(product.rates, new Date())?.ratePerKgPaise;
  if (standard != null) {
    const rate = volumeRatePerKg({ kind, value }, standard);
    if (rate <= 0) return { errors: { value: `That takes the whole ${formatPaise(standard)} per kg off` } };
    if (rate >= standard) return { errors: { value: `The rate must be lower than the standard ${formatPaise(standard)} per kg` } };
  }
  if (product.volumeRates.some((v) => v.id !== id && v.minGrams === minGrams)) {
    return { errors: { kg: `There is already a rate from ${formatGrams(minGrams)}. Change that one instead.` } };
  }
  const data = { minGrams, kind, value };
  if (id) await db.productVolumeRate.updateMany({ where: { id, productId }, data });
  else await db.productVolumeRate.create({ data: { ...data, productId } });
  refresh();
  return { ok: "Special rate saved. Orders already placed keep their old rate." };
}

export async function deleteVolumeRate(fd: FormData): Promise<string> {
  await requireRole("ADMIN");
  await db.productVolumeRate.deleteMany({ where: { id: str(fd, "id"), productId: str(fd, "productId") } });
  refresh();
  return "Special rate deleted";
}

// ──────────────────────────── Products ────────────────────────────

/** Saves a product's details, or adds a product and opens its page. */
export async function saveProduct(fd: FormData): Promise<SaveResult> {
  await requireRole("ADMIN");
  const id = str(fd, "id");
  const form = FORMS.product(fd);
  if ("errors" in form) return form;
  const { gstPct: gstBps, rate, ...details } = form.data;
  const { name } = details;
  // Read first, so that a photo that can't be used doesn't leave half a product behind.
  const photo = await photoIn(fd, "image", "square");
  if (photo && "error" in photo) return { errors: { image: photo.error } };

  return saving(
    async () => {
      const data = { ...details, gstBps };
      let productId = id;
      if (rate) {
        const last = await db.product.aggregate({ _max: { sortOrder: true } });
        const rates = { create: { ratePerKgPaise: rate.ratePerKg, effectiveFrom: rate.effectiveFrom } };
        productId = (await db.product.create({ data: { ...data, sortOrder: (last._max.sortOrder ?? 0) + 1, rates } })).id;
      } else {
        await db.product.update({ where: { id }, data });
      }
      if (photo) await saveProductImage(productId, photo);
      refresh();
      // No redirect here: it would load the page again and lose pouch sizes that aren't saved yet.
      if (id) return { ok: `${name} saved` };
      back(`${MASTERS}/products/${productId}`, { ok: `${name} added. Now set how much goes in each pouch.` });
    },
    { errors: { name: `There is already a product called ${name}` } },
  );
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

const FillForms = z.record(
  z.string(),
  z.object({ mode: z.enum(["NONE", "FIXED", "ADJUSTABLE"]), grams: z.string(), min: z.string(), max: z.string(), step: z.string() }),
);

/** How one fruit is sold in each pouch: not at all, at a fixed weight, or at a weight the partner chooses. */
export async function saveProductFills(productId: string, input: unknown): Promise<SaveResult> {
  await requireRole("ADMIN");
  const parsed = FillForms.safeParse(input);
  if (!parsed.success) return { error: "Something is missing. Reload the page and try again." };
  const [product, pouches] = await Promise.all([
    db.product.findUnique({ where: { id: String(productId) }, select: { id: true } }),
    db.pouch.findMany({ where: { id: { in: Object.keys(parsed.data) } }, select: { id: true, code: true } }),
  ]);
  if (!product) return { error: "That product no longer exists" };
  const ops = [];
  for (const pouch of pouches) {
    const key = { productId: product.id, pouchId: pouch.id };
    const read = readFill(parsed.data[pouch.id]);
    if ("error" in read) return { error: `${pouch.code}: ${read.error}` };
    ops.push(
      read.fill
        ? db.productPouchFill.upsert({ where: { productId_pouchId: key }, update: read.fill, create: { ...key, ...read.fill } })
        : db.productPouchFill.deleteMany({ where: key }),
    );
  }
  await db.$transaction(ops);
  refresh();
  return { ok: "Pouch sizes saved" };
}

/** Save the whole product × pouch fill-weight matrix. Empty cell = not offered. */
export async function saveFills(fd: FormData): Promise<SaveResult> {
  await requireRole("ADMIN");
  const form = FORMS.fills(fd);
  if ("errors" in form) return form;
  const ops = [...form.data].map(([cell, fillGrams]) => {
    const [, productId, pouchId] = cell.split(":");
    const key = { productId, pouchId };
    return fillGrams == null
      ? db.productPouchFill.deleteMany({ where: key })
      : db.productPouchFill.upsert({ where: { productId_pouchId: key }, update: { fillGrams }, create: { ...key, fillGrams } });
  });
  return saving(async () => {
    await db.$transaction(ops);
    refresh();
    return { ok: "Fill weights saved" };
  });
}

// ───────────────────────────── Pouches ─────────────────────────────

export async function savePouch(fd: FormData): Promise<SaveResult> {
  const user = await requireRole("ADMIN");
  const id = str(fd, "id");
  const form = FORMS.pouch(fd);
  if ("errors" in form) return form;
  const { code, type, size, label, zone, backZone, qtyStep, active, rates } = form.data;
  // Read first, so that a photo that can't be used doesn't leave half a pouch behind.
  const [photo, backPhoto] = [await photoIn(fd, "photo", "pouch"), await photoIn(fd, "backPhoto", "pouch")];
  if (photo && "error" in photo) return { errors: { photo: photo.error } };
  if (backPhoto && "error" in backPhoto) return { errors: { backPhoto: backPhoto.error } };

  const data = {
    code,
    type,
    ...size,
    labelCode: label.code,
    labelUnit: label.unit,
    labelWidthIn: label.widthIn,
    labelHeightIn: label.heightIn,
    qtyStep,
    zoneX: zone.x,
    zoneY: zone.y,
    zoneW: zone.w,
    zoneH: zone.h,
    backZoneX: backZone.x,
    backZoneY: backZone.y,
    backZoneW: backZone.w,
    backZoneH: backZone.h,
    active,
  };
  return saving(
    async () => {
      let pouchId = id;
      if (rates) {
        const last = await db.pouch.aggregate({ _max: { sortOrder: true } });
        const from = { effectiveFrom: rates.effectiveFrom, createdById: user.id };
        const created = await db.pouch.create({
          data: {
            ...data,
            sortOrder: (last._max.sortOrder ?? 0) + 1,
            rates: { create: { ...from, ratePaise: rates.pouchRate } },
            labelRates: { create: { ...from, ratePaise: rates.labelRate } },
            shippingRates: { create: { ...from, ratePaise: rates.shippingRate } },
          },
        });
        pouchId = created.id;
      } else {
        await db.pouch.update({ where: { id }, data });
      }
      if (photo) await savePouchImage(pouchId, "front", photo);
      else if (fd.get("removePhoto") === "on") await removePouchImage(pouchId, "front");
      if (backPhoto) await savePouchImage(pouchId, "back", backPhoto);
      else if (fd.get("removeBackPhoto") === "on") await removePouchImage(pouchId, "back");
      done("pouches", id ? `Pouch ${code} saved` : `Pouch ${code} added. Set its fill weights so partners can order it.`);
    },
    { errors: { code: `There is already a pouch called ${code}. Give this one a different name.` } },
  );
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

// ───────────────────────────── Shipping ─────────────────────────────

export async function saveZone(fd: FormData): Promise<SaveResult> {
  await requireRole("ADMIN");
  const id = str(fd, "id");
  const form = FORMS.zone(fd);
  if ("errors" in form) return form;
  const { data } = form;
  return saving(
    async () => {
      if (id) await db.shippingZone.update({ where: { id }, data });
      else await db.shippingZone.create({ data });
      refresh();
      return { ok: `${data.name} saved` };
    },
    { errors: { name: `There is already a group called ${data.name}` } },
  );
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

export async function saveShippingRule(fd: FormData): Promise<SaveResult> {
  await requireRole("ADMIN");
  const id = str(fd, "id");
  const form = FORMS.shippingRule(fd);
  if ("errors" in form) return form;
  const { rate: ratePaise, minQty, active, ...where } = form.data;
  const data = { ...where, minQty: minQty ?? 1, ratePaise };
  return saving(async () => {
    if (id) {
      await db.shippingRule.update({ where: { id }, data: { ...data, active } });
    } else {
      const last = await db.shippingRule.aggregate({ _max: { sortOrder: true } });
      await db.shippingRule.create({ data: { ...data, sortOrder: (last._max.sortOrder ?? 0) + 1 } });
    }
    refresh();
    return { ok: "Shipping rule saved" };
  });
}

export async function deleteShippingRule(fd: FormData) {
  await requireRole("ADMIN");
  await db.shippingRule.deleteMany({ where: { id: str(fd, "id") } });
  done("shipping", "Shipping rule deleted");
}

// ───────────────────────────── Terms ─────────────────────────────

export async function saveTerm(fd: FormData): Promise<SaveResult> {
  await requireRole("ADMIN");
  const id = str(fd, "id");
  const form = FORMS.term(fd);
  if ("errors" in form) return form;
  const data = { ...form.data, active: form.data.active || !id };
  // Partners without a term of their own are on the default, so there is always one and it is active.
  if (data.isDefault && !data.active) return { error: "The default term has to stay active" };
  if (id && !data.isDefault && (await db.paymentTerm.findUnique({ where: { id } }))?.isDefault) {
    return { error: `${data.name} is the default term. To change that, tick Default on another term.` };
  }
  return saving(
    async () => {
      await db.$transaction(async (tx) => {
        if (data.isDefault) await tx.paymentTerm.updateMany({ data: { isDefault: false } });
        if (id) await tx.paymentTerm.update({ where: { id }, data });
        else await tx.paymentTerm.create({ data });
      });
      refresh();
      return { ok: "Payment term saved" };
    },
    { errors: { name: `There is already a term called ${data.name}` } },
  );
}

export async function deleteTerm(fd: FormData) {
  await requireRole("ADMIN");
  const id = str(fd, "id");
  const term = await db.paymentTerm.findUnique({ where: { id }, include: { _count: { select: { customers: true } } } });
  if (!term) back(tabPath("terms"), { error: "That term no longer exists" });
  if (term.isDefault) back(tabPath("terms"), { error: `${term.name} is the default term. Tick Default on another term first.` });
  if (term._count.customers) {
    back(tabPath("terms"), { error: `${term.name} is set on ${term._count.customers} customer${term._count.customers === 1 ? "" : "s"}. Move them to another term first, or untick Active.` });
  }
  await db.paymentTerm.delete({ where: { id } });
  done("terms", `${term.name} deleted`);
}

// ──────────────────────── Order in lists, shown or hidden ────────────────────────

type Listed = "product" | "pouch" | "rule";
const listedKind = (fd: FormData): Listed => {
  const k = str(fd, "kind");
  return k === "pouch" || k === "rule" ? k : "product";
};

/** Moves a product, pouch or shipping rule one place up or down, renumbering the list 1, 2, 3… */
export async function moveItem(fd: FormData): Promise<string> {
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
  if (i < 0 || j < 0 || j >= ids.length) return "Order unchanged";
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
  refresh();
  return "Order saved";
}

/** Shows or hides a product or pouch for partners, or switches a shipping rule on or off. */
export async function setShown(fd: FormData): Promise<string> {
  await requireRole("ADMIN");
  const kind = listedKind(fd);
  const id = str(fd, "id");
  const active = str(fd, "active") === "true";
  if (kind === "product") await db.product.update({ where: { id }, data: { active } });
  else if (kind === "pouch") await db.pouch.update({ where: { id }, data: { active } });
  else await db.shippingRule.update({ where: { id }, data: { active } });
  const what = kind === "rule" ? "Shipping rule" : kind === "pouch" ? "Pouch" : "Product";
  refresh();
  return kind === "rule" ? `${what} switched ${active ? "on" : "off"}` : `${what} ${active ? "shown to" : "hidden from"} partners`;
}
