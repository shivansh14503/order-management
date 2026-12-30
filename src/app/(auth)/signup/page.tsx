import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthShell, AuthTitle, PanelSteps } from "@/components/site/auth-shell";
import { getCurrentUser, homeFor } from "@/lib/auth";
import { getPartnerSetup } from "@/lib/partner-setup";
import { SignUpForm } from "./signup-form";

export const metadata: Metadata = { title: "Create your login" };

export default async function SignUpPage() {
  const [user, setup] = await Promise.all([getCurrentUser(), getPartnerSetup()]);
  if (user) redirect(homeFor(user));
  if (setup.join !== "open") redirect("/login");

  return (
    <AuthShell badge="NEW PARTNER" title="Take A Bite" intro="Order SnoBite’s crispy freeze-dried fruit in pouches with your own brand on the label." panel={<SignUpSteps check={setup.opening === "check"} />}>
      <AuthTitle title="Create Your Login">Your company details come next.</AuthTitle>
      <SignUpForm />
    </AuthShell>
  );
}

function SignUpSteps({ check }: { check: boolean }) {
  return (
    <PanelSteps
      steps={[
        { title: "Create your login", text: "Your name, mobile number, email and a password." },
        { title: "Fill in your details", text: "Company, documents and FSSAI. Your answers save as you go." },
        check ? { title: "We check them", text: "Then your portal opens and you can order." } : { title: "Start ordering", text: "Your portal opens as soon as you send them." },
      ]}
    />
  );
}
