"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { FORMS } from "@/lib/form-checks";
import type { SaveResult } from "@/lib/forms";
import { saveSettings, type CompanySettings } from "@/lib/settings";

export async function saveCompany(fd: FormData): Promise<SaveResult> {
  await requireRole("ADMIN");
  const form = FORMS.company(fd);
  if ("errors" in form) return form;
  const values: Record<keyof CompanySettings, string | number | string[] | null> = form.data;
  // Settings are kept as text, lists with commas.
  const text = Object.entries(values).map(([key, v]) => [key, Array.isArray(v) ? v.join(", ") : String(v ?? "")]);
  await saveSettings(Object.fromEntries(text) as CompanySettings);
  revalidatePath("/admin/settings");
  return { ok: "Settings saved" };
}
