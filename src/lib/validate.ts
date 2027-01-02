import { formatCount, formatPaise } from "@/lib/format";
import { MAX_PHOTO_BYTES, MAX_TEXT, MAX_UPLOAD_BYTES } from "@/lib/limits";
import { kgToGrams, rupeesToPaise } from "@/lib/pricing";
import { stateKey } from "@/lib/shipping";
import { INDIAN_STATES } from "@/lib/states";

/**
 * What counts as a phone number, a GSTIN, a sensible amount and so on. Kept
 * pure, so the browser, the server and the tests all use the same rules. The
 * forms that use them are in lib/form-checks.
 */

// ───────────────────────────── Text ─────────────────────────────

/**
 * Characters nobody can see: control characters, which the database refuses, and
 * the direction marks that come along with a number copied from WhatsApp or a
 * contact card. Line breaks and tabs stay, and so do the joiners Hindi needs.
 */
const UNSEEN = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u200b\u200e\u200f\u202a-\u202e\u2060-\u2064\u2066-\u2069\ufeff]/g;

export const dropUnseen = (value: string) => value.replace(UNSEEN, "");
export const cleanText = (value: unknown): string => (typeof value === "string" ? dropUnseen(value).trim() : "");

export const tooLong = (length: number, max: number) => `Use at most ${formatCount(max)} characters. This has ${formatCount(length)}.`;

// ───────────────────────────── Phone ─────────────────────────────

/** "+91 98765 43210", "098765-43210" and "9876543210" are all 9876543210. */
export function phoneDigits(value: string): string {
  const digits = value.replace(/\D/g, "").replace(/^0+/, "");
  return digits.length > 10 && digits.startsWith("91") ? digits.slice(2).replace(/^0+/, "") : digits;
}

/** What is wrong with an Indian mobile number, or null. */
export function phoneError(value: string): string | null {
  const digits = phoneDigits(value);
  if (!/^[+\d\s().-]+$/.test(cleanText(value)) || !digits) return "Enter a mobile number with 10 digits";
  if (digits.length !== 10) return `A mobile number has 10 digits. This one has ${digits.length}.`;
  if (!/^[6-9]/.test(digits)) return "Indian mobile numbers start with 6, 7, 8 or 9";
  return null;
}

export const isPhone = (value: string) => phoneError(value) === null;

/** What a saved phone number looks like in a phone box. One that isn't a phone number stays, to be put right. */
export const phoneInBox = (saved: string) => phoneDigits(saved) || saved;

/** How a phone number is shown: "+91 98765 43210". Anything else is left as it was saved. */
export function formatPhone(value: string): string {
  if (!isPhone(value)) return value;
  const d = phoneDigits(value);
  return `+91 ${d.slice(0, 5)} ${d.slice(5)}`;
}

// ───────────────────────────── Email and links ─────────────────────────────

const ATOM = "[a-z0-9!#$%&'*+/=?^_`{|}~-]+";
const EMAIL_RE = new RegExp(`^${ATOM}(?:\\.${ATOM})*@(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\\.)+[a-z]{2,}$`, "i");
export const isEmail = (value: string) => value.length <= MAX_TEXT.email && EMAIL_RE.test(value);

/** A full web address on a real domain, like https://www.delhivery.com/track. */
export function isLink(value: string): boolean {
  if (!/^https?:\/\/[^\s]+$/i.test(value)) return false;
  try {
    return /^[^.]+(\.[^.]+)+$/.test(new URL(value).hostname);
  } catch {
    return false;
  }
}

// ───────────────────────────── Places ─────────────────────────────

/** Six digits, and no PIN code starts with 0. */
export const isPin = (value: string) => /^[1-9]\d{5}$/.test(value);

/** Old and short names people still type. */
const STATE_ALIASES: Record<string, (typeof INDIAN_STATES)[number]> = {
  orissa: "Odisha",
  pondicherry: "Puducherry",
  newdelhi: "Delhi",
  nctofdelhi: "Delhi",
  delhincr: "Delhi",
  uttaranchal: "Uttarakhand",
  andamanandnicobar: "Andaman and Nicobar Islands",
  dadraandnagarhaveli: "Dadra and Nagar Haveli and Daman and Diu",
  damananddiu: "Dadra and Nagar Haveli and Daman and Diu",
  chattisgarh: "Chhattisgarh",
};
const STATE_BY_KEY = new Map<string, string>([...Object.entries(STATE_ALIASES), ...INDIAN_STATES.map((s): [string, string] => [stateKey(s), s])]);

/** The state as it is on our lists ("tamilnadu" → "Tamil Nadu"), or null. */
export const stateName = (value: string) => STATE_BY_KEY.get(stateKey(value)) ?? null;

// ───────────────────────────── Tax and food numbers ─────────────────────────────

/**
 * What a box with a fixed length holds after typing or pasting. Once it is full
 * it takes nothing more: what it held stays, rather than losing its last character.
 */
export function typeLimited(before: string, next: string, max: number): string {
  // Something longer that was saved before these rules can still be shortened.
  return next.length <= max || next.length < before.length ? next : before;
}

/** What someone types into a GSTIN or PAN box: capitals and digits only. */
export const cleanCode = (value: string, length: number) => value.toUpperCase().replace(/[^0-9A-Z]/g, "").slice(0, length);
export const cleanDigits = (value: string, length: number) => value.replace(/\D/g, "").slice(0, length);

/** PAN: five letters, four digits, a letter. */
export const PAN_RE = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
export const PAN_HELP = "A PAN has 10 characters, like ABCDE1234F";

/** GSTIN: 2-digit state code, PAN, entity number, "Z", check character. */
export const GSTIN_RE = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][0-9A-Z]Z[0-9A-Z]$/;
/** A made-up number that passes every check, for hints and trying things out. */
export const GSTIN_EXAMPLE = "06ABCDE1234F1Z4";

/** The state behind the first two digits of a GSTIN. */
const GST_STATES: Record<string, (typeof INDIAN_STATES)[number]> = {
  "01": "Jammu and Kashmir",
  "02": "Himachal Pradesh",
  "03": "Punjab",
  "04": "Chandigarh",
  "05": "Uttarakhand",
  "06": "Haryana",
  "07": "Delhi",
  "08": "Rajasthan",
  "09": "Uttar Pradesh",
  "10": "Bihar",
  "11": "Sikkim",
  "12": "Arunachal Pradesh",
  "13": "Nagaland",
  "14": "Manipur",
  "15": "Mizoram",
  "16": "Tripura",
  "17": "Meghalaya",
  "18": "Assam",
  "19": "West Bengal",
  "20": "Jharkhand",
  "21": "Odisha",
  "22": "Chhattisgarh",
  "23": "Madhya Pradesh",
  "24": "Gujarat",
  "26": "Dadra and Nagar Haveli and Daman and Diu",
  "27": "Maharashtra",
  "29": "Karnataka",
  "30": "Goa",
  "31": "Lakshadweep",
  "32": "Kerala",
  "33": "Tamil Nadu",
  "34": "Puducherry",
  "35": "Andaman and Nicobar Islands",
  "36": "Telangana",
  "37": "Andhra Pradesh",
  "38": "Ladakh",
};

export const gstState = (gstin: string) => GST_STATES[gstin.slice(0, 2)] ?? null;
/** Characters 3 to 12 of a GSTIN are the holder's PAN. */
export const panFromGstin = (gstin: string) => gstin.slice(2, 12);

const BASE36 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";

/** The last character of a GSTIN, worked out from the first 14 (Luhn mod 36), so a typing mistake shows. */
export function gstinCheckChar(first14: string): string {
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const n = BASE36.indexOf(first14[i]) * (i % 2 === 0 ? 1 : 2);
    sum += Math.floor(n / 36) + (n % 36);
  }
  return BASE36[(36 - (sum % 36)) % 36];
}

/** What is wrong with a GSTIN, or null. Takes it as cleanCode leaves it. */
export function gstinError(gstin: string): string | null {
  if (gstin.length !== 15) return `A GSTIN has 15 characters, like ${GSTIN_EXAMPLE}. This one has ${gstin.length}.`;
  if (!GSTIN_RE.test(gstin)) return `That GSTIN doesn't look right. It should look like ${GSTIN_EXAMPLE}.`;
  if (!gstState(gstin)) return `That GSTIN doesn't look right. No state has the code ${gstin.slice(0, 2)}.`;
  if (gstinCheckChar(gstin) !== gstin[14]) return "There is a typing mistake in that GSTIN. Check it against the GST certificate.";
  return null;
}

export const isGstin = (gstin: string) => gstinError(gstin) === null;

export const FSSAI_LENGTH = 14;

/** What is wrong with an FSSAI number, or null. Licences start with 1, registrations with 2. */
export function fssaiError(digits: string): string | null {
  if (digits.length !== FSSAI_LENGTH) return `An FSSAI number has ${FSSAI_LENGTH} digits. This one has ${digits.length}.`;
  if (!/^[12]/.test(digits)) return "FSSAI numbers start with 1 (licence) or 2 (registration)";
  return null;
}

/** HSN codes have 4, 6 or 8 digits. */
export const isHsn = (digits: string) => /^(\d{4}|\d{6}|\d{8})$/.test(digits);

// ───────────────────────────── Numbers ─────────────────────────────

/** Rupees without the paise when there are none: "₹1,00,000". */
const rupees = (paise: number) => formatPaise(paise).replace(/\.00$/, "");

/** What is wrong with an amount typed in rupees, or null. */
export function moneyError(text: string, { min = 0, max }: { min?: number; max: number }): string | null {
  const paise = rupeesToPaise(text);
  if (paise == null) return /^-/.test(text.trim()) ? "This can't be below zero" : "Enter an amount in rupees, like 1200 or 1200.50";
  if (paise < min) return min === 1 ? "Enter an amount above zero" : `Enter ${rupees(min)} or more`;
  if (paise > max) return `That is too high. The most is ${rupees(max)}.`;
  return null;
}

/** A whole number as typed ("1,000"), or null. */
export function wholeNumber(text: string): number | null {
  const s = text.trim().replace(/,/g, "");
  return /^\d{1,15}$/.test(s) ? Number(s) : null;
}

/**
 * What a box for a count holds after typing or pasting: "1,200" is 1200 and
 * "12.00" is 12. It takes no more digits than `max` has.
 */
export function typedCount(before: number, typed: string, max: number): number {
  const digits = typed.replace(/\.\d*$/, "").replace(/\D/g, "").replace(/^0+/, "");
  return digits.length > String(max).length ? before : Number(digits);
}

/** What is wrong with a whole number, or null. */
export function wholeError(text: string, { min, max }: { min: number; max: number }): string | null {
  const n = wholeNumber(text);
  if (n == null) return "Enter a whole number, without letters or decimals";
  if (n < min || n > max) return `Enter a number from ${formatCount(min)} to ${formatCount(max)}`;
  return null;
}

/** A number with decimals as typed ("2.5"), or null. */
export function decimalNumber(text: string): number | null {
  const s = text.trim().replace(/,/g, "");
  return /^(\d{1,9}(\.\d{1,4})?|\.\d{1,4})$/.test(s) ? Number(s) : null;
}

export function decimalError(text: string, { min, max }: { min: number; max: number }): string | null {
  const n = decimalNumber(text);
  if (n == null) return "Enter a number, like 4 or 4.5";
  if (n < min || n > max) return `Enter a number from ${formatCount(min)} to ${formatCount(max)}`;
  return null;
}

/** What is wrong with a weight typed in kilograms, or null. */
export function kgError(text: string, { max }: { max: number }): string | null {
  const grams = kgToGrams(text);
  if (grams == null) return "Enter a weight in kilograms, like 10 or 2.5";
  if (grams <= 0) return "Enter a weight above zero";
  if (grams > max * 1000) return `That is too high. The most is ${formatCount(max)} kg.`;
  return null;
}

// ───────────────────────────── Dates ─────────────────────────────

/** True for a real day written yyyy-mm-dd; 31 February isn't one. */
export function isDay(value: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return false;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return d.getUTCFullYear() === Number(m[1]) && d.getUTCMonth() === Number(m[2]) - 1 && d.getUTCDate() === Number(m[3]);
}

/** yyyy-mm-dd, some years on. */
export const yearsOn = (day: string, years: number) => `${Number(day.slice(0, 4)) + years}${day.slice(4)}`;

/** "2026-12-18" as midnight India time. */
export const midnightIST = (day: string) => new Date(`${day}T00:00:00+05:30`);

export const DATE_HELP = "Use dd/mm/yyyy, like 19/12/2027";

// ───────────────────────────── Passwords ─────────────────────────────

export const PASSWORD_MIN = 10;
/** bcrypt reads 72 bytes and ignores the rest. */
const PASSWORD_MAX_BYTES = 72;

export function passwordError(password: string): string | null {
  if (password.length < PASSWORD_MIN) return `Use at least ${PASSWORD_MIN} characters`;
  if (new TextEncoder().encode(password).length > PASSWORD_MAX_BYTES) return `Use at most ${PASSWORD_MAX_BYTES} characters`;
  // Almost always copied along by mistake, and then the login doesn't work.
  if (password !== password.trim()) return "Take out the space at the start or the end";
  return null;
}

// ───────────────────────────── Files ─────────────────────────────

/** What is wrong with a document or label before it is sent, or null. The server looks inside the file as well. */
export function uploadError(file: { name: string; type: string; size: number }): string | null {
  // Some computers leave the type out, so the name decides then.
  const known = file.type ? /^(image\/(png|jpe?g)|application\/pdf)$/i.test(file.type) : /\.(png|jpe?g|pdf)$/i.test(file.name);
  if (!known) return "Use a PDF, PNG or JPG file";
  if (file.size === 0) return "That file is empty. Choose another one.";
  if (file.size > MAX_UPLOAD_BYTES) return "Files can be up to 20 MB";
  return null;
}

/** What is wrong with a product or pouch photo, or null. */
export function photoError(file: { name: string; type: string; size: number }): string | null {
  const known = file.type ? /^image\/(png|jpe?g|webp)$/i.test(file.type) : /\.(png|jpe?g|webp)$/i.test(file.name);
  if (!known) return "Use a JPG, PNG or WebP photo";
  if (file.size === 0) return "That file is empty. Choose another photo.";
  if (file.size > MAX_PHOTO_BYTES) return "Photos can be up to 4 MB";
  return null;
}
