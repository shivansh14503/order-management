import type { CatalogOption, CatalogPouch, CatalogProduct } from "@/lib/catalog";
import { MAX_QTY } from "@/lib/limits";
import { orderableQty, pricePerPiece, type PieceBreakdown } from "@/lib/pricing";
import { shippingRateFor, type ShippingSetup } from "@/lib/shipping";
import { gramsByProduct, ratePerKgAt, volumeTiers, type VolumeInput } from "@/lib/volume";

/** One line of an order: a fruit in a pouch size, the weight in each pouch and how many pouches. */
export type OrderLine = { productId: string; pouchId: string; fillGrams: number; quantity: number };

type PricedProduct = Pick<CatalogProduct, "id" | "standardRatePerKgPaise" | "volumeRates"> & { options: Pick<CatalogOption, "pouchId" | "price">[] };

/** The part of the catalog that prices come from. */
export type PriceList = {
  products: PricedProduct[];
  pouches: Pick<CatalogPouch, "id" | "qtyStep" | "shippingRatePaise">[];
  shipping: ShippingSetup;
};

/** What the weight rates of a product need, for the customer the catalog was made for. */
export function volumeInput(product: Pick<PricedProduct, "standardRatePerKgPaise" | "volumeRates">, option: Pick<CatalogOption, "price">): VolumeInput {
  return {
    ratePerKgPaise: option.price.ratePerKgPaise,
    standardRatePerKgPaise: product.standardRatePerKgPaise,
    volumeRates: product.volumeRates,
  };
}

function find(line: OrderLine, list: PriceList) {
  const product = list.products.find((p) => p.id === line.productId);
  const option = product?.options.find((o) => o.pouchId === line.pouchId);
  const pouch = list.pouches.find((p) => p.id === line.pouchId);
  if (!product || !option || !pouch) throw new Error("This fruit isn't sold in this pouch");
  return { product, option, pouch };
}

/**
 * The price of one piece on every line of an order. The order form shows these
 * and the server charges them, so both must go through here. Lines are priced
 * together: all the grams of a fruit on the order decide its rate per kg. The
 * pouches on a line and the destination decide its shipping.
 */
export function priceLines(lines: OrderLine[], list: PriceList, state?: string | null): PieceBreakdown[] {
  const grams = gramsByProduct(lines);
  return lines.map((line) => {
    const { product, option, pouch } = find(line, list);
    return pricePerPiece({
      ...option.price,
      fillGrams: line.fillGrams,
      ratePerKgPaise: ratePerKgAt(volumeInput(product, option), grams.get(line.productId)!),
      shippingRatePaise: shippingRateFor(
        { pouchId: option.pouchId, quantity: line.quantity, state, standardRatePaise: pouch.shippingRatePaise ?? option.price.shippingRatePaise },
        list.shipping,
      ).ratePaise,
    });
  });
}

export type VolumeOffer = {
  /** The weight of this fruit on the order that the cheaper rate starts from. */
  fromGrams: number;
  /** Pouches on the last line then, and how many more that is than now. */
  quantity: number;
  extra: number;
  unitPricePaise: number;
  /** What all of this fruit on the order costs less than at today's prices per piece. */
  savingPaise: number;
};

/** The next cheaper rate that more pouches on the last line would reach, or null. */
export function nextVolumeOffer(lines: OrderLine[], list: PriceList, state?: string | null): VolumeOffer | null {
  const line = lines[lines.length - 1];
  const { product, option, pouch } = find(line, list);
  const now = priceLines(lines, list, state);
  const otherGrams = gramsByProduct(lines).get(line.productId)! - line.fillGrams * line.quantity;
  for (const { fromGrams } of volumeTiers(volumeInput(product, option))) {
    const quantity = orderableQty(Math.ceil((fromGrams - otherGrams) / line.fillGrams), pouch);
    if (quantity <= line.quantity || quantity > MAX_QTY) continue;
    const more = [...lines.slice(0, -1), { ...line, quantity }];
    const then = priceLines(more, list, state);
    const savingPaise = more.reduce((sum, l, i) => (l.productId === line.productId ? sum + (now[i].unitPricePaise - then[i].unitPricePaise) * l.quantity : sum), 0);
    if (savingPaise <= 0) continue;
    return { fromGrams, quantity, extra: quantity - line.quantity, unitPricePaise: then[then.length - 1].unitPricePaise, savingPaise };
  }
  return null;
}
