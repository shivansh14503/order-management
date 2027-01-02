/** A rate that counts from a date. Two can start on the same day; then the one saved last counts. */
type DatedRate = { effectiveFrom: Date; createdAt: Date };

/** Sorts rates newest first: by the day they start, then by when they were saved. */
export function newestRateFirst(a: DatedRate, b: DatedRate): number {
  return b.effectiveFrom.getTime() - a.effectiveFrom.getTime() || b.createdAt.getTime() - a.createdAt.getTime();
}

/** The rate in effect at `at`, or null if none has started yet. */
export function rateAt<T extends DatedRate>(rows: T[], at: Date): T | null {
  return rows.filter((r) => r.effectiveFrom <= at).sort(newestRateFirst)[0] ?? null;
}
