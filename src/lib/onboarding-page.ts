import "server-only";
import { redirect } from "next/navigation";
import { requireSetupPartner } from "@/lib/auth";
import { SETUP_STEPS, stepAt, type SetupStep } from "@/lib/onboarding";
import { getSetup, mayEdit, type SetupData } from "@/lib/onboarding-data";

/**
 * Opens one of the four steps, or sends the partner to where they should be.
 * `fixing`: the team asked them to change this step, so it stands on its own.
 */
export async function openStep(step: SetupStep): Promise<{ setup: SetupData; fixing: boolean }> {
  const user = await requireSetupPartner();
  const setup = await getSetup(user.customer.id);
  if (!setup) redirect("/login");
  const { onboarding, setupStep } = setup.customer;
  if (onboarding === "INVITED" || onboarding === "FILLING") {
    const n = SETUP_STEPS.findIndex((s) => s.slug === step) + 1;
    if (n > setupStep) redirect(`/onboarding/${stepAt(setupStep)}`);
    return { setup, fixing: false };
  }
  if ((step === "company" || step === "fssai") && mayEdit(setup, step)) return { setup, fixing: true };
  redirect("/onboarding/status");
}

/** What they typed on a step but haven't saved yet. */
export function draftFor(setup: SetupData, step: "company" | "fssai"): Record<string, string> {
  const draft = setup.customer.setupDraft as Record<string, Record<string, string>> | null;
  return draft?.[step] ?? {};
}
