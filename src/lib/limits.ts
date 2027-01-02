/**
 * The most a field takes, in one place. They catch a slipped digit and keep
 * every amount inside the database's 32-bit columns (paise, about ₹2.14 crore).
 */

/** The longest text, in characters. */
export const MAX_TEXT = { name: 120, blurb: 120, company: 160, email: 200, line: 200, city: 80, short: 60, medium: 100, link: 500, comment: 500, note: 1000, long: 2000 } as const;

/** A payment, a credit limit or the total of one order: ₹2 crore, in paise. */
export const MAX_AMOUNT = 200_00_000_00;
/** Rate per kg: ₹1,00,000, in paise. */
export const MAX_KG_RATE = 1_00_000_00;
/** Pouch, label and shipping rate for one pouch: ₹10,000, in paise. */
export const MAX_PIECE_RATE = 10_000_00;

/** Pouches on one order line. */
export const MAX_QTY = 1_00_000;
/** Kilograms of one fruit on a bulk order. */
export const MAX_BULK_KG = 10_000;
/** Lines on one order. */
export const MAX_LINES = 20;
/** Weight of the fruit in one pouch: 10 kg. */
export const MAX_FILL_GRAMS = 10_000;

/** Days a partner on credit can have to pay. */
export const MAX_CREDIT_DAYS = 365;
/** The highest GST rate, in percent. */
export const MAX_GST_PCT = 40;

const MB = 1024 * 1024;
/** Labels and documents. */
export const MAX_UPLOAD_BYTES = 20 * MB;
/** A product or pouch photo. Everything saved with one form has to stay under Vercel's 4.5 MB for a request. */
export const MAX_PHOTO_BYTES = 4 * MB;
