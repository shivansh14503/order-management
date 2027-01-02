import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { MAX_TEXT } from "@/lib/limits";
import { isOrderGroup, ORDER_GROUPS, type OrderGroup } from "@/lib/order-groups";
import { cleanText, phoneDigits } from "@/lib/validate";
import { STATUSES, type Status } from "@/lib/workflow";

type Params = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => cleanText(v);

/** What someone typed into a search box. */
export const searchText = (v: string | string[] | undefined) => one(v).slice(0, MAX_TEXT.medium);

/** Finds a phone number however it was typed. They are saved as 10 digits; the ones from before may have +91 and spaces. */
export function phoneContains(q: string): Prisma.CustomerWhereInput[] {
  const digits = /^[+\d\s().-]+$/.test(q) ? phoneDigits(q) : "";
  return [{ phone: { contains: q } }, ...(digits ? [{ phone: { contains: digits } }] : [])];
}

/** Filters on the orders list (test orders are listed under Test orders), shared by the page and its CSV download. */
export function orderFilters(sp: Params) {
  const status = STATUSES.includes(one(sp.status) as Status) ? (one(sp.status) as Status) : null;
  const group: OrderGroup | null = !status && isOrderGroup(one(sp.group)) ? (one(sp.group) as OrderGroup) : null;
  return { status, group, q: searchText(sp.q) };
}

export function ordersWhere({ status, group, q }: ReturnType<typeof orderFilters>, onlyStatuses?: Status[]): Prisma.OrderWhereInput {
  const statuses = group ? [...ORDER_GROUPS[group].statuses] : onlyStatuses;
  return {
    isTest: false,
    ...(status ? { status } : statuses ? { status: { in: statuses } } : {}),
    ...(q
      ? {
          OR: [
            { number: { contains: q, mode: "insensitive" } },
            { customer: { companyName: { contains: q, mode: "insensitive" } } },
          ],
        }
      : {}),
  };
}

/** Filters on the customers list, shared by the page and its CSV download. */
export function customerFilters(sp: Params) {
  const q = searchText(sp.q);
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
          ],
        }
      : {}),
    // Partners still being set up have their own list.
    portalOpen: true,
    ...(type ? { type } : {}),
    ...(state === "all" ? {} : { active: state === "active" }),
  };
}

export { csv, rupees } from "@/lib/csv";
