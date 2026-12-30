import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthShell, AuthTitle, PanelSteps } from "@/components/site/auth-shell";
import { homeFor, requireSetupPartner } from "@/lib/auth";
import { PasswordForm } from "./password-form";

export const metadata: Metadata = { title: "Choose your password" };

export default async function WelcomePage() {
  const user = await requireSetupPartner({ choosingPassword: true });
  if (!user.mustChangePassword) redirect(homeFor(user));

  return (
    <AuthShell
      badge="FIRST LOGIN"
      title="Take A Bite"
      intro={`Welcome to SnoBite, ${user.customer.companyName || user.name}. A few details from you and you’re ready to order.`}
      panel={
        <PanelSteps
          steps={[
            { title: "Fill in your details", text: "Company, documents and FSSAI. Your answers save as you go." },
            { title: "We check them", text: "We let you know when it’s done." },
            { title: "Start ordering", text: "Pick a fruit, a pouch and your label." },
          ]}
        />
      }
    >
      <AuthTitle title="Choose Your Password">
        It replaces the temporary one we sent. You log in as <b className="break-all">{user.email}</b>.
      </AuthTitle>
      <PasswordForm />
    </AuthShell>
  );
}
