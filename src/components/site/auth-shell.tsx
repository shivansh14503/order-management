import type { ReactNode } from "react";
import { StoreFooter } from "@/components/site/store-footer";
import { StoreHeader } from "@/components/site/store-header";

/** Logging in, signing up and choosing a password: a green panel beside a white card. */
export function AuthShell({ badge, title, intro, panel, children }: { badge: string; title: string; intro: ReactNode; panel: ReactNode; children: ReactNode }) {
  return (
    <>
      <StoreHeader />
      <main className="mx-auto grid w-full max-w-[1200px] flex-1 items-center gap-10 px-[15px] py-12 lg:grid-cols-2 md:px-[50px]">
        {/* On a phone the form comes first. */}
        <section className="leaf order-2 flex flex-col gap-6 bg-leaf p-6 text-white sm:p-10 lg:order-1">
          <span className="w-fit rounded-pill bg-white px-3 py-1 text-xs tracking-[1.3px] text-leaf-deep">{badge}</span>
          <h1 className="font-banner text-[32px] leading-[1.08] tracking-normal uppercase text-white sm:text-[40px]">{title}</h1>
          <p className="max-w-md text-[17.5px]">{intro}</p>
          {panel}
        </section>
        <section className="order-1 mx-auto w-full max-w-md rounded-[30px] border border-ink/10 bg-white p-6 shadow-[0_10px_40px_rgb(0_0_0/0.06)] sm:p-10 lg:order-2">
          {children}
        </section>
      </main>
      <StoreFooter />
    </>
  );
}

export function AuthTitle({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="mb-8 text-center">
      <h2 className="text-[24px] text-leaf md:text-[27px]">{title}</h2>
      <p className="mt-2 text-[15px] text-ink/80">{children}</p>
    </div>
  );
}

/** The numbered steps on the green panel. */
export function PanelSteps({ steps }: { steps: { title: string; text: string }[] }) {
  return (
    <ol className="flex flex-col gap-[18px] text-base leading-[1.45]">
      {steps.map((s, i) => (
        <li key={s.title} className="flex gap-3.5">
          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-white font-bold text-leaf-deep" aria-hidden>
            {i + 1}
          </span>
          <span>
            <b className="block">{s.title}</b>
            {s.text}
          </span>
        </li>
      ))}
    </ol>
  );
}
