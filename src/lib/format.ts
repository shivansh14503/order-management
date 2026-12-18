/**
 * Money is stored as integer paise everywhere. These helpers format it the way
 * snobite.in does, with Indian digit grouping (1,40,000.00).
 */
const inr = new Intl.NumberFormat("en-IN", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** 14000000 -> "₹1,40,000.00" */
export function formatPaise(paise: number, opts: { symbol?: "₹" | "Rs. " } = {}): string {
  if (!Number.isInteger(paise)) throw new Error(`Paise must be an integer, got ${paise}`);
  const symbol = opts.symbol ?? "₹";
  const sign = paise < 0 ? "-" : "";
  return `${sign}${symbol}${inr.format(Math.abs(paise) / 100)}`;
}

/** 5000 -> "5,000" */
export function formatCount(n: number): string {
  return new Intl.NumberFormat("en-IN").format(n);
}
