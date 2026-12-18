import "server-only";
import { db } from "@/lib/db";
import { pricePerPiece, snapFillGrams, type FillRule, type PieceBreakdown } from "@/lib/pricing";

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
  widthIn: number;
  heightIn: number;
  labelCode: string;
  labelWidthIn: number;
  labelHeightIn: number;
  zone: { x: number; y: number; w: number; h: number };
  minQty: number;
  qtyStep: number;
  /** Set when partners choose the fill weight for this pouch size. */
  adjustable: { minGrams: number; maxGrams: number; stepGrams: number } | null;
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
  pastel: string;
  hsnCode: string | null;
  gstBps: number;
  ratePerKgPaise: number | null;
  /** Rate per kg for bulk orders, if one is set. */
  bulkRatePerKgPaise: number | null;
  standardRatePerKgPaise: number | null;
  special: boolean;
  /** Pouches this product can be ordered in, with the price per piece. */
  options: CatalogOption[];
};

export type Catalog = { products: CatalogProduct[]; pouches: CatalogPouch[]; at: string };

/**
 * Everything needed to price an order at `at`, for one customer (their
 * special rates win) or for the standard price list.
 * A product × pouch pair is only offered when it has a fill weight and every
 * rate it needs is set.
 */
export async function getCatalog(opts: { customerId?: string; at?: Date; includeInactive?: boolean } = {}): Promise<Catalog> {
  const at = opts.at ?? new Date();
  const activeOnly = opts.includeInactive ? {} : { active: true };
  const [products, pouches, specials] = await Promise.all([
    db.product.findMany({
      where: activeOnly,
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      include: { rates: true, fills: true, bulkRates: true },
    }),
    db.pouch.findMany({
      where: activeOnly,
      orderBy: [{ sortOrder: "asc" }, { code: "asc" }],
      include: { rates: true, shippingRates: true, labelSpec: { include: { rates: true } } },
    }),
    opts.customerId
      ? db.customerProductRate.findMany({ where: { customerId: opts.customerId } })
      : Promise.resolve([]),
  ]);

  const catalogPouches: CatalogPouch[] = pouches.map((p) => ({
    id: p.id,
    code: p.code,
    widthIn: p.widthIn,
    heightIn: p.heightIn,
    labelCode: p.labelSpec.code,
    labelWidthIn: p.labelSpec.widthIn,
    labelHeightIn: p.labelSpec.heightIn,
    zone: { x: p.zoneX, y: p.zoneY, w: p.zoneW, h: p.zoneH },
    minQty: p.minQty,
    qtyStep: p.qtyStep,
    adjustable:
      p.fillMode === "ADJUSTABLE" && p.minFillGrams && p.maxFillGrams
        ? { minGrams: p.minFillGrams, maxGrams: p.maxFillGrams, stepGrams: p.fillStepGrams }
        : null,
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
      const rule: FillRule = pouch.adjustable ? { mode: "ADJUSTABLE", ...pouch.adjustable } : { mode: "FIXED", fillGrams: fill.fillGrams };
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
      pastel: prod.pastel,
      hsnCode: prod.hsnCode,
      gstBps: prod.gstBps,
      ratePerKgPaise,
      bulkRatePerKgPaise: rateAt(prod.bulkRates, at)?.ratePerKgPaise ?? null,
      standardRatePerKgPaise: standard,
      special: special != null,
      options,
    };
  });

  return { products: catalogProducts, pouches: catalogPouches, at: at.toISOString() };
}
