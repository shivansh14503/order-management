import { describe, expect, it } from "vitest";
import {
  checkCompany,
  checkDocuments,
  checkFssai,
  DEFAULT_PARTNER_SETUP,
  documentsToAsk,
  joinAddress,
  lacksFssai,
  partnerHome,
  pickValues,
  splitAddress,
  whatsMissing,
  type CompanyValues,
  type SetupFacts,
} from "./onboarding";

const company: CompanyValues = {
  companyName: "Green Basket Foods",
  businessType: "PROPRIETORSHIP",
  contactName: "Riya Sharma",
  phone: "+91 98765 43210",
  whatsapp: "yes",
  email: "Riya@GreenBasket.example",
  hasGstin: "yes",
  gstin: "06abcde1234f1z4",
  pan: "",
  bill_name: "",
  bill_address: "12 MG Road\nSector 14",
  bill_state: "Haryana",
  bill_city: "Gurugram",
  bill_pincode: "122001",
  shipSame: "yes",
  ship_name: "",
  ship_address: "",
  ship_state: "",
  ship_city: "",
  ship_pincode: "",
};

describe("company step", () => {
  it("takes the PAN from the GSTIN and keeps the address on one line", () => {
    const res = checkCompany(company);
    expect(res).toHaveProperty("data");
    if (!("data" in res)) return;
    expect(res.data).toMatchObject({ gstin: "06ABCDE1234F1Z4", pan: "ABCDE1234F", phone: "9876543210", email: "riya@greenbasket.example", whatsappOptIn: true, shipping: null });
    expect(res.data.billing).toMatchObject({ name: null, line1: "12 MG Road, Sector 14", line2: null, state: "Haryana" });
  });

  it("asks for the PAN when there is no GSTIN", () => {
    const res = checkCompany({ ...company, hasGstin: "no", pan: "" });
    expect(res).toEqual({ errors: { pan: "Enter your PAN" } });
    expect(checkCompany({ ...company, hasGstin: "no", pan: "ABCDE123" })).toEqual({ errors: { pan: expect.stringContaining("10 characters") } });
    const ok = checkCompany({ ...company, hasGstin: "no", pan: "abcde1234f" });
    expect(ok).toMatchObject({ data: { hasGstin: false, gstin: null, pan: "ABCDE1234F" } });
  });

  it("checks the ship-to only when it differs", () => {
    const res = checkCompany({ ...company, shipSame: "no" });
    expect("errors" in res && Object.keys(res.errors).sort()).toEqual(["ship_address", "ship_city", "ship_pincode", "ship_state"]);
  });

  it("names every empty field", () => {
    const res = checkCompany({});
    expect("errors" in res && Object.keys(res.errors)).toEqual(
      expect.arrayContaining(["companyName", "businessType", "contactName", "phone", "email", "gstin", "bill_address", "bill_state", "bill_city", "bill_pincode"]),
    );
  });

  it("ignores fields it doesn't know and values that aren't text", () => {
    expect(pickValues({ gstin: "06", role: "ADMIN", pan: 5 }, ["gstin", "pan"])).toEqual({ gstin: "06" });
    expect(pickValues(null, ["gstin"])).toEqual({});
  });
});

describe("numbers", () => {
  it("checks the FSSAI number and its date", () => {
    expect(checkFssai({ hasFssai: "yes", number: "1082 6999 0001 23" }, "2026-12-23")).toEqual({
      data: { hasFssai: true, fssaiNumber: "10826999000123", validUntil: null },
    });
    expect(checkFssai({ hasFssai: "yes", number: "1082699900012" }, "2026-12-23")).toHaveProperty("errors.number");
    expect(checkFssai({ hasFssai: "yes", number: "108269990001234" }, "2026-12-23")).toHaveProperty("errors.number");
    expect(checkFssai({ hasFssai: "yes", number: "10826999000123", validUntil: "2026-12-22" }, "2026-12-23")).toHaveProperty("errors.validUntil");
    expect(checkFssai({ hasFssai: "no", number: "1" }, "2026-12-23")).toEqual({ data: { hasFssai: false, fssaiNumber: null, validUntil: null } });
  });

  it("only holds partners who said they have no FSSAI number", () => {
    expect(lacksFssai({ hasFssai: false, fssaiNumber: null })).toBe(true);
    expect(lacksFssai({ hasFssai: null, fssaiNumber: null })).toBe(false);
    expect(lacksFssai({ hasFssai: true, fssaiNumber: "10826999000123" })).toBe(false);
  });
});

describe("address box", () => {
  it("joins lines with commas", () => {
    expect(splitAddress(" 12 MG Road,\r\n\n Sector 14 ")).toEqual({ line1: "12 MG Road, Sector 14", line2: null });
  });

  it("carries a long address over to line 2 without losing any of it", () => {
    const text = Array.from({ length: 12 }, (_, i) => `Building number ${i + 1} on the road`).join("\n");
    const { line1, line2 } = splitAddress(text);
    expect(line1.length).toBeLessThanOrEqual(200);
    expect(line2!.length).toBeLessThanOrEqual(200);
    expect(joinAddress({ line1, line2 })).toBe(text.replace(/\n/g, ", "));
  });
});

describe("documents", () => {
  const types = DEFAULT_PARTNER_SETUP.documents;

  it("asks for the GST certificate, or the PAN card when there is no GSTIN", () => {
    expect(documentsToAsk(types, true).map((d) => [d.key, d.required])).toEqual([["gst", true], ["pan", false], ["registration", false]]);
    expect(documentsToAsk(types, false).map((d) => [d.key, d.required])).toEqual([["pan", true], ["registration", false]]);
    const off = types.map((d) => ({ ...d, ask: "off" as const }));
    expect(documentsToAsk(off, true)).toEqual([]);
    expect(documentsToAsk(off, false).map((d) => d.key)).toEqual(["pan"]);
  });

  const facts: SetupFacts = {
    companyName: "Green Basket Foods",
    businessType: "LLP",
    contactName: "Riya",
    phone: "9876543210",
    email: "riya@greenbasket.example",
    hasGstin: true,
    gstin: "06ABCDE1234F1Z4",
    pan: "ABCDE1234F",
    hasAddress: true,
    hasFssai: true,
    fssaiNumber: "10826999000123",
    files: ["gst", "fssai"],
  };

  it("lists what is missing, step by step", () => {
    expect(whatsMissing(facts, types)).toEqual([]);
    expect(whatsMissing({ ...facts, files: [] }, types).map((m) => m.text)).toEqual(["Add your GST certificate", "Attach your FSSAI certificate"]);
    expect(whatsMissing({ ...facts, hasGstin: false, gstin: null }, types).map((m) => m.item)).toEqual(["pan"]);
    expect(whatsMissing({ ...facts, hasFssai: false, fssaiNumber: null, files: ["gst"] }, types)).toEqual([]);
    expect(whatsMissing({ ...facts, hasGstin: null, hasFssai: null }, types).map((m) => m.step)).toEqual(["company", "fssai"]);
  });
});

describe("where a partner belongs", () => {
  const p = { mustChangePassword: false, portalOpen: false, onboarding: "FILLING" as const, setupStep: 2 };
  it("sends them to the page they are on", () => {
    expect(partnerHome({ ...p, mustChangePassword: true, portalOpen: true })).toBe("/onboarding/welcome");
    expect(partnerHome(p)).toBe("/onboarding/documents");
    expect(partnerHome({ ...p, onboarding: "SENT" })).toBe("/onboarding/status");
    expect(partnerHome({ ...p, onboarding: "FIX_ASKED" })).toBe("/onboarding/status");
    expect(partnerHome({ ...p, onboarding: "SENT", portalOpen: true })).toBe("/portal");
  });
});

describe("checkDocuments", () => {
  const own = (key: string, name: string, help = "") => ({ key, name, help, ask: "required" as const });
  it("wants a name of its own for each document the team adds", () => {
    expect(checkDocuments([...DEFAULT_PARTNER_SETUP.documents, own("a", "Cancelled cheque")])).toEqual({});
    expect(checkDocuments([...DEFAULT_PARTNER_SETUP.documents, own("a", " "), own("b", "pan card"), own("c", "x".repeat(81), "y".repeat(161))])).toEqual({
      "name:a": "Enter the name of the document",
      "name:b": "You already ask for this document",
      "name:c": "Use at most 80 characters. This has 81.",
      "help:c": "Use at most 160 characters. This has 161.",
    });
  });
});
