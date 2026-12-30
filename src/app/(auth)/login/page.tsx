import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Leaf } from "lucide-react";
import { Snowflake } from "@/components/brand/snowflake";
import { AuthShell, AuthTitle } from "@/components/site/auth-shell";
import { ButtonLink } from "@/components/ui/button";
import { getCurrentUser, homeFor } from "@/lib/auth";
import { whatsappLink } from "@/lib/links";
import { getPartnerSetup } from "@/lib/partner-setup";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Log in" };

const fruits = [
  { name: "Pineapple", tone: "bg-pineapple", tilt: "-rotate-2" },
  { name: "Strawberry", tone: "bg-strawberry", tilt: "rotate-0" },
  { name: "Banana", tone: "bg-banana", tilt: "rotate-2" },
];

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const [user, setup, { next }] = await Promise.all([getCurrentUser(), getPartnerSetup(), searchParams]);
  if (user) redirect(homeFor(user));

  return (
    <AuthShell
      badge="PARTNER PORTAL"
      title="Goodness Done Right"
      intro="Once Upon A Bite… Order SnoBite’s crispy freeze-dried Assam fruit, packed in pouches with your own brand on the label."
      panel={
        <>
          <ul className="grid grid-cols-3 gap-3" aria-label="Fruits available">
            {fruits.map((f) => (
              <li key={f.name} className={`leaf flex aspect-[4/5] flex-col items-center justify-end gap-3 p-2 text-ink sm:p-4 ${f.tone} ${f.tilt}`}>
                <Snowflake className="size-10 text-leaf-deep" />
                <span className="font-display text-sm sm:text-base">{f.name}</span>
              </li>
            ))}
          </ul>
          <p className="flex items-center gap-2 text-[15px]">
            <Leaf className="size-5" aria-hidden /> 100% Natural • Zero Added Sugar • Freeze-Dried Fresh
          </p>
        </>
      }
    >
      <AuthTitle title="Welcome, Partner…">Log in to place orders and track them.</AuthTitle>
      <LoginForm next={typeof next === "string" ? next : undefined} />
      <p className="mt-5 text-center text-[15px]">
        Forgot your password?{" "}
        <a href={whatsappLink("Hi! I forgot the password for my SnoBite partner portal.")} target="_blank" rel="noreferrer" className="text-ocean underline underline-offset-[3px]">
          Message us on WhatsApp
        </a>
      </p>
      <div className="mt-5 flex flex-col gap-3 border-t border-ink/10 pt-5 text-center text-[15px]">
        {setup.join === "open" ? (
          <>
            <span>
              <b>New to SnoBite?</b> Sign up here.
            </span>
            <ButtonLink href="/signup" variant="outline" className="w-full">
              Create your login
            </ButtonLink>
          </>
        ) : (
          <span>
            <b>New to SnoBite?</b>{" "}
            <a href={whatsappLink("Hi! I'd like a SnoBite partner portal account.")} target="_blank" rel="noreferrer" className="text-ocean underline underline-offset-[3px]">
              Ask us for a login on WhatsApp
            </a>
          </span>
        )}
      </div>
    </AuthShell>
  );
}
