import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthShell, AuthTitle, PanelSteps } from "@/components/site/auth-shell";
import { getSession } from "@/lib/session";
import { pendingSignUp } from "@/lib/sign-up";
import { CodeForm } from "./code-form";

export const metadata: Metadata = { title: "Check your email" };

export default async function ConfirmEmailPage() {
  const row = await pendingSignUp((await getSession()).signUpId);
  if (!row) redirect("/signup");

  return (
    <AuthShell
      badge="NEW PARTNER"
      title="Take A Bite"
      intro="Order SnoBite’s crispy freeze-dried fruit in pouches with your own brand on the label."
      panel={
        <PanelSteps
          steps={[
            { title: "Create your login", text: "Confirm your email and it’s ready." },
            { title: "Fill in your details", text: "Company, documents and FSSAI. Your answers save as you go." },
            { title: "Start ordering", text: "Pick a fruit, a pouch and your label." },
          ]}
        />
      }
    >
      <AuthTitle title="Check Your Email">
        We sent a 6-digit code to <b className="break-all">{row.email}</b>. Enter it here so we know the email is yours.
      </AuthTitle>
      <CodeForm />
    </AuthShell>
  );
}
