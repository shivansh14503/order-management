/**
 * Order workflow rules, kept pure so they can be unit tested.
 *
 * Artwork drives the early stages automatically:
 *   PLACED (some line has no artwork) → ARTWORK_REVIEW → CHANGES_REQUESTED ↺ → APPROVED
 * The team then moves the order on by hand, subject to the payment term:
 *   APPROVED → IN_PRODUCTION → PACKED → DISPATCHED → DELIVERED
 */
export const STATUSES = [
  "PLACED",
  "ARTWORK_REVIEW",
  "CHANGES_REQUESTED",
  "APPROVED",
  "IN_PRODUCTION",
  "PACKED",
  "DISPATCHED",
  "DELIVERED",
  "CANCELLED",
] as const;
export type Status = (typeof STATUSES)[number];
export type TermType = "ADVANCE" | "SPLIT" | "CREDIT";
export type ArtworkState = "PENDING" | "APPROVED" | "CHANGES_REQUESTED";

export const STATUS_LABEL: Record<Status, string> = {
  PLACED: "Awaiting artwork",
  ARTWORK_REVIEW: "Artwork review",
  CHANGES_REQUESTED: "Changes requested",
  APPROVED: "Approved",
  IN_PRODUCTION: "In production",
  PACKED: "Packed",
  DISPATCHED: "Dispatched",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
};

const ARTWORK_STAGES: readonly Status[] = ["PLACED", "ARTWORK_REVIEW", "CHANGES_REQUESTED", "APPROVED"];

export function isArtworkStage(s: Status) {
  return ARTWORK_STAGES.includes(s);
}

/**
 * The status an order in an artwork stage should have, from the latest
 * artwork of each line (null = no artwork yet). Later stages are left alone.
 */
export function statusFromArtwork(current: Status, latest: (ArtworkState | null)[]): Status {
  if (!isArtworkStage(current)) return current;
  if (latest.length === 0 || latest.some((a) => a === null)) {
    return latest.some((a) => a === "CHANGES_REQUESTED") ? "CHANGES_REQUESTED" : "PLACED";
  }
  if (latest.some((a) => a === "CHANGES_REQUESTED")) return "CHANGES_REQUESTED";
  if (latest.every((a) => a === "APPROVED")) return "APPROVED";
  return "ARTWORK_REVIEW";
}

export type PaymentFacts = {
  termType: TermType;
  advancePct: number;
  totalPaise: number;
  paidPaise: number;
  /** For credit terms: amount the customer owes on other open orders. */
  otherOutstandingPaise?: number;
  creditLimitPaise?: number | null;
  /** The partner has no FSSAI number yet and Settings says to hold their packing. */
  fssaiHold?: boolean;
};

export const FSSAI_HOLD = "This partner hasn't added their FSSAI number yet";

export function advanceDuePaise(f: Pick<PaymentFacts, "termType" | "advancePct" | "totalPaise">): number {
  if (f.termType === "CREDIT") return 0;
  const pct = f.termType === "ADVANCE" ? 100 : f.advancePct;
  return Math.ceil((f.totalPaise * pct) / 100);
}

/** Why the order can't start production, or null if it can. */
export function productionBlocker(f: PaymentFacts): string | null {
  return [f.fssaiHold ? FSSAI_HOLD : null, paymentBlocker(f)].filter(Boolean).join(". ") || null;
}

function paymentBlocker(f: PaymentFacts): string | null {
  if (f.termType === "CREDIT") {
    if (f.creditLimitPaise == null) return null;
    const exposure = (f.otherOutstandingPaise ?? 0) + f.totalPaise - f.paidPaise;
    return exposure > f.creditLimitPaise ? "This order takes the customer over their credit limit" : null;
  }
  const due = advanceDuePaise(f);
  return f.paidPaise >= due ? null : `Advance not received yet (${f.termType === "ADVANCE" ? "full payment" : `${f.advancePct}%`} needed)`;
}

/** Why the order can't be dispatched, or null if it can. */
export function dispatchBlocker(f: PaymentFacts): string | null {
  if (f.termType === "CREDIT") return null;
  return f.paidPaise >= f.totalPaise ? null : "Balance must be paid before dispatch";
}

/** Manual moves the team can make from each status. */
export const MANUAL_NEXT: Partial<Record<Status, Status>> = {
  APPROVED: "IN_PRODUCTION",
  IN_PRODUCTION: "PACKED",
  PACKED: "DISPATCHED",
  DISPATCHED: "DELIVERED",
};

export function canCancel(s: Status) {
  return isArtworkStage(s);
}

/** Customer can upload a new artwork version for a line in these states. */
export function customerCanUpload(orderStatus: Status, latest: ArtworkState | null) {
  if (!isArtworkStage(orderStatus)) return false;
  return latest === null || latest === "CHANGES_REQUESTED";
}
