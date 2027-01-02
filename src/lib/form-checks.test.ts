import { describe, expect, it } from "vitest";
import { wrong, type FieldErrors, type FormCheck } from "./field-checks";
import { FORMS } from "./form-checks";
import { checkDelivery } from "./party";
import { GSTIN_EXAMPLE } from "./validate";

const TODAY = "2027-01-02";

/** The same fields as the browser posts them. */
function posted(fields: Record<string, string | File>): FormData {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  return fd;
}
const errorsOf = (check: FormCheck<unknown>, fields: Record<string, string | File>): FieldErrors => wrong(check(posted(fields), TODAY));
/** What one field says when the others are fine. */
const says = (check: FormCheck<unknown>, good: Record<string, string>, field: string, value: string) => errorsOf(check, { ...good, [field]: value })[field] ?? null;
const data = <T,>(check: FormCheck<T>, fields: Record<string, string>): T => {
  const res = check(posted(fields), TODAY);
  if ("errors" in res) throw new Error(JSON.stringify(res.errors));
  return res.data;
};

describe("sign-up", () => {
  const good = { name: "Riya Sharma", phone: "9876543210", email: "Riya@Example.com", password: "ten letters" };

  it("takes a good one and tidies it up", () => {
    expect(data(FORMS.signUp, { ...good, phone: " +91 98765 43210 " })).toEqual({ name: "Riya Sharma", phone: "9876543210", email: "riya@example.com", password: "ten letters" });
  });
  it("refuses a phone number with more than 10 digits", () => {
    expect(says(FORMS.signUp, good, "phone", "98765432101234")).toBe("A mobile number has 10 digits. This one has 14.");
  });
  it("says what is missing under each field", () => {
    expect(errorsOf(FORMS.signUp, {})).toEqual({ name: "Enter your name", phone: "Enter your mobile number", email: "Enter your email", password: "Enter a password" });
    expect(Object.keys(errorsOf(FORMS.signUp, { name: "  ", phone: "abc", email: "riya@", password: "short" }))).toEqual(["name", "phone", "email", "password"]);
  });
  it("lets an older login in, whatever its email looks like", () => {
    expect(data(FORMS.login, { email: "admin@localhost", password: "x" })).toEqual({ email: "admin@localhost", password: "x" });
    expect(errorsOf(FORMS.login, { email: "admin", password: "" })).toEqual({ email: "Enter your full email, like name@company.com", password: "Enter your password" });
  });
});

describe("customers", () => {
  const good = { companyName: "Green Basket Foods", type: "WHITE_LABEL" };
  const bill = { bill_line1: "12 MG Road", bill_city: "Gurugram", bill_state: "haryana", bill_pincode: "122 001", shipSame: "on" };

  it("needs only the company and its type", () => {
    expect(data(FORMS.customer, good)).toMatchObject({ companyName: "Green Basket Foods", gstin: null, pan: null, phone: null, creditLimit: null, whatsappOptIn: false });
  });
  it("checks every number that can be given", () => {
    expect(errorsOf(FORMS.customer, { ...good, gstin: "06ABCDE1234F1Z5", pan: "ABC", fssaiNumber: "123", phone: "12345", email: "x@y", creditLimit: "-5", type: "OTHER" })).toMatchObject({
      gstin: expect.stringMatching(/typing mistake/),
      pan: expect.stringMatching(/10 characters/),
      fssaiNumber: expect.stringMatching(/14 digits/),
      phone: expect.stringMatching(/10 digits/),
      email: expect.any(String),
      creditLimit: "This can't be below zero",
      type: "Choose the customer type",
    });
  });
  it("compares the PAN with the GSTIN, and wants a phone for WhatsApp", () => {
    expect(says(FORMS.customer, { ...good, gstin: GSTIN_EXAMPLE }, "pan", "ABCDE1234F")).toBeNull();
    expect(says(FORMS.customer, { ...good, gstin: GSTIN_EXAMPLE }, "pan", "ZZZZZ1234Z")).toMatch(/ABCDE1234F/);
    expect(errorsOf(FORMS.customer, { ...good, whatsappOptIn: "on" })).toEqual({ phone: "Add the number the WhatsApp alerts go to" });
  });
  it("keeps a credit limit inside what the database holds", () => {
    expect(data(FORMS.customer, { ...good, creditLimit: "2,00,00,000" }).creditLimit).toBe(2_000_000_000);
    expect(says(FORMS.customer, good, "creditLimit", "20000001")).toBe("That is too high. The most is ₹2,00,00,000.");
  });
  it("refuses what is too short to be a name or an address", () => {
    expect(says(FORMS.customer, good, "companyName", "x")).toBe("That is too short");
    expect(says(FORMS.parties, bill, "bill_line1", "12")).toMatch(/too short/);
    expect(says(FORMS.parties, bill, "bill_line1", "A-4")).toBeNull();
  });
  it("checks both addresses, or only one when they are the same", () => {
    expect(data(FORMS.parties, bill)).toMatchObject({ billing: { city: "Gurugram", state: "Haryana", pincode: "122001" }, shipping: null });
    expect(Object.keys(errorsOf(FORMS.parties, { ...bill, shipSame: "", bill_pincode: "012345" }))).toEqual(["bill_pincode", "ship_line1", "ship_city", "ship_state", "ship_pincode"]);
  });
  it("counts a special rate to the end of its last day", () => {
    const rate = { productId: "p1", ratePerKg: "1150", effectiveFrom: TODAY };
    expect(data(FORMS.specialRate, { ...rate, effectiveTo: TODAY }).effectiveTo).toEqual(new Date("2027-01-02T18:29:59.999Z"));
    expect(says(FORMS.specialRate, rate, "effectiveTo", "2027-01-01")).toBe("That date has passed");
    expect(says(FORMS.specialRate, { ...rate, effectiveFrom: "2027-02-01" }, "effectiveTo", "2027-01-31")).toBe("This can't be before the start date");
    expect(says(FORMS.specialRate, rate, "ratePerKg", "0")).toBe("Enter an amount above zero");
  });
});

describe("masters", () => {
  const pouch = {
    width: "4",
    height: "6",
    unit: "IN",
    labelWidth: "2",
    labelHeight: "4",
    labelUnit: "IN",
    qtyStep: "1",
    ...Object.fromEntries(["zone", "backZone"].flatMap((z) => [[`${z}X`, "10"], [`${z}Y`, "10"], [`${z}W`, "50"], [`${z}H`, "50"]])),
    pouchRate: "5",
    labelRate: "3.5",
    shippingRate: "0",
    effectiveFrom: TODAY,
  };

  it("names a pouch after its size", () => {
    expect(data(FORMS.pouch, pouch)).toMatchObject({ code: "4x6", size: { widthIn: 4, heightIn: 6 }, rates: { pouchRate: 500, labelRate: 350, shippingRate: 0 } });
  });
  it("refuses sizes and rates that can't be right", () => {
    expect(says(FORMS.pouch, pouch, "labelWidth", "5")).toBe("The label is wider than the pouch");
    expect(says(FORMS.pouch, pouch, "labelHeight", "15.3")).toBe("The label is taller than the pouch");
    expect(says(FORMS.pouch, { ...pouch, labelUnit: "CM" }, "labelHeight", "15.2")).toBeNull();
    expect(says(FORMS.pouch, pouch, "width", "-4")).toBe("Enter a number, like 4 or 4.5");
    expect(says(FORMS.pouch, pouch, "height", "61")).toBe("That is too big. The most is 60 in.");
    expect(says(FORMS.pouch, pouch, "qtyStep", "0")).toBe("Enter a number from 1 to 10,000");
    expect(says(FORMS.pouch, pouch, "pouchRate", "0")).toBe("Enter an amount above zero");
    expect(errorsOf(FORMS.pouch, { ...pouch, zoneX: "70" })).toEqual({ zone: "The label area must fit inside the pouch" });
  });
  it("asks for a photo and a rate only of a new product", () => {
    expect(Object.keys(errorsOf(FORMS.product, { name: "Banana", gstPct: "5" }))).toEqual(["image", "ratePerKg", "effectiveFrom"]);
    expect(data(FORMS.product, { id: "p1", name: "Banana", gstPct: "5", hsnCode: "0804 50" })).toMatchObject({ gstPct: 500, hsnCode: "080450", rate: null });
    expect(says(FORMS.product, { id: "p1", name: "Banana", gstPct: "5" }, "gstPct", "50")).toMatch(/0 to 40/);
  });
  it("takes a photo box that was left empty for no photo, in the browser and as the server gets it", () => {
    const saved = { id: "p1", name: "Kiwi", gstPct: "5" };
    const left = (name: string) => ({ ...saved, image: new File([], name, { type: "application/octet-stream" }) });
    expect(errorsOf(FORMS.product, left(""))).toEqual({});
    expect(errorsOf(FORMS.product, left("undefined"))).toEqual({});
    expect(errorsOf(FORMS.product, { ...saved, image: new File([], "kiwi.jpg", { type: "image/jpeg" }) })).toEqual({ image: "That file is empty. Choose another photo." });
  });
  it("refuses a photo of the wrong type", () => {
    const fields = { id: "p1", name: "Banana", gstPct: "5" };
    expect(errorsOf(FORMS.product, { ...fields, image: new File(["%PDF-"], "label.pdf", { type: "application/pdf" }) })).toEqual({ image: "Use a JPG, PNG or WebP photo" });
    expect(errorsOf(FORMS.product, { ...fields, image: new File([], "") })).toEqual({});
  });
  it("needs the boxes that go with the kind of payment term", () => {
    expect(errorsOf(FORMS.term, { name: "Half now", type: "SPLIT" })).toEqual({ advancePct: "Enter the advance %" });
    expect(data(FORMS.term, { name: "30 days", type: "CREDIT", creditDays: "30" })).toMatchObject({ advancePct: 0, creditDays: 30 });
    expect(data(FORMS.term, { name: "Before", type: "ADVANCE", creditDays: "junk" })).toMatchObject({ advancePct: 100, creditDays: null });
  });
  it("doesn't take a shipping quantity that isn't a number", () => {
    expect(says(FORMS.shippingRule, { rate: "2" }, "minQty", "many")).toBe("Enter a whole number, without letters or decimals");
    expect(data(FORMS.shippingRule, { rate: "0" })).toMatchObject({ rate: 0, minQty: null, pouchId: null });
  });
  it("checks each box of the fill weights", () => {
    expect(errorsOf(FORMS.fills, { "fill:a:b": "15", "fill:a:c": "x", "fill:b:c": "", other: "x" })).toEqual({ "fill:a:c": "Enter a whole number, without letters or decimals" });
    expect([...data(FORMS.fills, { "fill:a:b": "15", "fill:b:c": "" })]).toEqual([["fill:a:b", 15], ["fill:b:c", null]]);
  });
});

describe("the billing and shipping step of an order", () => {
  const billTo = { name: "Green Basket Foods", gstin: "", email: "", line1: "12 MG Road", line2: "", city: "Gurugram", state: "Haryana", pincode: "122001", phone: "" };
  const shipTo = { name: "Warehouse", line1: "Plot 4", line2: "", city: "Guwahati", state: "assam", pincode: "781001", phone: "98765 43210" };

  it("keeps empty boxes empty and tidies the rest up", () => {
    expect(checkDelivery({ billTo, shipTo, notes: " " })).toEqual({ data: { billTo, shipTo: { ...shipTo, state: "Assam", phone: "9876543210" }, notes: "" } });
  });
  it("names the box of every mistake", () => {
    const res = checkDelivery({ billTo: { ...billTo, name: "", phone: "98765432101" }, shipTo: { ...shipTo, state: "Asam", pincode: "78100" }, notes: "x".repeat(1001) });
    expect(wrong(res)).toEqual({
      bill_name: "Enter a name",
      bill_phone: "A mobile number has 10 digits. This one has 11.",
      ship_state: "Choose the state from the list",
      ship_pincode: "A PIN code has 6 digits, like 122001",
      notes: "Use at most 1,000 characters. This has 1,001.",
    });
  });
  it("only checks the billing address when goods go there", () => {
    expect(checkDelivery({ billTo, shipTo: {}, same: true, notes: "" })).toMatchObject({ data: { shipTo: { name: "Green Basket Foods", city: "Gurugram" } } });
  });
  it("doesn't trust what isn't text", () => {
    expect(Object.keys(wrong(checkDelivery({ billTo: { ...billTo, city: { toString: () => "x" } }, shipTo: { ...shipTo, line1: 5 }, notes: [] })))).toEqual(["bill_city", "ship_line1"]);
  });
});

describe("the team's order page", () => {
  const payment = { amount: "60,638.50", receivedAt: TODAY, method: "UPI" };

  it("checks a payment", () => {
    expect(data(FORMS.payment, payment)).toMatchObject({ amount: 6_063_850, receivedAt: new Date("2027-01-01T18:30:00Z"), reference: null, over: false });
    expect(says(FORMS.payment, payment, "amount", "-100")).toBe("This can't be below zero");
    expect(says(FORMS.payment, payment, "amount", "1e9")).toMatch(/in rupees/);
    expect(says(FORMS.payment, payment, "amount", "30000000")).toMatch(/too high/);
    expect(says(FORMS.payment, payment, "receivedAt", "2030-01-01")).toBe("That date hasn't come yet");
    expect(says(FORMS.payment, payment, "receivedAt", "31/02/2027")).toBe("Use dd/mm/yyyy, like 19/12/2027");
  });
  it("wants a tick for a payment above what is due", () => {
    expect(errorsOf(FORMS.payment, { ...payment, askOver: "yes" })).toEqual({ over: "Check the amount. If it is right, tick this box." });
    expect(data(FORMS.payment, { ...payment, askOver: "yes", over: "on" }).over).toBe(true);
  });
  it("needs a comment when changes are asked for, and a button that was pressed", () => {
    expect(errorsOf(FORMS.review, { decision: "APPROVED" })).toEqual({});
    expect(errorsOf(FORMS.review, { decision: "CHANGES_REQUESTED" })).toEqual({ comment: "Tell the partner what to change" });
    expect(errorsOf(FORMS.review, { decision: "CHANGES_REQUESTED", comment: "." })).toEqual({ comment: "Tell the partner what to change" });
    expect(Object.keys(errorsOf(FORMS.review, {}))).toEqual(["decision"]);
  });
  it("wants a full tracking link", () => {
    const dispatch = { courier: "Delhivery", dispatchedAt: TODAY };
    expect(data(FORMS.dispatch, dispatch)).toMatchObject({ awb: null, trackingUrl: null });
    expect(says(FORMS.dispatch, dispatch, "trackingUrl", "javascript:alert(1)")).toMatch(/https:/);
    expect(says(FORMS.dispatch, dispatch, "trackingUrl", "www.delhivery.com")).toMatch(/https:/);
    expect(says(FORMS.dispatch, dispatch, "dispatchedAt", "")).toBe("Enter the date it was sent");
  });
  it("doesn't take a lone dash for an answer", () => {
    expect(errorsOf(FORMS.dispatch, { courier: "-", dispatchedAt: "-" })).toEqual({ courier: "Enter the courier", dispatchedAt: "Enter the date it was sent" });
    expect(errorsOf(FORMS.cancelOrder, { reason: " . " })).toEqual({ reason: "Give a reason for cancelling" });
    expect(says(FORMS.payment, payment, "amount", "-")).toBe("Enter the amount received");
  });
});

describe("reports", () => {
  it("takes two real dates in the right order", () => {
    expect(errorsOf(FORMS.reportRange, { from: "2026-12-01", to: TODAY })).toEqual({});
    expect(Object.keys(errorsOf(FORMS.reportRange, { from: "rubbish", to: "2027-13-45" }))).toEqual(["from", "to"]);
    expect(errorsOf(FORMS.reportRange, { from: "2026-12-20", to: "2026-12-01" })).toEqual({ to: "This can't be before the first day" });
  });
});

describe("settings and integrations", () => {
  const company = { companyName: "SnoBite", state: "Assam", orderPrefix: "SB-WL-", bulkPrefix: "SB-BK-", bulkMinKg: "10", bulkStepKg: "1", orderTerms: "No returns", paymentMethods: "UPI, Cash" };

  it("checks every address of a list", () => {
    expect(data(FORMS.company, { ...company, teamAlertWhatsapp: "98765 43210, 09876543210, 9123456780" }).teamAlertWhatsapp).toEqual(["9876543210", "9123456780"]);
    expect(says(FORMS.company, company, "teamAlertEmails", "a@b.in, nobody")).toMatch(/^nobody: /);
    expect(says(FORMS.company, company, "paymentMethods", " , ")).toBe("Add at least one payment method");
  });
  it("keeps the two kinds of order number apart", () => {
    expect(says(FORMS.company, company, "bulkPrefix", "sb-wl-")).toMatch(/different prefix/);
    expect(says(FORMS.company, company, "orderPrefix", "TEST-")).toMatch(/test orders/);
  });
  it("only needs a channel's settings while it is on", () => {
    expect(errorsOf(FORMS.emailChannel, { provider: "smtp" })).toEqual({});
    expect(Object.keys(errorsOf(FORMS.emailChannel, { provider: "smtp", enabled: "on" }))).toEqual(["fromEmail", "host", "port"]);
    expect(Object.keys(errorsOf(FORMS.emailChannel, { provider: "resend", enabled: "on" }))).toEqual(["fromEmail"]);
    expect(says(FORMS.emailChannel, { provider: "smtp" }, "host", "https://smtp.gmail.com")).toMatch(/only the server name/);
    expect(says(FORMS.emailChannel, { provider: "smtp" }, "port", "70000")).toBe("Enter a number from 1 to 65,535");
  });
  it("only lets a message use what its event has", () => {
    const message = { event: "order.placed", body: "Hi {{company}}, {{ order_number }} is in", enabled: "on" };
    expect(data(FORMS.whatsappTemplate, message)).toEqual({ providerName: null, body: message.body, enabled: true });
    expect(says(FORMS.whatsappTemplate, message, "body", "Hi {{compny}}")).toMatch(/There is no \{\{compny\}\}/);
    expect(says(FORMS.whatsappTemplate, message, "body", "Hi {{contact}}")).toMatch(/There is no \{\{contact\}\}/);
    expect(says(FORMS.whatsappChannel, { language: "en", paramOrder: "order_number" }, "paramOrder", "order_number, totl")).toMatch(/There is no “totl”/);
  });
});
