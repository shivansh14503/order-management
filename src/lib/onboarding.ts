import { GSTIN_RE } from "@/lib/party";
import type { INDIAN_STATES } from "@/lib/states";

/**
 * Rules for a partner setting up their account, kept pure so the browser, the
 * server and the tests all use the same ones.
 */

export const SETUP_STEPS = [
  { slug: "company", label: "Company" },
  { slug: "documents", label: "Documents" },
  { slug: "fssai", label: "FSSAI" },
  { slug: "review", label: "Review and send" },
] as const;
export type SetupStep = (typeof SETUP_STEPS)[number]["slug"];

export type OnboardingStatus = "INVITED" | "FILLING" | "SENT" | "FIX_ASKED" | "APPROVED" | "DECLINED";

/** Partners on the "Being set up" list. */
export const BEING_SET_UP = ["INVITED", "FILLING", "SENT", "FIX_ASKED"] as const satisfies readonly OnboardingStatus[];

export const SETUP_STATUS: Record<OnboardingStatus, { label: string; tone: string }> = {
  INVITED: { label: "Invited", tone: "bg-ink/10" },
  FILLING: { label: "Filling in", tone: "bg-mint" },
  SENT: { label: "Waiting for you", tone: "bg-orange" },
  FIX_ASKED: { label: "Fix asked", tone: "bg-strawberry" },
  APPROVED: { label: "Approved", tone: "bg-mint" },
  DECLINED: { label: "Turned down", tone: "bg-ink/10" },
};

export const BUSINESS_TYPES = {
  PROPRIETORSHIP: "Proprietorship",
  PARTNERSHIP: "Partnership",
  LLP: "LLP",
  PRIVATE_LIMITED: "Private limited company",
  OTHER: "Other",
} as const;
export type BusinessType = keyof typeof BUSINESS_TYPES;

/** Where a partner belongs right now: the portal, or a page of the setup. */
export function partnerHome(p: { mustChangePassword: boolean; portalOpen: boolean; onboarding: OnboardingStatus; setupStep: number }): string {
  if (p.mustChangePassword) return "/onboarding/welcome";
  if (p.portalOpen) return "/portal";
  if (p.onboarding === "INVITED" || p.onboarding === "FILLING") return `/onboarding/${stepAt(p.setupStep)}`;
  return "/onboarding/status";
}

export function stepAt(n: number): SetupStep {
  return SETUP_STEPS[Math.min(Math.max(n, 1), SETUP_STEPS.length) - 1].slug;
}

// ───────────────────────────── Tax numbers ─────────────────────────────

/** PAN: five letters, four digits, a letter. */
export const PAN_RE = /^[A-Z]{5}[0-9]{4}[A-Z]$/;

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
export const isGstin = (gstin: string) => GSTIN_RE.test(gstin) && gstState(gstin) !== null;
/** Characters 3 to 12 of a GSTIN are the holder's PAN. */
export const panFromGstin = (gstin: string) => gstin.slice(2, 12);

/** What someone types into a GSTIN or PAN box: capitals and digits only. */
export const cleanCode = (value: string, length: number) => value.toUpperCase().replace(/[^0-9A-Z]/g, "").slice(0, length);

// ───────────────────────────── Address box ─────────────────────────────

const LINE_MAX = 200;
export const ADDRESS_MAX = 380;

/**
 * One big address box in, line 1 and line 2 out, because orders, invoices and
 * the checkout keep an address as two short lines.
 */
export function splitAddress(text: string): { line1: string; line2: string | null } {
  const parts = text
    .split(/\r?\n/)
    .map((l) => l.trim().replace(/[\s,]+$/, ""))
    .filter(Boolean);
  const all = parts.join(", ");
  if (all.length <= LINE_MAX) return { line1: all, line2: null };
  // Break after the last comma that fits, else the last space, else mid-word.
  const head = all.slice(0, LINE_MAX);
  const cut = head.lastIndexOf(", ") > 0 ? head.lastIndexOf(", ") : head.lastIndexOf(" ") > 0 ? head.lastIndexOf(" ") : LINE_MAX;
  return { line1: all.slice(0, cut), line2: all.slice(cut).replace(/^[\s,]+/, "").slice(0, LINE_MAX) };
}

export const joinAddress = (a: { line1: string; line2: string | null }) => [a.line1, a.line2].filter(Boolean).join(", ");

// ───────────────────────────── Company step ─────────────────────────────

export const COMPANY_FIELDS = [
  "companyName",
  "businessType",
  "contactName",
  "phone",
  "whatsapp",
  "email",
  "hasGstin",
  "gstin",
  "pan",
  "bill_name",
  "bill_address",
  "bill_state",
  "bill_city",
  "bill_pincode",
  "shipSame",
  "ship_name",
  "ship_address",
  "ship_state",
  "ship_city",
  "ship_pincode",
] as const;
export type CompanyField = (typeof COMPANY_FIELDS)[number];
/** Everything on the step as text, the way it is typed. Yes/no answers are "yes" and "no". */
export type CompanyValues = Record<CompanyField, string>;

export const FSSAI_FIELDS = ["hasFssai", "number", "validUntil"] as const;
export type FssaiValues = Record<(typeof FSSAI_FIELDS)[number], string>;

/** Keeps the known fields of what the browser sent, as short strings. */
export function pickValues<K extends string>(input: unknown, keys: readonly K[]): Partial<Record<K, string>> {
  const out: Partial<Record<K, string>> = {};
  if (typeof input !== "object" || input === null) return out;
  for (const k of keys) {
    const v = (input as Record<string, unknown>)[k];
    if (typeof v === "string") out[k] = v.slice(0, 500);
  }
  return out;
}

export type PlaceData = { name: string | null; line1: string; line2: string | null; city: string; state: string; pincode: string; phone: null };
export type CompanyData = {
  companyName: string;
  businessType: BusinessType;
  contactName: string;
  phone: string;
  whatsappOptIn: boolean;
  email: string;
  hasGstin: boolean;
  gstin: string | null;
  pan: string;
  billing: PlaceData;
  /** null = the same as billing. */
  shipping: PlaceData | null;
};
type Errors<K extends string> = Partial<Record<K, string>>;

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** A phone number people can be called on: 10 to 15 digits, however it is spaced. */
export function isPhone(value: string) {
  const digits = value.replace(/\D/g, "");
  return /^\+?[\d\s()-]+$/.test(value.trim()) && digits.length >= 10 && digits.length <= 15;
}

export function checkCompany(input: Partial<CompanyValues>): { data: CompanyData } | { errors: Errors<CompanyField> } {
  const v = (k: CompanyField) => (input[k] ?? "").trim();
  const errors: Errors<CompanyField> = {};
  const need = (k: CompanyField, message: string, max = 120) => {
    if (!v(k)) errors[k] = message;
    else if (v(k).length > max) errors[k] = `Keep this under ${max} characters`;
  };

  need("companyName", "Enter your company name", 160);
  if (!(v("businessType") in BUSINESS_TYPES)) errors.businessType = "Choose the type of business";
  need("contactName", "Enter the contact person's name");
  if (!isPhone(v("phone"))) errors.phone = "Enter a mobile number with at least 10 digits";
  if (!EMAIL_RE.test(v("email"))) errors.email = "Enter a valid email address";

  const hasGstin = v("hasGstin") !== "no";
  const gstin = cleanCode(v("gstin"), 15);
  const pan = hasGstin ? panFromGstin(gstin) : cleanCode(v("pan"), 10);
  if (hasGstin && !isGstin(gstin)) errors.gstin = "That GSTIN doesn't look right. It has 15 characters, like 06ABCDE1234F1Z5";
  if (!hasGstin && !PAN_RE.test(pan)) errors.pan = "That PAN doesn't look right. It has 10 characters, like ABCDE1234F";

  const place = (prefix: "bill" | "ship"): PlaceData => {
    const f = (k: "name" | "address" | "state" | "city" | "pincode") => `${prefix}_${k}` as CompanyField;
    if (v(f("name")).length > 120) errors[f("name")] = "Keep this under 120 characters";
    need(f("address"), "Enter the address", ADDRESS_MAX);
    need(f("state"), "Choose the state", 80);
    need(f("city"), "Enter the city", 80);
    if (!/^[1-9]\d{5}$/.test(v(f("pincode")))) errors[f("pincode")] = "A PIN code has 6 digits";
    return { name: v(f("name")) || null, ...splitAddress(v(f("address"))), city: v(f("city")), state: v(f("state")), pincode: v(f("pincode")), phone: null };
  };
  const billing = place("bill");
  const shipping = v("shipSame") === "no" ? place("ship") : null;

  if (Object.keys(errors).length) return { errors };
  return {
    data: {
      companyName: v("companyName"),
      businessType: v("businessType") as BusinessType,
      contactName: v("contactName"),
      phone: v("phone"),
      whatsappOptIn: v("whatsapp") === "yes",
      email: v("email").toLowerCase(),
      hasGstin,
      gstin: hasGstin ? gstin : null,
      pan,
      billing,
      shipping,
    },
  };
}

// ───────────────────────────── FSSAI ─────────────────────────────

export const FSSAI_LENGTH = 14;
export const cleanDigits = (value: string, length: number) => value.replace(/\D/g, "").slice(0, length);

/** FSSAI numbers starting with 1 are licences, with 2 registrations. */
export function fssaiKind(number: string): "Licence number" | "Registration number" | "FSSAI number" {
  return number[0] === "1" ? "Licence number" : number[0] === "2" ? "Registration number" : "FSSAI number";
}

/** `today` is yyyy-mm-dd in India time. */
export function checkFssai(
  input: Partial<FssaiValues>,
  today: string,
): { data: { hasFssai: boolean; fssaiNumber: string | null; validUntil: string | null } } | { errors: Errors<"number" | "validUntil"> } {
  if ((input.hasFssai ?? "yes") === "no") return { data: { hasFssai: false, fssaiNumber: null, validUntil: null } };
  const number = cleanDigits(input.number ?? "", 18);
  const validUntil = (input.validUntil ?? "").trim();
  const errors: Errors<"number" | "validUntil"> = {};
  if (number.length !== FSSAI_LENGTH) errors.number = `An FSSAI number has ${FSSAI_LENGTH} digits`;
  if (validUntil && !/^\d{4}-\d{2}-\d{2}$/.test(validUntil)) errors.validUntil = "Use dd/mm/yyyy, like 19/12/2027";
  else if (validUntil && validUntil < today) errors.validUntil = "That date has passed. Add your current certificate.";
  if (Object.keys(errors).length) return { errors };
  return { data: { hasFssai: true, fssaiNumber: number, validUntil: validUntil || null } };
}

/** True only for a partner who said "not yet". Customers who were never asked are left alone. */
export const lacksFssai = (c: { hasFssai: boolean | null; fssaiNumber: string | null }) => c.hasFssai === false && !c.fssaiNumber;

// ───────────────────────────── Partner setup settings ─────────────────────────────

export type Ask = "required" | "optional" | "off";
export type DocumentType = { key: string; name: string; help: string; ask: Ask };
export type PartnerSetup = {
  documents: DocumentType[];
  /** open = anyone can sign up; invite = only partners the team invites. */
  join: "open" | "invite";
  /** What happens to a partner with no FSSAI number: hold the packing, block ordering, or nothing. */
  noFssai: "hold" | "block" | "free";
  /** check = the team approves first; auto = ordering opens when they send their details. */
  opening: "check" | "auto";
};

/** Document types the rules below know about. They can be switched off but not deleted. */
export const BUILT_IN_DOCUMENTS = ["gst", "pan", "registration"] as const;
/** Kinds of file that aren't a document type of their own. */
export const FSSAI_FILE = "fssai";
export const EXTRA_FILE = "extra";
export const MAX_EXTRA_FILES = 10;

export const DEFAULT_PARTNER_SETUP: PartnerSetup = {
  documents: [
    { key: "gst", name: "GST certificate", help: "All pages, from the GST portal", ask: "required" },
    { key: "pan", name: "PAN card", help: "Of the business, or the owner for a proprietorship", ask: "optional" },
    { key: "registration", name: "Company registration", help: "Incorporation, partnership deed or Udyam certificate", ask: "optional" },
  ],
  join: "open",
  noFssai: "hold",
  opening: "check",
};

export type AskedDocument = Omit<DocumentType, "ask"> & { required: boolean; tag: string };

/** The documents a partner is asked for. No GSTIN: no GST certificate, and the PAN card is always required. */
export function documentsToAsk(types: DocumentType[], hasGstin: boolean): AskedDocument[] {
  return types.flatMap(({ key, name, help, ask }) => {
    if (!hasGstin && key === "gst") return [];
    if (!hasGstin && key === "pan") return [{ key, name, help, required: true, tag: "Required, as you have no GSTIN" }];
    if (ask === "off") return [];
    return [{ key, name, help, required: ask === "required", tag: ask === "required" ? "Required" : "Optional" }];
  });
}

export type SetupFacts = {
  companyName: string;
  businessType: string | null;
  contactName: string | null;
  phone: string | null;
  email: string | null;
  hasGstin: boolean | null;
  gstin: string | null;
  pan: string | null;
  hasAddress: boolean;
  hasFssai: boolean | null;
  fssaiNumber: string | null;
  /** Kinds of the files they have attached. */
  files: string[];
};

export type Missing = { step: SetupStep; item: string; text: string };

/** What still has to be filled in before the details can be sent. */
export function whatsMissing(f: SetupFacts, types: DocumentType[]): Missing[] {
  const out: Missing[] = [];
  const answered = f.companyName && f.businessType && f.contactName && f.phone && f.email && f.hasAddress && f.hasGstin !== null;
  if (!answered || (f.hasGstin ? !f.gstin : !f.pan)) out.push({ step: "company", item: "company", text: "Finish your company details" });
  for (const d of documentsToAsk(types, f.hasGstin !== false)) {
    if (d.required && !f.files.includes(d.key)) out.push({ step: "documents", item: d.key, text: `Add your ${lowerFirst(d.name)}` });
  }
  if (f.hasFssai === null) out.push({ step: "fssai", item: FSSAI_FILE, text: "Answer the FSSAI question" });
  else if (f.hasFssai && !f.fssaiNumber) out.push({ step: "fssai", item: FSSAI_FILE, text: "Add your FSSAI number" });
  else if (f.hasFssai && !f.files.includes(FSSAI_FILE)) out.push({ step: "fssai", item: FSSAI_FILE, text: "Attach your FSSAI certificate" });
  return out;
}

/** "Company registration" → "company registration", but "GST certificate" stays. */
export const lowerFirst = (s: string) => (/^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);

export function fileSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
