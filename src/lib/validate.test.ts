import { describe, expect, it } from "vitest";
import { INDIAN_STATES } from "./states";
import {
  cleanText,
  decimalError,
  formatPhone,
  fssaiError,
  gstinCheckChar,
  gstinError,
  GSTIN_EXAMPLE,
  gstState,
  isDay,
  isEmail,
  isGstin,
  isHsn,
  isLink,
  isPin,
  kgError,
  moneyError,
  passwordError,
  phoneDigits,
  phoneError,
  phoneInBox,
  photoError,
  stateName,
  typedCount,
  typeLimited,
  uploadError,
  wholeError,
} from "./validate";

describe("phone numbers", () => {
  it("accepts an Indian mobile number however it is written", () => {
    for (const s of ["9876543210", "98765 43210", "+91 98765 43210", "+91-98765-43210", "09876543210", "0091 9876543210", "(+91) 98765.43210", "\u202a+91 98765 43210\u202c"]) {
      expect([s, phoneError(s), phoneDigits(s)]).toEqual([s, null, "9876543210"]);
    }
  });

  it("refuses too many digits, too few, and anything else", () => {
    expect(phoneError("98765432101234")).toBe("A mobile number has 10 digits. This one has 14.");
    expect(phoneError("98765432101")).toBe("A mobile number has 10 digits. This one has 11.");
    expect(phoneError("+91 98765 432101")).toBe("A mobile number has 10 digits. This one has 11.");
    expect(phoneError("98765")).toBe("A mobile number has 10 digits. This one has 5.");
    expect(phoneError("1234567890")).toBe("Indian mobile numbers start with 6, 7, 8 or 9");
    expect(phoneError("0124 456 7890")).toBe("Indian mobile numbers start with 6, 7, 8 or 9");
    for (const s of ["", "abc", "call me 9876543210", "9876543210 ext 5", "+", "-"]) expect(phoneError(s)).toBe("Enter a mobile number with 10 digits");
  });

  it("keeps a number whose own digits start with 91", () => {
    expect(phoneDigits("9198765432")).toBe("9198765432");
    expect(phoneDigits("+91 91987 65432")).toBe("9198765432");
  });

  it("never lets an 11th digit into the box", () => {
    const type = (text: string, start = "") => [...text].reduce((box, key) => typeLimited(box, phoneDigits(box + key), 10), start);
    expect(type("98765432101234")).toBe("9876543210");
    expect(type("09876543210")).toBe("9876543210");
    expect(type("+919876543210")).toBe("9876543210");
    expect(type("987abc65 43210")).toBe("9876543210");
    // Pasted over what was there, and too long: what was there stays.
    expect(typeLimited("9876543210", phoneDigits("98765432101234"), 10)).toBe("9876543210");
    // A number saved with too many digits before these rules can be shortened.
    expect(typeLimited("98765432101234", "9876543210123", 10)).toBe("9876543210123");
  });

  it("shows numbers one way, and leaves alone what isn't one", () => {
    expect(formatPhone("9876543210")).toBe("+91 98765 43210");
    expect(formatPhone("+91 9876543210")).toBe("+91 98765 43210");
    expect(formatPhone("98765432101234")).toBe("98765432101234");
    expect(phoneInBox("+91 98765 43210")).toBe("9876543210");
    expect(phoneInBox("ask Riya")).toBe("ask Riya");
  });
});

describe("email and links", () => {
  it("accepts real addresses", () => {
    for (const s of ["riya@greenbasket.in", "riya.sharma+orders@green-basket.co.in", "r&d@company.com", "a@b.co", "o'neil@example.com"]) expect([s, isEmail(s)]).toEqual([s, true]);
  });
  it("refuses typing mistakes", () => {
    for (const s of ["riya", "riya@", "@x.com", "riya@gmail", "riya@gmail,com", "riya@@gmail.com", "riya@gmail..com", ".riya@gmail.com", "riya.@gmail.com", "riya @gmail.com", "riya@gmail.c", "Riya <riya@gmail.com>", "a@b.com, c@d.com", `${"a".repeat(200)}@b.com`]) {
      expect([s, isEmail(s)]).toEqual([s, false]);
    }
  });
  it("takes only full web links", () => {
    for (const s of ["https://www.delhivery.com/track/package/123?x=1", "http://dtdc.in"]) expect([s, isLink(s)]).toEqual([s, true]);
    for (const s of ["www.delhivery.com", "https://", "https://delhivery", "javascript:alert(1)", "https://a b.com", "ftp://x.com", "https://.com"]) expect([s, isLink(s)]).toEqual([s, false]);
  });
});

describe("places", () => {
  it("takes 6-digit PIN codes that don't start with 0", () => {
    expect(isPin("122001")).toBe(true);
    for (const s of ["12200", "1220011", "022001", "12200a", ""]) expect(isPin(s)).toBe(false);
  });
  it("finds the state however it is written", () => {
    expect(stateName(" tamilnadu ")).toBe("Tamil Nadu");
    expect(stateName("Jammu & Kashmir")).toBe("Jammu and Kashmir");
    expect(stateName("New Delhi")).toBe("Delhi");
    expect(stateName("Orissa")).toBe("Odisha");
    expect(stateName("Hariyana")).toBeNull();
    expect(stateName("")).toBeNull();
    for (const s of INDIAN_STATES) expect(stateName(s)).toBe(s);
  });
});

describe("GSTIN, FSSAI and HSN", () => {
  // Published numbers of well-known companies.
  const real = ["27AAPFU0939F1ZV", "24AAACC1206D1ZM", "29AAGCB7383J1Z4", "09AAACH7409R1ZZ"];
  it("accepts real GSTINs and the one in our hints", () => {
    for (const s of [...real, GSTIN_EXAMPLE]) expect([s, gstinError(s)]).toEqual([s, null]);
  });
  it("catches a typing mistake by the last character", () => {
    expect(gstinCheckChar("06ABCDE1234F1Z")).toBe("4");
    expect(gstinError("06ABCDE1234F1Z5")).toMatch(/typing mistake/);
    // Any one digit typed wrongly, in every real number.
    for (const s of real) for (const at of [7, 8, 9, 10]) expect(isGstin(s.slice(0, at) + ((Number(s[at]) + 1) % 10) + s.slice(at + 1))).toBe(false);
  });
  it("says what else is wrong", () => {
    expect(gstinError("06ABCDE1234F1Z")).toMatch(/This one has 14/);
    expect(gstinError("99ABCDE1234F1Z5")).toMatch(/No state has the code 99/);
    expect(gstinError("ABCDE1234F1Z506")).toMatch(/doesn't look right/);
  });
  it("knows the state behind a GSTIN", () => {
    expect(gstState(GSTIN_EXAMPLE)).toBe("Haryana");
    for (let i = 1; i <= 38; i++) {
      const s = gstState(String(i).padStart(2, "0"));
      if (s) expect(INDIAN_STATES).toContain(s);
    }
  });
  it("checks FSSAI numbers and HSN codes", () => {
    expect(fssaiError("10826999000123")).toBeNull();
    expect(fssaiError("20826999000123")).toBeNull();
    expect(fssaiError("1082699900012")).toMatch(/This one has 13/);
    expect(fssaiError("30826999000123")).toMatch(/start with 1 \(licence\) or 2/);
    for (const s of ["0813", "081340", "08134020"]) expect(isHsn(s)).toBe(true);
    for (const s of ["", "081", "08134", "081340201"]) expect(isHsn(s)).toBe(false);
  });
});

describe("numbers", () => {
  it("checks rupees", () => {
    const max = 1_00_000_00;
    for (const s of ["0", "1200", "1,200.50", "1,00,000"]) expect([s, moneyError(s, { max })]).toEqual([s, null]);
    expect(moneyError("-5", { max })).toBe("This can't be below zero");
    expect(moneyError("0", { min: 1, max })).toBe("Enter an amount above zero");
    expect(moneyError("100000.01", { max })).toBe("That is too high. The most is ₹1,00,000.");
    for (const s of ["abc", "12.345", "1e5", "₹"]) expect(moneyError(s, { max })).toMatch(/in rupees/);
  });
  it("checks whole numbers, decimals and kilograms", () => {
    expect(wholeError("1,000", { min: 1, max: 1000 })).toBeNull();
    for (const s of ["1.5", "-1", "ten", "", "1e3"]) expect([s, wholeError(s, { min: 1, max: 1000 })]).toEqual([s, "Enter a whole number, without letters or decimals"]);
    for (const s of ["0", "1001", "99999999999999"]) expect([s, wholeError(s, { min: 1, max: 1000 })]).toEqual([s, "Enter a number from 1 to 1,000"]);
    expect(decimalError("4.5", { min: 0.1, max: 60 })).toBeNull();
    expect(decimalError("61", { min: 0.1, max: 60 })).toBe("Enter a number from 0.1 to 60");
    expect(kgError("2.5", { max: 10_000 })).toBeNull();
    expect(kgError("0", { max: 10_000 })).toMatch(/above zero/);
    expect(kgError("10001", { max: 10_000 })).toBe("That is too high. The most is 10,000 kg.");
  });
});

describe("dates, passwords, files and text", () => {
  it("only takes days that exist", () => {
    expect(isDay("2027-01-02")).toBe(true);
    expect(isDay("2028-02-29")).toBe(true);
    for (const s of ["2027-02-29", "2027-02-31", "2027-13-01", "02/01/2027", ""]) expect(isDay(s)).toBe(false);
  });
  it("wants passwords bcrypt reads in full", () => {
    expect(passwordError("crisp mango 42")).toBeNull();
    expect(passwordError("short")).toMatch(/at least 10/);
    expect(passwordError("a".repeat(73))).toMatch(/at most 72/);
    expect(passwordError("आम".repeat(13))).toMatch(/at most 72/);
    expect(passwordError(" crisp mango 42")).toMatch(/space/);
  });
  it("turns away files before they are sent", () => {
    const MB = 1024 * 1024;
    expect(uploadError({ name: "gst.pdf", type: "application/pdf", size: 5 * MB })).toBeNull();
    expect(uploadError({ name: "label.PNG", type: "", size: 10 })).toBeNull();
    expect(uploadError({ name: "gst.docx", type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", size: 10 })).toMatch(/PDF, PNG or JPG/);
    expect(uploadError({ name: "gst.pdf", type: "application/pdf", size: 0 })).toMatch(/empty/);
    expect(uploadError({ name: "gst.pdf", type: "application/pdf", size: 21 * MB })).toMatch(/20 MB/);
    expect(photoError({ name: "a.webp", type: "image/webp", size: MB })).toBeNull();
    expect(photoError({ name: "a.gif", type: "image/gif", size: MB })).toMatch(/JPG, PNG or WebP/);
    expect(photoError({ name: "a.jpg", type: "image/jpeg", size: 5 * MB })).toMatch(/4 MB/);
  });
  it("drops what can't be seen and keeps line breaks and Hindi", () => {
    expect(cleanText(" a\u0000b\u200e \n c\u0007 ")).toBe("ab \n c");
    expect(cleanText("क्\u200dष")).toBe("क्\u200dष");
    expect(cleanText(5)).toBe("");
  });
});

describe("typedCount", () => {
  it("reads what is typed or pasted into a box for a count", () => {
    expect(typedCount(5, "1,200", 100_000)).toBe(1200);
    expect(typedCount(5, "12.50", 100_000)).toBe(12);
    expect(typedCount(5, "abc", 100_000)).toBe(0);
    expect(typedCount(5, "007", 100_000)).toBe(7);
  });
  it("takes no more digits than the most has", () => {
    expect(typedCount(100_000, "1000000", 100_000)).toBe(100_000);
    expect(typedCount(10, "999999", 100_000)).toBe(999_999);
  });
});
