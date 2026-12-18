/**
 * TallyPrime XML for manual import (Gateway of Tally → Import → Vouchers).
 * Accounting-voucher view: one Sales voucher per order with GST split by
 * place of supply, plus one Receipt voucher per payment. Pure, so it can be
 * tested without Tally.
 */

export type TallyConfig = {
  company: string;
  salesLedger: string;
  cgstLedger: string;
  sgstLedger: string;
  igstLedger: string;
  bankLedger: string;
};

export const DEFAULT_TALLY: TallyConfig = {
  company: "SnoBite",
  salesLedger: "Sales - White Label",
  cgstLedger: "CGST Output",
  sgstLedger: "SGST Output",
  igstLedger: "IGST Output",
  bankLedger: "Bank",
};

export type TallyOrder = {
  number: string;
  date: Date;
  partyLedger: string;
  partyState: string;
  sellerState: string;
  items: { lineTotalPaise: number; gstBps: number }[];
  payments: { amountPaise: number; date: Date; reference: string | null; method: string }[];
};

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const amt = (paise: number) => (paise / 100).toFixed(2);
const tdate = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(d).replace(/-/g, "");

export function gstSplit(o: Pick<TallyOrder, "items" | "partyState" | "sellerState">) {
  const intra = o.partyState.trim().toLowerCase() === o.sellerState.trim().toLowerCase();
  let cgst = 0;
  let sgst = 0;
  let igst = 0;
  for (const i of o.items) {
    if (intra) {
      // Half each way, per line, so rounding matches the invoice.
      const half = Math.round((i.lineTotalPaise * i.gstBps) / 20_000);
      cgst += half;
      sgst += half;
    } else {
      igst += Math.round((i.lineTotalPaise * i.gstBps) / 10_000);
    }
  }
  const subtotal = o.items.reduce((s, i) => s + i.lineTotalPaise, 0);
  return { intra, subtotal, cgst, sgst, igst, total: subtotal + cgst + sgst + igst };
}

function entry(ledger: string, paise: number, debit: boolean) {
  // In Tally XML, debits are negative with ISDEEMEDPOSITIVE=Yes.
  return `<ALLLEDGERENTRIES.LIST><LEDGERNAME>${esc(ledger)}</LEDGERNAME><ISDEEMEDPOSITIVE>${debit ? "Yes" : "No"}</ISDEEMEDPOSITIVE><AMOUNT>${debit ? "-" : ""}${amt(paise)}</AMOUNT></ALLLEDGERENTRIES.LIST>`;
}

export function tallyXml(o: TallyOrder, cfg: TallyConfig): string {
  const g = gstSplit(o);
  const sales = [
    `<VOUCHER VCHTYPE="Sales" ACTION="Create" OBJVIEW="Accounting Voucher View">`,
    `<DATE>${tdate(o.date)}</DATE><VOUCHERTYPENAME>Sales</VOUCHERTYPENAME><VOUCHERNUMBER>${esc(o.number)}</VOUCHERNUMBER>`,
    `<PARTYLEDGERNAME>${esc(o.partyLedger)}</PARTYLEDGERNAME><PLACEOFSUPPLY>${esc(o.partyState)}</PLACEOFSUPPLY><PERSISTEDVIEW>Accounting Voucher View</PERSISTEDVIEW>`,
    entry(o.partyLedger, g.total, true),
    entry(cfg.salesLedger, g.subtotal, false),
    g.intra ? entry(cfg.cgstLedger, g.cgst, false) + entry(cfg.sgstLedger, g.sgst, false) : entry(cfg.igstLedger, g.igst, false),
    `</VOUCHER>`,
  ].join("");
  const receipts = o.payments.map((p, i) =>
    [
      `<VOUCHER VCHTYPE="Receipt" ACTION="Create" OBJVIEW="Accounting Voucher View">`,
      `<DATE>${tdate(p.date)}</DATE><VOUCHERTYPENAME>Receipt</VOUCHERTYPENAME><VOUCHERNUMBER>${esc(`${o.number}-R${i + 1}`)}</VOUCHERNUMBER>`,
      `<NARRATION>${esc(`${p.method}${p.reference ? ` ${p.reference}` : ""} against ${o.number}`)}</NARRATION><PERSISTEDVIEW>Accounting Voucher View</PERSISTEDVIEW>`,
      entry(cfg.bankLedger, p.amountPaise, true),
      entry(o.partyLedger, p.amountPaise, false),
      `</VOUCHER>`,
    ].join(""),
  );
  const messages = [sales, ...receipts].map((v) => `<TALLYMESSAGE xmlns:UDF="TallyUDF">${v}</TALLYMESSAGE>`).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<ENVELOPE><HEADER><TALLYREQUEST>Import Data</TALLYREQUEST></HEADER><BODY><IMPORTDATA><REQUESTDESC><REPORTNAME>Vouchers</REPORTNAME><STATICVARIABLES><SVCURRENTCOMPANY>${esc(cfg.company)}</SVCURRENTCOMPANY></STATICVARIABLES></REQUESTDESC><REQUESTDATA>
${messages}
</REQUESTDATA></IMPORTDATA></BODY></ENVELOPE>
`;
}
