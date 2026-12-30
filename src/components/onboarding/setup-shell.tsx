import Link from "next/link";
import { ArrowLeft, Check, MessageCircle } from "lucide-react";
import type { ReactNode } from "react";
import { Snowflake } from "@/components/brand/snowflake";
import { Wordmark } from "@/components/brand/wordmark";
import { cn } from "@/lib/cn";
import { whatsappLink } from "@/lib/links";
import { SETUP_STEPS, type SetupStep } from "@/lib/onboarding";
import { AutosaveProvider } from "./autosave";

/** The frame around the four steps: header, stepper, the step itself and a side column. */
export function SetupShell({ step, reached, fixing = false, checkFirst, side, children }: { step: SetupStep; reached: number; fixing?: boolean; checkFirst: boolean; side: ReactNode; children: ReactNode }) {
  const at = SETUP_STEPS.findIndex((s) => s.slug === step);
  return (
    <div className="flex min-h-screen flex-col bg-mint-soft">
      <AutosaveProvider
        header={
          <>
            <Wordmark href="/onboarding" tagline={false} badge="Partner" />
            <a
              href={whatsappLink("Hi! I need help setting up my SnoBite partner account.")}
              target="_blank"
              rel="noreferrer"
              aria-label="Need help? WhatsApp us"
              className="ml-auto inline-flex min-h-11 items-center gap-2 text-[15px] text-ocean no-underline underline-offset-[3px] hover:underline"
            >
              <MessageCircle className="size-[18px]" aria-hidden />
              <span className="hidden sm:inline">Need help? WhatsApp us</span>
            </a>
          </>
        }
      >
        <main className="mx-auto flex w-full max-w-[1200px] flex-1 flex-col gap-6 px-[15px] pb-14 pt-8 md:px-[50px]">
          {fixing ? (
            <Link href="/onboarding/status" className="inline-flex min-h-11 items-center gap-1.5 self-start text-[15px] text-ocean no-underline hover:underline">
              <ArrowLeft className="size-4" aria-hidden /> Back without saving
            </Link>
          ) : (
            <>
              <div>
                <h1 className="text-[27px] text-leaf">Let’s Get You Started…</h1>
                <p className={cn("mt-1 text-base text-ink/75", step !== "company" && "hidden md:block")}>
                  Tell us about your company. {checkFirst ? "We check your details, then open your portal for ordering." : "Your portal opens as soon as you send your details."}
                </p>
              </div>
              <Stepper at={at} reached={reached} />
            </>
          )}
          <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
            <section className="flex min-w-0 flex-col gap-5">{children}</section>
            <aside className="flex min-w-0 flex-col gap-4">{side}</aside>
          </div>
        </main>
      </AutosaveProvider>
      <SlimFooter />
    </div>
  );
}

function Stepper({ at, reached }: { at: number; reached: number }) {
  return (
    <>
      <ol aria-label="Steps" className="hidden grid-cols-4 gap-2 md:grid">
        {SETUP_STEPS.map((s, i) => {
          const done = i !== at && i + 1 < reached;
          const open = i !== at && i + 1 <= reached;
          const className = cn(
            "flex min-h-11 items-center gap-2 rounded-pill border px-4 text-[15px] no-underline",
            i === at ? "border-leaf bg-leaf text-white" : done ? "border-leaf bg-mint text-leaf-deep" : "border-ink/15 bg-white text-ink/70",
          );
          const inner = (
            <>
              <span className={cn("grid size-6 shrink-0 place-items-center rounded-full text-[13px]", i === at ? "bg-white text-ink" : done ? "bg-leaf text-white" : "bg-ink/10")}>
                {done ? <Check className="size-3.5" aria-label="Done" /> : i + 1}
              </span>
              {s.label}
            </>
          );
          return (
            <li key={s.slug} aria-current={i === at ? "step" : undefined}>
              {open ? (
                <Link href={`/onboarding/${s.slug}`} className={className}>
                  {inner}
                </Link>
              ) : (
                <span className={className}>{inner}</span>
              )}
            </li>
          );
        })}
      </ol>
      <div className="flex flex-col gap-2 md:hidden">
        <span className="text-[15px]">
          <b>Step {at + 1} of 4</b> · {SETUP_STEPS[at].label}
        </span>
        <StepBars done={at + 1} />
      </div>
    </>
  );
}

export function StepBars({ done, className }: { done: number; className?: string }) {
  return (
    <span aria-hidden className={cn("flex gap-1.5", className)}>
      {SETUP_STEPS.map((s, i) => (
        <span key={s.slug} className={cn("h-1.5 flex-1 rounded-full", i < done ? "bg-leaf" : "bg-ink/[0.12]")} />
      ))}
    </span>
  );
}

export function SlimFooter() {
  return (
    <footer className="mt-auto bg-mint">
      <div className="mx-auto flex max-w-[1200px] flex-wrap justify-between gap-2 px-[15px] py-4 text-sm md:px-[50px]">
        <span>© {new Date().getFullYear()} SnoBite. All rights reserved.</span>
        <span className="tracking-[1.3px] text-leaf-deep">EAT QUICK • EAT FIT</span>
      </div>
    </footer>
  );
}

export function SideCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="leaf flex flex-col gap-3 bg-mint p-6 text-[15px]">
      <h2 className="text-[21px] text-ocean">{title}</h2>
      {children}
    </div>
  );
}

export function SideList({ items }: { items: { title: string; text: string }[] }) {
  return (
    <ul className="flex flex-col gap-3.5">
      {items.map((i) => (
        <li key={i.title} className="flex gap-3">
          <Snowflake className="mt-0.5 size-[22px] shrink-0" />
          <span>
            <b className="block">{i.title}</b>
            <span className="text-ink/75">{i.text}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
