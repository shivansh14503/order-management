import "server-only";
import { db } from "@/lib/db";
import { pouchBackImageSrc, pouchImageSrc, productImageSrc } from "@/lib/product-image";
import { sizeText } from "@/lib/sizes";
import { advanceDuePaise, type Status } from "@/lib/workflow";

/** Everything the order detail pages show. `customerId` scopes it to one partner, who never sees test orders. */
export async function getOrderView(id: string, customerId?: string) {
  const order = await db.order.findFirst({
    where: { id, ...(customerId ? { customerId, isTest: false } : {}) },
    include: {
      customer: { include: { paymentTerm: true } },
      items: {
        include: {
          artworks: { orderBy: { version: "desc" }, include: { reviews: { orderBy: { createdAt: "asc" } } } },
        },
      },
      events: { orderBy: { createdAt: "asc" } },
      payments: { orderBy: { receivedAt: "asc" } },
      dispatch: true,
    },
  });
  if (!order) return null;

  const [pouches, products] = await Promise.all([
    db.pouch.findMany({ where: { id: { in: order.items.flatMap((i) => (i.pouchId ? [i.pouchId] : [])) } } }),
    db.product.findMany({ where: { id: { in: order.items.map((i) => i.productId) } } }),
  ]);
  const items = order.items.map((item) => {
    const p = pouches.find((x) => x.id === item.pouchId);
    const prod = products.find((x) => x.id === item.productId);
    return {
      ...item,
      imageUrl: prod ? productImageSrc(prod) : null,
      pouch: {
        widthIn: p?.widthIn ?? 4,
        heightIn: p?.heightIn ?? 6,
        imageUrl: p ? pouchImageSrc(p) : null,
        zone: { x: p?.zoneX ?? 0.25, y: p?.zoneY ?? 0.3, w: p?.zoneW ?? 0.5, h: p?.zoneH ?? 0.45 },
        back: {
          zone: { x: p?.backZoneX ?? 0.12, y: p?.backZoneY ?? 0.24, w: p?.backZoneW ?? 0.76, h: p?.backZoneH ?? 0.5 },
          imageUrl: p ? pouchBackImageSrc(p) : null,
        },
        labelCode: item.labelCode ?? "",
        // The order keeps only the label's name. If the pouch has another label by now, its size isn't this order's.
        labelSize: p && p.labelCode === item.labelCode ? sizeText(p.labelWidthIn, p.labelHeightIn, p.labelUnit) : null,
      },
    };
  });

  const paid = order.payments.reduce((s, p) => s + p.amountPaise, 0);
  const owes = (paise: number) => (order.status === "CANCELLED" ? 0 : Math.max(0, paise - paid));
  const advanceDue = advanceDuePaise({ termType: order.termType, advancePct: order.advancePct, totalPaise: order.totalPaise });
  return {
    ...order,
    status: order.status as Status,
    items,
    money: {
      paid,
      advanceDue,
      advanceOutstanding: owes(advanceDue),
      balance: owes(order.totalPaise),
    },
  };
}

export type OrderView = NonNullable<Awaited<ReturnType<typeof getOrderView>>>;

/** Short "Banana 4x6 × 5,000 + 1 more" description. */
export function itemsSummary(items: { productName: string; pouchCode: string; quantity: number; unit?: string }[]) {
  if (!items.length) return "";
  const n = new Intl.NumberFormat("en-IN").format(items[0].quantity);
  const first = items[0].unit === "kg" ? `${items[0].productName} bulk × ${n} kg` : `${items[0].productName} ${items[0].pouchCode} × ${n}`;
  return items.length > 1 ? `${first} + ${items.length - 1} more` : first;
}
