import { describe, expect, it } from "vitest";
import { csv, rupees } from "./csv";

describe("csv", () => {
  it("quotes commas, quotes and new lines, and starts with a BOM for Excel", () => {
    expect(csv([["a,b", 'say "hi"', "two\nlines", 5, null]])).toBe('\uFEFF"a,b","say ""hi""","two\nlines",5,\r\n');
  });
  it("defuses spreadsheet formulas but keeps negative numbers", () => {
    expect(csv([["=SUM(A1)", "-12.50", "@x"]])).toBe("\uFEFF'=SUM(A1),-12.50,'@x\r\n");
  });
  it("writes paise as plain rupees", () => {
    expect(rupees(6063750)).toBe("60637.50");
  });
});
