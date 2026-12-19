import Link from "next/link";
import type { ReactNode } from "react";
import { X } from "lucide-react";

/**
 * A panel that slides over the right side of the page. Opened and closed with
 * links (?add=1), so it needs no client code and the back button closes it.
 */
export function SidePanel({ title, closeHref, children }: { title: string; closeHref: string; children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-40 flex justify-end" role="dialog" aria-modal="true" aria-labelledby="side-panel-title">
      <Link href={closeHref} aria-label="Close" className="absolute inset-0 bg-ink/30" scroll={false} />
      <div className="relative flex h-full w-full max-w-2xl flex-col gap-4 overflow-y-auto bg-white p-6 shadow-2xl sm:rounded-l-[30px] lg:p-8">
        <div className="flex items-center justify-between gap-4">
          <h2 id="side-panel-title" className="text-[24px] text-leaf">
            {title}
          </h2>
          <Link href={closeHref} aria-label="Close" scroll={false} className="grid size-10 place-items-center rounded-full text-ocean hover:bg-mint">
            <X className="size-5" aria-hidden />
          </Link>
        </div>
        {children}
      </div>
    </div>
  );
}
