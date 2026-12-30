import type { Metadata } from "next";
import Image from "next/image";
import { redirect } from "next/navigation";
import { Check, Clock, Pencil } from "lucide-react";
import type { ReactNode } from "react";
import { SlimFooter } from "@/components/onboarding/setup-shell";
import { PortalHeader } from "@/components/portal/portal-header";
import { WhatsAppButton } from "@/components/site/whatsapp-button";
import { ButtonLink } from "@/components/ui/button";
import { LeafCard } from "@/components/ui/leaf-card";
import { homeFor, requireSetupPartner } from "@/lib/auth";
import { cn } from "@/lib/cn";
import { formatMoment } from "@/lib/dates";
import { whatsappLink } from "@/lib/links";
import { partnerChannels } from "@/lib/notify";
import { FSSAI_FILE } from "@/lib/onboarding";
import { getSetup, type SetupData } from "@/lib/onboarding-data";
import { FixUpload, SendAgain } from "./fix-actions";

export const metadata: Metadata = { title: "Your account" };

/** Something the partner has to change: the team asked for it, or a change of theirs made it needed. */
type Fix = { key: string; title: string; note: string; done: boolean; files: string };

export default async function StatusPage() {
  const user = await requireSetupPartner();
  const setup = await getSetup(user.customer.id);
  if (!setup) redirect("/login");
  const c = setup.customer;
  // Still filling in, or a customer who never went through the setup.
  if (c.onboarding === "INVITED" || c.onboarding === "FILLING" || (c.onboarding === "APPROVED" && c.origin === "TEAM")) redirect(homeFor(user));

  const fixes = c.onboarding === "FIX_ASKED" ? fixList(setup) : [];
  const ready = fixes.length > 0 && fixes.every((f) => f.done);
  const channels = await partnerChannels(c);
  const news = channels.email && channels.whatsapp ? "You’ll get an email and a WhatsApp message" : channels.email ? "You’ll get an email" : channels.whatsapp ? "You’ll get a WhatsApp message" : null;

  const approved = c.onboarding === "APPROVED";
  const hero = fixes.length
    ? {
        title: fixes.length === 1 ? "One Small Fix…" : "A Few Small Fixes…",
        text: `Almost there. Fix the ${fixes.length === 1 ? "item" : "items"} below and send it again. You don’t need to redo anything else.`,
      }
    : approved
      ? { title: "You’re In…", text: "Your details are approved and your portal is open. Pick a fruit and make it yours." }
      : c.portalOpen
        ? { title: "You’re In…", text: "Your portal is open. We check your details in the background and tell you if something needs a fix." }
        : {
            title: `Thanks, ${c.companyName}…`,
            text: `We have your details and we’re checking them. ${news ? `${news} when it’s done.` : "Come back to this page to see when it’s done."}`,
          };

  return (
    <div className="flex min-h-screen flex-col bg-mint-soft">
      <PortalHeader user={user} />
      <section className="bg-leaf text-white">
        <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-8 px-[15px] pb-[104px] pt-12 md:px-[50px]">
          <div className="flex min-w-0 flex-col items-start gap-4">
            <h1 className="text-[30px] text-white [overflow-wrap:anywhere]">{hero.title}</h1>
            <p className="max-w-[560px] text-[17.5px] leading-[1.45]">{hero.text}</p>
            {c.portalOpen ? (
              <ButtonLink href="/portal/orders/new" variant="on-color">
                Start a new order
              </ButtonLink>
            ) : null}
          </div>
          <Image src="/photos/freeze-dried-mix.jpg" alt="Freeze-dried fruit slices" width={180} height={180} priority className="leaf hidden size-[180px] object-cover md:block" />
        </div>
      </section>

      <main className="mx-auto -mt-14 flex w-full max-w-[1200px] flex-col gap-6 px-[15px] pb-14 md:px-[50px]">
        <LeafCard tone="white" className="p-5 sm:p-7">
          <ol className="grid gap-5 md:grid-cols-3">
            <Stage tone="done" title="Details sent" text={c.sentAt ? formatMoment(c.sentAt) : "Done"} />
            {fixes.length ? (
              <Stage tone="fix" title="We check them" text={`${fixes.length} ${fixes.length === 1 ? "fix" : "fixes"} needed from you`} />
            ) : approved ? (
              <Stage tone="done" title="We check them" text={c.approvedAt ? `Approved ${formatMoment(c.approvedAt)}` : "Approved"} />
            ) : (
              <Stage tone="now" title="We check them" text="In progress" />
            )}
            {c.portalOpen ? <Stage tone="done" title="Start ordering" text="Open now" /> : <Stage tone="off" title="Start ordering" text="Opens when we approve" />}
          </ol>
        </LeafCard>

        {fixes.map((f) => (
          <LeafCard key={f.key} tone="orange" className="flex flex-wrap items-center gap-x-6 gap-y-4 px-5 sm:px-7">
            <div className="flex min-w-0 flex-[1_1_340px] flex-col gap-1.5">
              <h2 className="text-[21px] text-ink">{f.title}</h2>
              <p className="whitespace-pre-line text-base [overflow-wrap:anywhere]">{f.note}</p>
              {f.done ? (
                <span className="flex items-center gap-1.5 text-[15px] [overflow-wrap:anywhere]">
                  <Check className="size-4 shrink-0" aria-hidden /> Changed{f.files ? `: ${f.files}` : ""}
                </span>
              ) : null}
            </div>
            <span className="flex flex-wrap items-center gap-3">
              {f.key === "company" ? (
                <ButtonLink href="/onboarding/company" variant={f.done ? "outline" : "primary"}>
                  Change the details
                </ButtonLink>
              ) : f.key === FSSAI_FILE ? (
                <>
                  {c.hasFssai ? <FixUpload kind={f.key} title={f.title} done={f.done} /> : null}
                  <ButtonLink href="/onboarding/fssai" variant="outline">
                    {c.hasFssai ? "Change the number" : "Change the answer"}
                  </ButtonLink>
                </>
              ) : (
                <FixUpload kind={f.key} title={f.title} done={f.done} />
              )}
            </span>
          </LeafCard>
        ))}
        {ready ? <SendAgain /> : null}

        <LeafCard tone="white" className="p-5 sm:p-7">
          <h2 className="text-[21px] text-ocean">What you sent</h2>
          <ul>
            {setup.items.map((i) => {
              const state = approved || i.check?.result === "GOOD" ? "good" : i.check?.result === "FIX" ? "fix" : "with-us";
              return (
                <li key={i.key} className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-ink/[0.08] py-3.5">
                  <span className="min-w-0 flex-[1_1_180px]">
                    <b className="block text-base">{i.title}</b>
                    <span className="text-sm text-ink/75 [overflow-wrap:anywhere]">{i.detail}</span>
                  </span>
                  <span className={cn("whitespace-nowrap rounded-pill px-3 py-0.5 text-[13px]", { good: "bg-mint", fix: "bg-strawberry", "with-us": "bg-orange" }[state])}>
                    {{ good: "Looks good", fix: "Needs a fix", "with-us": "With SnoBite" }[state]}
                  </span>
                </li>
              );
            })}
          </ul>
          <p className="mt-3.5 text-sm text-ink/75">
            Something changed?{" "}
            <a href={whatsappLink(`Hi, something changed in the details of ${c.companyName}.`)} target="_blank" rel="noreferrer" className="text-ocean underline underline-offset-[3px]">
              Message us on WhatsApp
            </a>
          </p>
        </LeafCard>
      </main>
      <WhatsAppButton text={`Hi! I have a question about the partner account of ${c.companyName}.`} />
      <SlimFooter />
    </div>
  );
}

function fixList({ items, missing }: SetupData): Fix[] {
  const asked = items
    .filter((i) => i.check?.result === "FIX")
    .map((i) => ({ key: i.key, title: i.title, note: i.check?.note ? `“${i.check.note}”` : "Please check this and send it again.", done: i.check?.fixedAt != null, files: i.files.map((f) => f.fileName).join(", ") }));
  // A change can bring up something new, like a PAN card once there is no GSTIN.
  const needed = missing.filter((m) => !asked.some((a) => a.key === m.item)).map((m) => ({ key: m.item, title: m.text, note: "We need this too now.", done: false, files: "" }));
  return [...asked.map((a) => (missing.some((m) => m.item === a.key) ? { ...a, done: false } : a)), ...needed];
}

function Stage({ tone, title, text }: { tone: "done" | "now" | "fix" | "off"; title: string; text: ReactNode }) {
  const dot = { done: "bg-leaf text-white", now: "bg-orange", fix: "bg-strawberry", off: "border-2 border-ink/25" }[tone];
  return (
    <li className="flex gap-3">
      <span className={cn("grid size-8 shrink-0 place-items-center rounded-full", dot)} aria-hidden>
        {tone === "done" ? <Check className="size-[18px]" /> : tone === "now" ? <Clock className="size-[18px]" /> : tone === "fix" ? <Pencil className="size-4" /> : null}
      </span>
      <span>
        <b className="block text-base">{title}</b>
        <span className="text-sm text-ink/75">{text}</span>
      </span>
    </li>
  );
}
