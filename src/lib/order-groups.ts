import type { Status } from "@/lib/workflow";

/** Quick filters on the orders list. Grouping only: the workflow itself is unchanged. */
export const ORDER_GROUPS = {
  action: { label: "Needs action", statuses: ["ARTWORK_REVIEW", "APPROVED", "IN_PRODUCTION", "PACKED"] },
  partner: { label: "Waiting on partner", statuses: ["PLACED", "CHANGES_REQUESTED"] },
  done: { label: "Done", statuses: ["DISPATCHED", "DELIVERED", "CANCELLED"] },
} as const satisfies Record<string, { label: string; statuses: Status[] }>;

export type OrderGroup = keyof typeof ORDER_GROUPS;
export const isOrderGroup = (v: unknown): v is OrderGroup => typeof v === "string" && v in ORDER_GROUPS;
