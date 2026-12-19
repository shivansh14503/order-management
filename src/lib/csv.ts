/** A CSV file: quotes every field that needs it. */
export function csv(rows: (string | number | null | undefined)[][]): string {
  const cell = (v: string | number | null | undefined) => {
    const s = v == null ? "" : String(v);
    // Leading = + - @ would run as a formula in Excel: prefix with a quote mark.
    const safe = /^[=+\-@]/.test(s) && !/^-?\d/.test(s) ? `'${s}` : s;
    return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  return "\uFEFF" + rows.map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}

/** Paise as a plain rupee number for spreadsheets: 6063750 -> "60637.50". */
export const rupees = (paise: number) => (paise / 100).toFixed(2);
