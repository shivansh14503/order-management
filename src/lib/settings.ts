import "server-only";
import { db } from "@/lib/db";

export type CompanySettings = {
  companyName: string;
  gstin: string;
  state: string;
  address: string;
  phone: string;
  email: string;
  orderPrefix: string;
  teamAlertEmails: string; // comma separated
  teamAlertWhatsapp: string; // comma separated
  orderTerms: string;
  bulkMinKg: string;
  bulkStepKg: string;
  bulkPrefix: string;
  paymentMethods: string; // comma separated
};

export const DEFAULT_SETTINGS: CompanySettings = {
  companyName: "SnoBite",
  gstin: "",
  state: "Assam",
  address: "Kamdhenu Enterprises, Barpeta Road, Assam",
  phone: "+91 96676 58696",
  email: "info@snobite.in",
  orderPrefix: "SB-WL-",
  teamAlertEmails: "",
  teamAlertWhatsapp: "",
  orderTerms:
    "Orders can't be cancelled once confirmed. Production starts after artwork approval and the advance in your payment term. GST is added on the invoice.",
  bulkMinKg: "10",
  bulkStepKg: "1",
  bulkPrefix: "SB-BK-",
  paymentMethods: "Bank transfer, UPI, Cheque, Cash",
};

/** "Bank transfer, UPI" → ["Bank transfer", "UPI"] */
export function listSetting(value: string): string[] {
  return value
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

export async function getSettings(): Promise<CompanySettings> {
  const row = await db.appSetting.findUnique({ where: { key: "company" } });
  return { ...DEFAULT_SETTINGS, ...((row?.value as Partial<CompanySettings>) ?? {}) };
}

export async function saveSettings(value: CompanySettings) {
  await db.appSetting.upsert({ where: { key: "company" }, update: { value }, create: { key: "company", value } });
}
