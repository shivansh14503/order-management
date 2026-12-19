import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { isOrderGroup, ORDER_GROUPS, type OrderGroup } from "@/lib/order-groups";
import { STATUSES, type Status } from "@/lib/workflow";

type Params = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (typeof v === "string" ? v.trim() : "");

/** Filters on the orders list, shared by the page and its CSV download. */
export function orderFilters(sp: Params) {
  const status = STATUSES.includes(one(sp.status) as Status) ? (one(sp.status) as Status) : null;
  const group: OrderGroup | null = !status && isOrderGroup(one(sp.group)) ? (one(sp.group) as OrderGroup) : null;
  const q = one(sp.q).slice(0, 100);
  return { status, group, q };
}

export function ordersWhere({ status, group, q }: ReturnType<typeof orderFilters>, onlyStatuses?: Status[]): Prisma.OrderWhereInput {
  const statuses = group ? [...ORDER_GROUPS[group].statuses] : onlyStatuses;
  return {
    ...(status ? { status } : statuses ? { status: { in: statuses } } : {}),
    ...(q
      ? {
          OR: [
            { number: { contains: q, mode: "insensitive" } },
            { customer: { companyName: { contains: q, mode: "insensitive" } } },
            { brandName: { contains: q, mode: "insensitive" } },
          ],
        }
      : {}),
  };
}

/** Filters on the customers list, shared by the page and its CSV download. */
export function customerFilters(sp: Params) {
  const q = one(sp.q).slice(0, 100);
  const type = one(sp.type) === "BULK" || one(sp.type) === "WHITE_LABEL" ? (one(sp.type) as "BULK" | "WHITE_LABEL") : null;
  const state = one(sp.state) === "inactive" ? "inactive" : one(sp.state) === "all" ? "all" : "active";
  return { q, type, state } as const;
}

export function customersWhere({ q, type, state }: ReturnType<typeof customerFilters>): Prisma.CustomerWhereInput {
  return {
    ...(q
      ? {
          OR: [
            { companyName: { contains: q, mode: "insensitive" } },
            { contactName: { contains: q, mode: "insensitive" } },
            { email: { contains: q, mode: "insensitive" } },
            { brands: { some: { name: { contains: q, mode: "insensitive" } } } },
          ],
        }
      : {}),
    ...(type ? { type } : {}),
    ...(state === "all" ? {} : { active: state === "active" }),
  };
}

export { csv, rupees } from "@/lib/csv";
