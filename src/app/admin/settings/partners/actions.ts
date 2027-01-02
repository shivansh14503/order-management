"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import type { SaveResult } from "@/lib/forms";
import { BUILT_IN_DOCUMENTS, checkDocuments, DEFAULT_PARTNER_SETUP, EXTRA_FILE, FSSAI_FILE } from "@/lib/onboarding";
import { PartnerSetupInput, savePartnerSetup } from "@/lib/partner-setup";

export async function saveSetup(input: unknown): Promise<SaveResult> {
  await requireRole("ADMIN");
  const parsed = PartnerSetupInput.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { documents, ...rest } = parsed.data;
  const errors = checkDocuments(documents);
  if (Object.keys(errors).length) return { errors };
  // The built-in documents always stay, with their own names and hints.
  const builtIn = BUILT_IN_DOCUMENTS.map((key) => {
    const own = DEFAULT_PARTNER_SETUP.documents.find((d) => d.key === key)!;
    return { ...own, ask: documents.find((d) => d.key === key)?.ask ?? own.ask };
  });
  const taken: string[] = [...BUILT_IN_DOCUMENTS, FSSAI_FILE, EXTRA_FILE, "company"];
  const custom = documents.filter((d) => {
    if (taken.includes(d.key)) return false;
    taken.push(d.key);
    return true;
  });
  await savePartnerSetup({ ...rest, documents: [...builtIn, ...custom] });
  revalidatePath("/", "layout");
  return { ok: "Partner setup saved" };
}
