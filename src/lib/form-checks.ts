import {
  both,
  checkPhoto,
  city,
  companyName,
  day,
  decimal,
  either,
  email,
  form,
  fssai,
  gstin,
  hasText,
  hsn,
  lastDay,
  line,
  link,
  list,
  may,
  money,
  need,
  needList,
  no,
  ok,
  oneOf,
  pan,
  password,
  pastDay,
  personName,
  phone,
  picked,
  pin,
  rateDay,
  state,
  street,
  text,
  tick,
  typedIn,
  unused,
  whole,
  wrong,
  type Check,
  type FieldErrors,
  type FormCheck,
  type Source,
  type Values,
} from "@/lib/field-checks";
import { MAX_AMOUNT, MAX_BULK_KG, MAX_CREDIT_DAYS, MAX_FILL_GRAMS, MAX_GST_PCT, MAX_KG_RATE, MAX_PHOTO_BYTES, MAX_PIECE_RATE, MAX_QTY, MAX_TEXT } from "@/lib/limits";
import { TEMPLATE_VARIABLES, unknownVariable } from "@/lib/notify-events";
import { kgToGrams, rupeesToPaise } from "@/lib/pricing";
import { defaultSizeName, toInches, type SizeUnit } from "@/lib/sizes";
import { INDIAN_STATES } from "@/lib/states";
import { decimalNumber, gstState, kgError, panFromGstin, wholeError, wholeNumber, yearsOn } from "@/lib/validate";

/**
 * The checks of every form, one per form. The browser runs them as someone
 * types and before sending (see SaveForm); the server action runs the same one
 * again, because what arrives there may not have come from our page.
 *
 *   const res = FORMS.payment(fd);
 *   if ("errors" in res) return res; // shown under each field
 *   res.data.amount                  // paise, checked
 */
export type { FieldErrors, FormCheck };

// ───────────────────────────── Addresses ─────────────────────────────

/** An address on a bill or a parcel. `name` may be empty where the page says what is used then. */
const PLACE = {
  name: may(personName),
  line1: need("Enter the address", street(MAX_TEXT.line)),
  line2: may(line),
  city: need("Enter the city", city),
  state: need("Choose the state", state),
  pincode: need("Enter the PIN code", pin),
  phone: may(phone),
};
const billing = form(PLACE, undefined, "bill_");
const shipping = form(PLACE, undefined, "ship_");
export type Place = Values<typeof PLACE>;
/** `shipping` null = ship to the billing address. */
export type Parties = { billing: Place; shipping: Place | null };

const parties: FormCheck<Parties> = (from, today) => {
  const bill = billing(from, today);
  const ship = typedIn(from, "shipSame") === "on" ? { data: null } : shipping(from, today);
  if ("errors" in bill || "errors" in ship) return { errors: { ...wrong(bill), ...wrong(ship) } };
  return { data: { billing: bill.data, shipping: ship.data } };
};

/** Empty boxes of an order's addresses stay "", as they have always been saved. */
const orEmpty = <T>(check: Check<T | null>): Check<T | ""> => (typed, today) => {
  const res = check(typed, today);
  return "error" in res ? res : ok(res.value ?? "");
};
const ORDER_PLACE = {
  // A person or a company.
  name: need("Enter a name", text(MAX_TEXT.company, "Enter a name, not only numbers")),
  line1: PLACE.line1,
  line2: orEmpty(PLACE.line2),
  city: PLACE.city,
  state: PLACE.state,
  pincode: PLACE.pincode,
  phone: orEmpty(PLACE.phone),
};

// ───────────────────────────── Customers ─────────────────────────────

const CUSTOMER_TYPES = ["WHITE_LABEL", "BULK"] as const;
const customerType = oneOf(CUSTOMER_TYPES, "Choose the customer type");
const creditLimit = may(money(MAX_AMOUNT));

const customer = form(
  {
    companyName: need("Enter the company name", companyName),
    contactName: may(personName),
    gstin: may(gstin),
    pan: may(pan),
    fssaiNumber: may(fssai),
    email: may(email),
    phone: may(phone),
    whatsappOptIn: tick,
    type: customerType,
    paymentTermId: may(picked),
    creditLimit,
    notes: may(text(MAX_TEXT.long)),
  },
  (d, fail) => {
    if (d.gstin && d.pan && panFromGstin(d.gstin) !== d.pan) fail("pan", `This doesn't match the GSTIN, which has the PAN ${panFromGstin(d.gstin)}`);
    if (d.whatsappOptIn && d.phone === null) fail("phone", "Add the number the WhatsApp alerts go to");
  },
);

const login = {
  name: need("Enter their name", personName),
  email: need("Enter their email", email),
  password,
};

// ───────────────────────────── Masters ─────────────────────────────

const SIZE_UNITS = ["IN", "CM"] as const;
const sizeUnit = oneOf<SizeUnit>(SIZE_UNITS, "Choose inches or cm");
const MAX_INCHES = 60;

/** A side of a pouch or label, in the unit chosen next to it. How big it can be depends on that unit. */
const side = need("Enter a size above 0", (t) => {
  const n = decimalNumber(t);
  return n == null ? no("Enter a number, like 4 or 4.5") : n < 0.1 ? no("Enter a size above 0") : ok(n);
});

/** Where the label or the back details go, as a percentage of the pouch. */
const share = (from: Source, key: string): number | null => {
  const t = typedIn(from, key).trim();
  const n = Number(t);
  return t !== "" && Number.isFinite(n) && n >= 0 && n <= 100 ? n / 100 : null;
};
type Area = { x: number; y: number; w: number; h: number };
function area(from: Source, prefix: "zone" | "backZone"): Area | null {
  const [x, y, w, h] = ["X", "Y", "W", "H"].map((k) => share(from, prefix + k));
  if (x == null || y == null || !w || !h || x + w > 1.0001 || y + h > 1.0001) return null;
  return { x, y, w, h };
}

const pouchSizes = form(
  {
    width: side,
    height: side,
    unit: sizeUnit,
    code: may(text(40)),
    type: may(text(MAX_TEXT.short)),
    labelWidth: side,
    labelHeight: side,
    labelUnit: sizeUnit,
    labelCode: may(text(40)),
    qtyStep: need("Enter the steps. Use 1 for any number of pouches.", whole(1, 10_000)),
    active: tick,
  },
  (d, fail, from) => {
    const inches = (v: number | undefined, u: SizeUnit | undefined) => (v && u ? toInches(v, u) : null);
    const most = (u: SizeUnit | undefined) => (u === "CM" ? `${Math.floor(MAX_INCHES * 2.54)} cm` : `${MAX_INCHES} in`);
    const pouch = { width: inches(d.width, d.unit), height: inches(d.height, d.unit) };
    for (const k of ["width", "height"] as const) if ((pouch[k] ?? 0) > MAX_INCHES) fail(k, `That is too big. The most is ${most(d.unit)}.`);
    const label = { width: inches(d.labelWidth, d.labelUnit), height: inches(d.labelHeight, d.labelUnit) };
    // Sizes are kept in inches, so cm are rounded: allow a hair's breadth.
    if (label.width && pouch.width && label.width > pouch.width + 0.01) fail("labelWidth", "The label is wider than the pouch");
    if (label.height && pouch.height && label.height > pouch.height + 0.01) fail("labelHeight", "The label is taller than the pouch");
    const photos = checkPhoto(from, "photo", fail) + checkPhoto(from, "backPhoto", fail);
    if (photos > MAX_PHOTO_BYTES) fail("backPhoto", "The two photos are more than 4 MB together. Save one, then add the other.");
  },
);

const pouchRates = form({
  pouchRate: need("Enter the pouch rate", money(MAX_PIECE_RATE, 1)),
  labelRate: need("Enter the label rate", money(MAX_PIECE_RATE, 1)),
  shippingRate: need("Enter the shipping rate. Use 0 if shipping is free.", money(MAX_PIECE_RATE)),
  effectiveFrom: need("Enter the date the rates start", rateDay),
});
type PouchRates = { pouchRate: number; labelRate: number; shippingRate: number; effectiveFrom: Date };

/** A pouch with its label and areas; a new one also has its first rates. */
const pouch: FormCheck<{
  code: string;
  type: string | null;
  size: { widthIn: number; heightIn: number; unit: SizeUnit };
  label: { code: string; widthIn: number; heightIn: number; unit: SizeUnit };
  zone: Area;
  backZone: Area;
  qtyStep: number;
  active: boolean;
  rates: PouchRates | null;
}> = (from, today) => {
  const sizes = pouchSizes(from, today);
  const rates = typedIn(from, "id") ? { data: null } : pouchRates(from, today);
  const zone = area(from, "zone");
  const backZone = area(from, "backZone");
  const errors: FieldErrors = { ...wrong(sizes), ...wrong(rates) };
  if (!zone) errors.zone = "The label area must fit inside the pouch";
  if (!backZone) errors.backZone = "The details and MRP area must fit inside the back of the pouch";
  if ("errors" in sizes || "errors" in rates || !zone || !backZone) return { errors };
  const d = sizes.data;
  const name = (given: string | null, w: number, h: number, u: SizeUnit) => given ?? defaultSizeName(w, h, u);
  return {
    data: {
      code: name(d.code, d.width, d.height, d.unit),
      type: d.type,
      size: { widthIn: toInches(d.width, d.unit), heightIn: toInches(d.height, d.unit), unit: d.unit },
      label: { code: name(d.labelCode, d.labelWidth, d.labelHeight, d.labelUnit), widthIn: toInches(d.labelWidth, d.labelUnit), heightIn: toInches(d.labelHeight, d.labelUnit), unit: d.labelUnit },
      zone,
      backZone,
      qtyStep: d.qtyStep,
      active: d.active,
      rates: rates.data,
    },
  };
};

const productDetails = form(
  {
    name: need("Enter the product name", text(MAX_TEXT.name, "Enter a name, not only numbers")),
    description: may(text(MAX_TEXT.blurb)),
    hsnCode: may(hsn),
    gstPct: need("Enter the GST %. Use 0 if there is none.", (t) => {
      const res = decimal(0, MAX_GST_PCT)(t, "");
      if ("error" in res) return no(`Enter the GST % as a number from 0 to ${MAX_GST_PCT}, like 5`);
      return ok(Math.round(res.value * 100));
    }),
    active: tick,
  },
  (_d, fail, from) => void checkPhoto(from, "image", fail, typedIn(from, "id") ? undefined : "Add a photo of the product"),
);
const productRate = form({
  ratePerKg: need("Enter the rate per kg", money(MAX_KG_RATE, 1)),
  effectiveFrom: need("Enter the date the rate starts", rateDay),
});

/** A product's details; a new one also has its first rate. */
const product: FormCheck<{ name: string; description: string | null; hsnCode: string | null; gstPct: number; active: boolean; rate: { ratePerKg: number; effectiveFrom: Date } | null }> = (from, today) => {
  const details = productDetails(from, today);
  const rate = typedIn(from, "id") ? { data: null } : productRate(from, today);
  if ("errors" in details || "errors" in rate) return { errors: { ...wrong(details), ...wrong(rate) } };
  return { data: { ...details.data, rate: rate.data } };
};

const RATE_KINDS = ["product", "bulk", "pouch", "label", "shipping"] as const;
/** A new dated rate. Only shipping can be free. */
const rate: FormCheck<{ kind: (typeof RATE_KINDS)[number]; amount: number; effectiveFrom: Date }> = (from, today) => {
  const kind = typedIn(from, "kind");
  const perKg = kind === "product" || kind === "bulk";
  return form({
    kind: oneOf(RATE_KINDS, "Reload the page and try again"),
    amount: need("Enter the new rate", money(perKg ? MAX_KG_RATE : MAX_PIECE_RATE, kind === "shipping" ? 0 : 1)),
    effectiveFrom: need("Enter the date the rate starts", rateDay),
  })(from, today);
};

const VOLUME_KINDS = ["RATE", "AMOUNT_OFF", "PERCENT_OFF"] as const;
/** Rupees become paise and percentages basis points: both are the typed number × 100. */
const volumeRate: FormCheck<{ kg: number; kind: (typeof VOLUME_KINDS)[number]; value: number }> = (from, today) => {
  const percent = typedIn(from, "kind") === "PERCENT_OFF";
  return form({
    kg: need("Enter the kilograms it starts from", (t) => either(kgError(t, { max: MAX_BULK_KG }), () => kgToGrams(t)!)),
    kind: oneOf(VOLUME_KINDS, "Choose what it changes"),
    value: percent
      ? need("Enter the % off", (t) => {
          const bps = rupeesToPaise(t);
          return bps == null || bps <= 0 || bps >= 10_000 ? no("Enter a % above 0 and below 100, like 5 or 7.5") : ok(bps);
        })
      : need("Enter an amount in rupees", money(MAX_KG_RATE, 1)),
  })(from, today);
};

const TERM_TYPES = ["ADVANCE", "SPLIT", "CREDIT"] as const;
const term: FormCheck<{ name: string; type: (typeof TERM_TYPES)[number]; advancePct: number; creditDays: number | null; isDefault: boolean; active: boolean }> = (from, today) => {
  const type = typedIn(from, "type");
  const res = form({
    name: need("Enter a name for the term", text(MAX_TEXT.short)),
    type: oneOf(TERM_TYPES, "Choose the type"),
    advancePct: type === "SPLIT" ? need("Enter the advance %", whole(1, 99)) : unused,
    creditDays: type === "CREDIT" ? need("Enter the number of days", whole(1, MAX_CREDIT_DAYS)) : unused,
    isDefault: tick,
    active: tick,
  })(from, today);
  if ("errors" in res) return res;
  // All of it before production, or none.
  return { data: { ...res.data, advancePct: res.data.advancePct ?? (res.data.type === "ADVANCE" ? 100 : 0) } };
};

const zone: FormCheck<{ name: string; states: string[] }> = (from, today) => {
  const res = form({ name: need("Give the group a name, like North East", text(MAX_TEXT.short, "Enter a name, not only numbers")) })(from, today);
  const known: readonly string[] = INDIAN_STATES;
  const states = from instanceof FormData ? from.getAll("states").filter((s): s is string => typeof s === "string" && known.includes(s)) : [];
  if ("errors" in res || !states.length) return { errors: { ...wrong(res), ...(states.length ? {} : { states: "Tick at least one state" }) } };
  return { data: { ...res.data, states } };
};

/** The grid of fill weights: one box for each fruit and pouch, empty = not sold. */
const fills: FormCheck<Map<string, number | null>> = (from) => {
  const check = may(whole(1, MAX_FILL_GRAMS));
  const errors: FieldErrors = {};
  const data = new Map<string, number | null>();
  for (const key of from instanceof FormData ? from.keys() : Object.keys(from)) {
    if (!key.startsWith("fill:")) continue;
    const res = check(typedIn(from, key), "");
    if ("error" in res) errors[key] = res.error;
    else data.set(key, res.value);
  }
  return Object.keys(errors).length ? { errors } : { data };
};

// ───────────────────────────── Integrations ─────────────────────────────

/** Fields a channel can't work without are only needed while it is switched on. */
const isOn = (from: Source) => typedIn(from, "enabled") === "on";
const setting = may(text(MAX_TEXT.line));

const HOST = /^(?=.{3,200}$)[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/i;
const host: Check<string> = (t) => (HOST.test(t) || t === "localhost" ? ok(t.toLowerCase()) : no("Enter only the server name, like smtp.gmail.com"));
const port: Check<string> = (t) => either(wholeError(t, { min: 1, max: 65_535 }), () => String(wholeNumber(t)));
const templateName: Check<string> = (t) => (/^[a-z0-9_]{1,200}$/.test(t) ? ok(t) : no("Meta's template names have only small letters, numbers and _"));

const emailChannel: FormCheck<Record<string, string | null>> = (from, today) => {
  const on = isOn(from);
  const smtp = typedIn(from, "provider") !== "resend";
  return form({
    provider: oneOf(["smtp", "resend"] as const, "Choose the provider"),
    fromName: may(text(MAX_TEXT.medium)),
    fromEmail: on ? need("Enter the address emails come from", email) : may(email),
    replyTo: may(email),
    host: on && smtp ? need("Enter the SMTP host", host) : may(host),
    port: on && smtp ? need("Enter the port, usually 587", port) : may(port),
    user: setting,
  })(from, today);
};
/** What fills the gaps of a WhatsApp template, in order. */
const variables: Check<string> = (t) => {
  const names = t.split(",").map((s) => s.trim()).filter(Boolean);
  const unknown = names.find((n) => !TEMPLATE_VARIABLES.includes(n));
  if (unknown) return no(`There is no “${unknown.slice(0, 40)}”. You can use ${TEMPLATE_VARIABLES.join(", ")}.`);
  return names.length ? ok(names.join(",")) : no("Enter at least one variable, like order_number");
};
/** A message can only use what its event has. The form carries the event along; the server puts in the saved one. */
const knownVariables = (d: { subject?: string; body?: string }, fail: (field: string, message: string) => void, from: Source) => {
  for (const k of ["subject", "body"] as const) {
    const unknown = d[k] ? unknownVariable(d[k], typedIn(from, "event")) : null;
    if (unknown) fail(k, `There is no ${unknown.slice(0, 40)} for this message. Pick one from the list below.`);
  }
};

const whatsappChannel: FormCheck<Record<string, string | null>> = (from, today) => {
  const on = isOn(from);
  const numberId: Check<string> = (t) => (/^\d{6,20}$/.test(t) ? ok(t) : no("This is the long number Meta shows as Phone number ID, not the phone number"));
  return form({
    phoneNumberId: on ? need("Enter the phone number ID from Meta", numberId) : may(numberId),
    businessNumber: may(phone),
    language: need("Enter the template language, like en", (t) => (/^[a-z]{2,3}(_[A-Z]{2})?$/.test(t) ? ok(t) : no("Use Meta's code, like en, en_US or hi"))),
    paramOrder: need("Enter at least one variable, like order_number", variables),
  })(from, today);
};

const ledger = need("Enter the name exactly as in Tally", text(MAX_TEXT.medium));

// ───────────────────────────── Every form ─────────────────────────────

const PREFIX: Check<string> = (t) => (/^[A-Z0-9-]{1,12}$/i.test(t) ? ok(t) : no("Use letters, numbers and dashes, up to 12"));
const maxKg = whole(1, MAX_BULK_KG);

export const FORMS = {
  // Sign-up and logins
  login: form({
    // Not as strict as the others: a login made before these rules must keep working.
    email: need("Enter your email", (t) => (/^[^\s@]+@[^\s@]+$/.test(t) ? ok(t.toLowerCase()) : no("Enter your full email, like name@company.com"))),
    password: (typed) => (typed ? ok(typed) : no("Enter your password")),
  }),
  signUp: form({ name: need("Enter your name", personName), phone: need("Enter your mobile number", phone), email: need("Enter your email", email), password }),
  choosePassword: form({ password, again: (typed) => ok(typed) }, (d, fail) => {
    if (d.password !== undefined && d.password !== d.again) fail("again", d.again ? "This isn't the same as the password above" : "Type the password once more");
  }),
  partnerLogin: form(login),
  teamLogin: form({ ...login, role: oneOf(["STAFF", "ADMIN"] as const, "Choose what they can do") }),
  newPassword: form({ password }),

  // Customers
  customer,
  newCustomer: both(customer, parties),
  parties,
  address: form({ label: may(text(MAX_TEXT.short)), line1: need("Enter the street and number", street(MAX_TEXT.line)), line2: PLACE.line2, city: PLACE.city, state: PLACE.state, pincode: PLACE.pincode, phone: PLACE.phone }),
  invite: form({
    companyName: need("Enter the company name", companyName),
    contactName: need("Enter the contact person's name", personName),
    email: need("Enter the email they will log in with", email),
    phone: may(phone),
    type: customerType,
    paymentTermId: may(picked),
  }),
  approve: form({ type: customerType, paymentTermId: may(picked), creditLimit }),
  specialRate: form(
    {
      productId: need("Choose the product", picked),
      ratePerKg: need("Enter the rate per kg", money(MAX_KG_RATE, 1)),
      effectiveFrom: need("Enter the date it starts", rateDay),
      /** The last day it counts, to its end. */
      effectiveTo: may(lastDay({ from: (today) => today, early: "That date has passed", to: (today) => yearsOn(today, 10), late: "That is more than 10 years away. Check the year." })),
    },
    (d, fail) => {
      if (d.effectiveTo && d.effectiveFrom && d.effectiveTo < d.effectiveFrom) fail("effectiveTo", "This can't be before the start date");
    },
  ),

  // Orders
  billTo: form({ ...ORDER_PLACE, gstin: orEmpty(may(gstin)), email: orEmpty(may(email)) }),
  shipTo: form(ORDER_PLACE),
  orderNotes: form({ notes: may(text(MAX_TEXT.note)) }),
  review: form({ decision: oneOf(["APPROVED", "CHANGES_REQUESTED"] as const, "Press Approve or Request changes"), comment: may(text(MAX_TEXT.comment)) }, (d, fail) => {
    if (d.decision === "CHANGES_REQUESTED" && !hasText(d.comment ?? "")) fail("comment", "Tell the partner what to change");
  }),
  statusNote: form({ note: may(text(MAX_TEXT.comment)) }),
  cancelOrder: form({ reason: need("Give a reason for cancelling", text(MAX_TEXT.comment)) }),
  payment: form(
    {
      amount: need("Enter the amount received", money(MAX_AMOUNT, 1)),
      receivedAt: need("Enter the date it was received", pastDay),
      method: need("Choose how it was paid", text(MAX_TEXT.short)),
      reference: may(text(MAX_TEXT.medium)),
      /** More than what is due, and that is right. */
      over: tick,
    },
    (d, fail, from) => {
      if (typedIn(from, "askOver") && !d.over) fail("over", "Check the amount. If it is right, tick this box.");
    },
  ),
  dispatch: form({
    courier: need("Enter the courier", text(MAX_TEXT.medium)),
    awb: may(text(MAX_TEXT.short)),
    trackingUrl: may(link),
    dispatchedAt: need("Enter the date it was sent", pastDay),
  }),

  reportRange: form(
    {
      from: need("Enter the first day", pastDay),
      to: need("Enter the last day", day({ to: (today) => yearsOn(today, 1), late: "That is more than a year away. Check the year." })),
    },
    (d, fail) => {
      if (d.from && d.to && d.to < d.from) fail("to", "This can't be before the first day");
    },
  ),

  // Masters
  product,
  pouch,
  rate,
  volumeRate,
  fills,
  term,
  zone,
  shippingRule: form({
    rate: need("Enter the shipping rate. Use 0 for free shipping.", money(MAX_PIECE_RATE)),
    minQty: may(whole(1, MAX_QTY)),
    pouchId: may(picked),
    zoneId: may(picked),
    active: tick,
  }),

  // Settings
  company: form(
    {
      companyName: need("Enter the company name", companyName),
      gstin: may(gstin),
      state: need("Choose the state", state),
      address: may(text(380)),
      phone: may(phone),
      email: may(email),
      orderPrefix: need("Enter the order prefix", PREFIX),
      bulkPrefix: need("Enter the bulk order prefix", PREFIX),
      bulkMinKg: need("Enter the smallest bulk order", maxKg),
      bulkStepKg: need("Enter the steps. Use 1 for any whole kilogram.", maxKg),
      teamAlertEmails: list(email, 20),
      teamAlertWhatsapp: list(phone, 20),
      orderTerms: need("Enter the order terms partners accept", text(MAX_TEXT.long)),
      paymentMethods: needList("Add at least one payment method", text(40), 20),
    },
    (d, fail) => {
      const from = d.gstin ? gstState(d.gstin) : null;
      if (from && d.state && from !== d.state) fail("gstin", `This GSTIN is from ${from}, but the state says ${d.state}`);
      // Order numbers are unique, so two kinds of order can't share a prefix.
      for (const k of ["orderPrefix", "bulkPrefix"] as const) if (d[k]?.toUpperCase() === "TEST-") fail(k, "TEST- is used for test orders");
      if (d.orderPrefix && d.orderPrefix.toUpperCase() === d.bulkPrefix?.toUpperCase()) fail("bulkPrefix", "Use a different prefix for bulk orders");
    },
  ),

  // Integrations
  emailChannel,
  whatsappChannel,
  tallyChannel: form({ company: may(text(MAX_TEXT.medium)), salesLedger: ledger, bankLedger: ledger, cgstLedger: ledger, sgstLedger: ledger, igstLedger: ledger }),
  testEmail: form({ to: need("Enter where to send the test", email) }),
  testWhatsapp: form({ to: need("Enter the number to send the test to", phone), templateName: need("Enter the name of an approved template", templateName) }),
  emailTemplate: form({ subject: need("Enter the subject", text(MAX_TEXT.line)), body: need("Write the message", text(5000)), enabled: tick }, knownVariables),
  whatsappTemplate: form({ providerName: may(templateName), body: need("Write the message", text(1024)), enabled: tick }, knownVariables),
} satisfies Record<string, FormCheck<unknown>>;

export type FormName = keyof typeof FORMS;
/** What a form gives once every field is fine. */
export type FormValues<K extends FormName> = (typeof FORMS)[K] extends FormCheck<infer T> ? T : never;
