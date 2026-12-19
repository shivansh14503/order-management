import type { ReactNode } from "react";
import { Wordmark } from "@/components/brand/wordmark";
import { storeLinks } from "@/lib/links";

/** The snobite.in header, so partners feel they never left the store. */
export function StoreHeader({ right }: { right?: ReactNode }) {
  return (
    <header className="bg-mint">
      <div className="mx-auto flex min-h-[96px] max-w-[1200px] items-center justify-between gap-6 px-6 lg:px-10">
        <Wordmark href="/" />
        <nav aria-label="SnoBite store" className="hidden gap-8 md:flex">
          {storeLinks.map((l) => (
            <a key={l.label} href={l.href} className="text-[17px] text-ocean no-underline hover:underline">
              {l.label}
            </a>
          ))}
          <span className="text-[17px] text-ocean underline underline-offset-4">Custom Label</span>
        </nav>
        <div className="flex items-center gap-4">{right}</div>
      </div>
    </header>
  );
}
