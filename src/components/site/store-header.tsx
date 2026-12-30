import type { ReactNode } from "react";
import { Wordmark } from "@/components/brand/wordmark";
import { storeLinks } from "@/lib/links";

/** The snobite.in header, so partners feel they never left the store. */
export function StoreHeader({ right }: { right?: ReactNode }) {
  return (
    <header className="bg-mint">
      <div className="mx-auto flex min-h-[90px] max-w-[1200px] items-center justify-between gap-6 px-[15px] md:min-h-[110px] md:px-[50px]">
        <Wordmark href="/" />
        <nav aria-label="SnoBite store" className="hidden gap-6 md:flex">
          {storeLinks.map((l) => (
            <a key={l.label} href={l.href} className="text-[17.5px] leading-[22.75px] text-ocean no-underline underline-offset-[3px] hover:underline">
              {l.label}
            </a>
          ))}
          <span className="text-[17.5px] leading-[22.75px] font-bold text-ocean underline underline-offset-[3px]">Custom Label</span>
        </nav>
        <div className="flex items-center gap-4">{right}</div>
      </div>
    </header>
  );
}
