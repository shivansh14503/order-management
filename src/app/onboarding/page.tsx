import { redirect } from "next/navigation";
import { homeFor, requireSetupPartner } from "@/lib/auth";

/** Sends a partner to wherever they are in their setup. Emails and WhatsApp messages link here. */
export default async function OnboardingPage() {
  const user = await requireSetupPartner();
  redirect(user.customer.onboarding === "FIX_ASKED" ? "/onboarding/status" : homeFor(user));
}
