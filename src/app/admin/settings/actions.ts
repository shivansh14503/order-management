"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { back, str } from "@/lib/forms";
import { DEFAULT_SETTINGS, listSetting, saveSettings, type CompanySettings } from "@/lib/settings";

export async function saveCompany(fd: FormData) {
  await requireRole("ADMIN");
  const next = { ...DEFAULT_SETTINGS };
  for (const k of Object.keys(DEFAULT_SETTINGS) as (keyof CompanySettings)[]) next[k] = str(fd, k);
  if (!next.companyName || !next.state) back("/admin/settings", { error: "Company name and state are required" });
  if (!/^\d+$/.test(next.bulkMinKg) || !/^[1-9]\d*$/.test(next.bulkStepKg)) back("/admin/settings", { error: "Bulk minimum and step must be whole kilograms" });
  if (!/^[A-Z0-9-]{1,12}$/i.test(next.bulkPrefix)) back("/admin/settings", { error: "Bulk order prefix: letters, numbers and dashes, up to 12" });
  if (!/^[A-Z0-9-]{1,12}$/i.test(next.orderPrefix)) back("/admin/settings", { error: "Order prefix: letters, numbers and dashes, up to 12" });
  if (!listSetting(next.paymentMethods).length) back("/admin/settings", { error: "Enter at least one payment method" });
  await saveSettings(next);
  revalidatePath("/admin/settings");
  back("/admin/settings", { ok: "Settings saved" });
}
