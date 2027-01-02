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

const kilos = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 3 });

/** 10500 -> "10.5 kg", 750 -> "750 g" */
export function formatGrams(grams: number): string {
  return grams < 1000 ? `${grams} g` : `${kilos.format(grams / 1000)} kg`;
}

const inrWhole = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });

/** Whole rupees for summaries and lists: 74641875 -> "₹7,46,419". Order pages and rates keep paise. */
export function formatRupees(paise: number): string {
  if (!Number.isInteger(paise)) throw new Error(`Paise must be an integer, got ${paise}`);
  const sign = paise < 0 ? "-" : "";
  return `${sign}₹${inrWhole.format(Math.round(Math.abs(paise) / 100))}`;
}
