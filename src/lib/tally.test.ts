import { describe, expect, it } from "vitest";
import { DEFAULT_TALLY, gstSplit, tallyXml } from "./tally";

const base = {
  number: "SB-WL-0001",
  date: new Date("2026-12-18T06:00:00Z"),
  partyLedger: "Green Basket & Co",
  items: [{ lineTotalPaise: 8_900_000, gstBps: 500 }],
  payments: [{ amountPaise: 4_672_500, date: new Date("2026-12-19T06:00:00Z"), reference: "UTR1", method: "UPI" }],
};

describe("gstSplit", () => {
  it("splits CGST/SGST inside the seller's state", () => {
    const g = gstSplit({ ...base, partyState: "assam", sellerState: "Assam" });
    expect(g).toMatchObject({ intra: true, cgst: 222_500, sgst: 222_500, igst: 0, total: 9_345_000 });
  });
  it("uses IGST across states", () => {
    const g = gstSplit({ ...base, partyState: "Haryana", sellerState: "Assam" });
    expect(g).toMatchObject({ intra: false, igst: 445_000, total: 9_345_000 });
  });
});

describe("tallyXml", () => {
  const xml = tallyXml({ ...base, partyState: "Haryana", sellerState: "Assam" }, DEFAULT_TALLY);
  it("balances the sales voucher and escapes names", () => {
    expect(xml).toContain("<LEDGERNAME>Green Basket &amp; Co</LEDGERNAME><ISDEEMEDPOSITIVE>Yes</ISDEEMEDPOSITIVE><AMOUNT>-93450.00</AMOUNT>");
    expect(xml).toContain("<LEDGERNAME>Sales - White Label</LEDGERNAME><ISDEEMEDPOSITIVE>No</ISDEEMEDPOSITIVE><AMOUNT>89000.00</AMOUNT>");
    expect(xml).toContain("<LEDGERNAME>IGST Output</LEDGERNAME><ISDEEMEDPOSITIVE>No</ISDEEMEDPOSITIVE><AMOUNT>4450.00</AMOUNT>");
    expect(xml).toContain("<DATE>20261218</DATE>");
  });
  it("adds a receipt per payment", () => {
    expect(xml).toContain('VCHTYPE="Receipt"');
    expect(xml).toContain("<VOUCHERNUMBER>SB-WL-0001-R1</VOUCHERNUMBER>");
    expect(xml).toContain("<AMOUNT>-46725.00</AMOUNT>");
  });
});
