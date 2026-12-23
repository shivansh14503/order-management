import "server-only";
import { db } from "@/lib/db";
import { pricePerPiece, snapFillGrams, type FillRule, type PieceBreakdown } from "@/lib/pricing";
import type { ShippingSetup } from "@/lib/shipping";
import { pouchBackImageSrc, pouchImageSrc, productImageSrc } from "@/lib/product-image";
import { sizeText } from "@/lib/sizes";
import type { VolumeRate } from "@/lib/volume";

type Dated = { effectiveFrom: Date };

/** The row in effect at `at`: the latest effectiveFrom on or before it. */
export function rateAt<T extends Dated>(rows: T[], at: Date): T | null {
  let best: T | null = null;
  for (const r of rows) {
    if (r.effectiveFrom <= at && (!best || r.effectiveFrom > best.effectiveFrom)) best = r;
  }
  return best;
}

export type CatalogPouch = {
  id: string;
  code: string;
  /** "Stand-up zip", if the admin gave the pouch a type. */
  type: string | null;
  /** "4 × 6 in" */
  size: string;
  widthIn: number;
  heightIn: number;
  labelCode: string;
  labelWidthIn: number;
  labelHeightIn: number;
  zone: { x: number; y: number; w: number; h: number };
  /** Photo of the empty pouch, if the admin uploaded one. */
  imageUrl: string | null;
  /** The back of the pouch: its photo and where the product details and MRP go. */
  back: { zone: { x: number; y: number; w: number; h: number }; imageUrl: string | null };
  minQty: number;
  qtyStep: number;
  pouchRatePaise: number | null;
  labelRatePaise: number | null;
  shippingRatePaise: number | null;
};

/**
 * A product in one pouch size. `fillGrams` and `price` are for the starting
 * weight; with an adjustable rule the partner can choose another weight and the
 * price is worked out again with pricePerPiece.
 */
export type CatalogOption = { pouchId: string; fillGrams: number; rule: FillRule; price: PieceBreakdown };

export type CatalogProduct = {
  id: string;
  name: string;
  description: string | null;
  /** The product's uploaded photo, if it has one. */
  imageUrl: string | null;
  hsnCode: string | null;
  gstBps: number;
  ratePerKgPaise: number | null;
  /** Rate per kg for bulk orders, if one is set. */
  bulkRatePerKgPaise: number | null;
  standardRatePerKgPaise: number | null;
  special: boolean;
  /** Cheaper rates per kg for larger quantities, set by the admin (see lib/volume). */
  volumeRates: VolumeRate[];
  /** Pouches this product can be ordered in, with the price per piece. */
  options: CatalogOption[];
};

export type Catalog = {
  products: CatalogProduct[];
  pouches: CatalogPouch[];
  /** Shipping rules that can replace a pouch's standard shipping rate (see lib/shipping). */
  shipping: ShippingSetup;
  at: string;
};

/**
 * Everything needed to price an order at `at`, for one customer (their
 * special rates win) or for the standard price list.
 * A product × pouch pair is only offered when it has a fill weight and every
 * rate it needs is set.
 */
export async function getCatalog(opts: { customerId?: string; at?: Date; includeInactive?: boolean } = {}): Promise<Catalog> {
  const at = opts.at ?? new Date();
  const activeOnly = opts.includeInactive ? {} : { active: true };
  const [products, pouches, specials, shipRules, shipZones] = await Promise.all([
    db.product.findMany({
      where: activeOnly,
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      include: { rates: true, fills: true, bulkRates: true, volumeRates: { orderBy: { minQty: "asc" } } },
    }),
    db.pouch.findMany({
      where: activeOnly,
      orderBy: [{ sortOrder: "asc" }, { code: "asc" }],
      include: { rates: true, shippingRates: true, labelSpec: { include: { rates: true } } },
    }),
    opts.customerId
      ? db.customerProductRate.findMany({ where: { customerId: opts.customerId } })
      : Promise.resolve([]),
    db.shippingRule.findMany({ where: { active: true }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] }),
    db.shippingZone.findMany({ orderBy: { name: "asc" } }),
  ]);

  const catalogPouches: CatalogPouch[] = pouches.map((p) => ({
    id: p.id,
    code: p.code,
    type: p.type,
    size: sizeText(p.widthIn, p.heightIn, p.unit),
    widthIn: p.widthIn,
    heightIn: p.heightIn,
    labelCode: p.labelSpec.code,
    labelWidthIn: p.labelSpec.widthIn,
    labelHeightIn: p.labelSpec.heightIn,
    zone: { x: p.zoneX, y: p.zoneY, w: p.zoneW, h: p.zoneH },
    imageUrl: pouchImageSrc(p),
    back: { zone: { x: p.backZoneX, y: p.backZoneY, w: p.backZoneW, h: p.backZoneH }, imageUrl: pouchBackImageSrc(p) },
    minQty: p.minQty,
    qtyStep: p.qtyStep,
    pouchRatePaise: rateAt(p.rates, at)?.ratePaise ?? null,
    labelRatePaise: rateAt(p.labelSpec.rates, at)?.ratePaise ?? null,
    shippingRatePaise: rateAt(p.shippingRates, at)?.ratePaise ?? null,
  }));
  const pouchById = new Map(catalogPouches.map((p) => [p.id, p]));

  const catalogProducts = products.map((prod): CatalogProduct => {
    const standard = rateAt(prod.rates, at)?.ratePerKgPaise ?? null;
    const special = rateAt(
      specials.filter((s) => s.productId === prod.id && (!s.effectiveTo || s.effectiveTo > at)),
      at,
    );
    const ratePerKgPaise = special?.ratePerKgPaise ?? standard;
    const options: CatalogOption[] = [];
    for (const fill of prod.fills) {
      const pouch = pouchById.get(fill.pouchId);
      if (!pouch || ratePerKgPaise == null) continue;
      if (pouch.pouchRatePaise == null || pouch.labelRatePaise == null || pouch.shippingRatePaise == null) continue;
      // The weight rule for this fruit in this pouch: fixed, or the partner chooses in a range.
      const rule: FillRule =
        fill.fillMode === "ADJUSTABLE" && fill.minFillGrams && fill.maxFillGrams
          ? { mode: "ADJUSTABLE", minGrams: fill.minFillGrams, maxGrams: fill.maxFillGrams, stepGrams: fill.fillStepGrams || 1 }
          : { mode: "FIXED", fillGrams: fill.fillGrams };
      const fillGrams = snapFillGrams(fill.fillGrams, rule);
      options.push({
        pouchId: pouch.id,
        fillGrams,
        rule,
        price: pricePerPiece({
          fillGrams,
          ratePerKgPaise,
          pouchRatePaise: pouch.pouchRatePaise,
          labelRatePaise: pouch.labelRatePaise,
          shippingRatePaise: pouch.shippingRatePaise,
        }),
      });
    }
    options.sort(
      (a, b) => catalogPouches.findIndex((p) => p.id === a.pouchId) - catalogPouches.findIndex((p) => p.id === b.pouchId),
    );
    return {
      id: prod.id,
      name: prod.name,
      description: prod.description,
      imageUrl: productImageSrc(prod),
      hsnCode: prod.hsnCode,
      gstBps: prod.gstBps,
      ratePerKgPaise,
      bulkRatePerKgPaise: rateAt(prod.bulkRates, at)?.ratePerKgPaise ?? null,
      standardRatePerKgPaise: standard,
      special: special != null,
      volumeRates: prod.volumeRates.map((v) => ({ id: v.id, pouchId: v.pouchId, minQty: v.minQty, kind: v.kind, value: v.value })),
      options,
    };
  });

  return {
    products: catalogProducts,
    pouches: catalogPouches,
    shipping: {
      rules: shipRules.map((r) => ({ id: r.id, pouchId: r.pouchId, zoneId: r.zoneId, minQty: r.minQty, ratePaise: r.ratePaise })),
      zones: shipZones.map((z) => ({ id: z.id, name: z.name, states: z.states })),
    },
    at: at.toISOString(),
  };
}

export type CatalogGap = { what: string; why: string; tab: string };

/**
 * Things an admin has set up that partners can't order right now, and why.
 * A fruit and pouch pair with no fill weight is a choice, not a gap; a fruit
 * with no pouch at all, or a pair missing a rate, is.
 */
export async function getCatalogGaps(at = new Date()): Promise<CatalogGap[]> {
  const [products, pouches] = await Promise.all([
    db.product.findMany({ where: { active: true }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }], include: { rates: true, fills: true } }),
    db.pouch.findMany({
      where: { active: true },
      orderBy: [{ sortOrder: "asc" }, { code: "asc" }],
      include: { rates: true, shippingRates: true, labelSpec: { include: { rates: true } }, _count: { select: { fills: true } } },
    }),
  ]);
  const gaps: CatalogGap[] = [];
  const pouchIds = new Set(pouches.map((p) => p.id));
  for (const p of pouches) {
    const missing = [
      rateAt(p.rates, at) ? null : "pouch rate",
      rateAt(p.labelSpec.rates, at) ? null : `rate for label ${p.labelSpec.code}`,
      rateAt(p.shippingRates, at) ? null : "shipping rate",
    ].filter(Boolean);
    if (missing.length) gaps.push({ what: `Pouch ${p.code}`, why: `No ${missing.join(", no ")} in effect today`, tab: "pouches" });
    else if (p._count.fills === 0) gaps.push({ what: `Pouch ${p.code}`, why: "No fruit has a fill weight for it yet", tab: "fills" });
  }
  for (const prod of products) {
    if (!rateAt(prod.rates, at)) gaps.push({ what: prod.name, why: "No rate per kg in effect today", tab: "products" });
    if (!prod.fills.some((f) => pouchIds.has(f.pouchId))) gaps.push({ what: prod.name, why: "No fill weight in any pouch on offer", tab: "fills" });
  }
  return gaps;
}
