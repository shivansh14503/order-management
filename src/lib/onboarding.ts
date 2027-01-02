import { city, companyName, day, email, form, fssai, gstin, may, need, no, ok, oneOf, pan, personName, phone, pin, state, unused, type Check, type Checked, type FieldErrors } from "@/lib/field-checks";
import { dropUnseen, FSSAI_LENGTH, panFromGstin, tooLong, yearsOn } from "@/lib/validate";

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

// ───────────────────────────── Address box ─────────────────────────────

const LINE_MAX = 200;
export const ADDRESS_MAX = 380;

const oneLine = (text: string) =>
  text
    .split(/\r?\n/)
    .map((l) => l.trim().replace(/[\s,]+$/, ""))
    .filter(Boolean)
    .join(", ");

/**
 * One big address box in, line 1 and line 2 out, because orders, invoices and
 * the checkout keep an address as two short lines.
 */
export function splitAddress(text: string): { line1: string; line2: string | null } {
  const all = oneLine(text);
  if (all.length <= LINE_MAX) return { line1: all, line2: null };
  // Break after the last comma, else the last space, that leaves room for the rest; else mid-word.
  const head = all.slice(0, LINE_MAX);
  const cut = [head.lastIndexOf(", "), head.lastIndexOf(" ")].find((at) => at > 0 && all.length - at - 1 <= LINE_MAX) ?? LINE_MAX;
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
    if (typeof v === "string") out[k] = dropUnseen(v).slice(0, 500);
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

const address: Check<string> = (t) => {
  const length = oneLine(t).length;
  return length > ADDRESS_MAX ? no(tooLong(length, ADDRESS_MAX)) : ok(t);
};
const PLACE = { name: may(personName), address: need("Enter the address", address), state: need("Choose the state", state), city: need("Enter the city", city), pincode: need("Enter the PIN code", pin) };

function checkPlace(prefix: "bill_" | "ship_", input: Partial<CompanyValues>): Checked<PlaceData> {
  const res = form(PLACE, undefined, prefix)(input);
  if ("errors" in res) return res;
  const { address, ...place } = res.data;
  return { data: { ...place, ...splitAddress(address), phone: null } };
}

/** The company step. The page runs it while it is filled in, and the server before it is saved. */
export function checkCompany(input: Partial<CompanyValues>): Checked<CompanyData> {
  const hasGstin = input.hasGstin !== "no";
  const company = form({
    companyName: need("Enter your company name", companyName),
    businessType: need("Choose the type of business", oneOf(Object.keys(BUSINESS_TYPES) as BusinessType[], "Choose the type of business")),
    contactName: need("Enter the contact person's name", personName),
    phone: need("Enter the mobile number", phone),
    email: need("Enter the email", email),
    gstin: hasGstin ? need("Enter your GSTIN", gstin) : unused,
    pan: hasGstin ? unused : need("Enter your PAN", pan),
  })(input);
  const billing = checkPlace("bill_", input);
  const shipping = input.shipSame === "no" ? checkPlace("ship_", input) : { data: null };
  if ("errors" in company || "errors" in billing || "errors" in shipping) {
    return { errors: { ...("errors" in company ? company.errors : {}), ...("errors" in billing ? billing.errors : {}), ...("errors" in shipping ? shipping.errors : {}) } };
  }
  const c = company.data;
  return {
    data: { ...c, whatsappOptIn: input.whatsapp === "yes", hasGstin, pan: c.gstin ? panFromGstin(c.gstin) : c.pan!, billing: billing.data, shipping: shipping.data },
  };
}

// ───────────────────────────── FSSAI ─────────────────────────────

/** FSSAI numbers starting with 1 are licences, with 2 registrations. */
export function fssaiKind(number: string): "Licence number" | "Registration number" | "FSSAI number" {
  return number[0] === "1" ? "Licence number" : number[0] === "2" ? "Registration number" : "FSSAI number";
}

const fssaiStep = form({
  number: need(`Enter the ${FSSAI_LENGTH} digits on the certificate`, fssai),
  validUntil: may(
    day({
      from: (today) => today,
      early: "That date has passed. Add your current certificate.",
      to: (today) => yearsOn(today, 10),
      late: "That is more than 10 years away. Check the year.",
    }),
  ),
});

/** `today` is yyyy-mm-dd in India time. */
export function checkFssai(input: Partial<FssaiValues>, today?: string): Checked<{ hasFssai: boolean; fssaiNumber: string | null; validUntil: Date | null }> {
  if (input.hasFssai === "no") return { data: { hasFssai: false, fssaiNumber: null, validUntil: null } };
  const res = fssaiStep(input, today);
  return "errors" in res ? res : { data: { hasFssai: true, fssaiNumber: res.data.number, validUntil: res.data.validUntil } };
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

export const DOCUMENT_NAME_MAX = 80;
export const DOCUMENT_HELP_MAX = 160;
export const MAX_DOCUMENTS = 20;

/** The team's own documents need a name of their own. Mistakes go under `name:` and `help:` with the document's key. */
export function checkDocuments(types: DocumentType[]): FieldErrors {
  const errors: FieldErrors = {};
  const names = new Set<string>();
  for (const d of types) {
    const name = d.name.trim();
    if (!(BUILT_IN_DOCUMENTS as readonly string[]).includes(d.key)) {
      if (!name) errors[`name:${d.key}`] = "Enter the name of the document";
      else if (name.length > DOCUMENT_NAME_MAX) errors[`name:${d.key}`] = tooLong(name.length, DOCUMENT_NAME_MAX);
      else if (names.has(name.toLowerCase())) errors[`name:${d.key}`] = "You already ask for this document";
      if (d.help.length > DOCUMENT_HELP_MAX) errors[`help:${d.key}`] = tooLong(d.help.length, DOCUMENT_HELP_MAX);
    }
    names.add(name.toLowerCase());
  }
  return errors;
}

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
