import type { CatalogOption, CatalogPouch, CatalogProduct } from "@/lib/catalog";
import { pricePerPiece, type PieceBreakdown } from "@/lib/pricing";
import { shippingRateFor, type ShippingSetup } from "@/lib/shipping";
import { ratePerKgAt, type VolumeInput } from "@/lib/volume";

/** What the quantity rates of this product and pouch need. */
export function volumeInput(product: Pick<CatalogProduct, "standardRatePerKgPaise" | "volumeRates">, option: Pick<CatalogOption, "pouchId" | "price">): VolumeInput {
  return {
    pouchId: option.pouchId,
    ratePerKgPaise: option.price.ratePerKgPaise,
    standardRatePerKgPaise: product.standardRatePerKgPaise,
    volumeRates: product.volumeRates,
  };
}

/**
 * The price of one piece on an order line. The order form shows this and the
 * server charges it, so both must go through here: the quantity decides the
 * rate per kg, and the quantity and destination decide the shipping.
 */
export function linePrice(
  line: { fillGrams: number; quantity: number; state?: string | null },
  item: {
    product: Pick<CatalogProduct, "standardRatePerKgPaise" | "volumeRates">;
    option: Pick<CatalogOption, "pouchId" | "price">;
    pouch: Pick<CatalogPouch, "shippingRatePaise">;
  },
  shipping: ShippingSetup,
): PieceBreakdown {
  const { option, pouch, product } = item;
  return pricePerPiece({
    ...option.price,
    fillGrams: line.fillGrams,
    ratePerKgPaise: ratePerKgAt(volumeInput(product, option), line.quantity),
    shippingRatePaise: shippingRateFor(
      { pouchId: option.pouchId, quantity: line.quantity, state: line.state, standardRatePaise: pouch.shippingRatePaise ?? option.price.shippingRatePaise },
      shipping,
    ).ratePaise,
  });
}
