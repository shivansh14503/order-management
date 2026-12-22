import "server-only";
import type { Prisma } from "@/generated/prisma/client";

type Params = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");

/** Filters of the MRP log, shared by the page and its CSV download. */
export function mrpLogFilters(sp: Params) {
  return { product: one(sp.product), customer: one(sp.customer), test: one(sp.test) === "1" };
}

export function mrpLogWhere({ product, customer, test }: ReturnType<typeof mrpLogFilters>): Prisma.MrpChangeWhereInput {
  return { isTest: test, ...(product ? { productId: product } : {}), ...(customer ? { customerId: customer } : {}) };
}
