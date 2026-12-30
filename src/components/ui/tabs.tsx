import Link from "next/link";
import { cn } from "@/lib/cn";

/** Pill tab bar driven by links (works without client JS). */
export function TabLinks({ tabs, active }: { tabs: { key: string; label: string; href: string }[]; active: string }) {
  return (
    <nav className="flex flex-wrap gap-1 rounded-pill border border-mint-strong/40 bg-mint/60 p-1" aria-label="Sections">
      {tabs.map((t) => (
        <Link
          key={t.key}
          href={t.href}
          aria-current={t.key === active ? "page" : undefined}
          className={cn(
            "rounded-pill px-4 py-2 text-[15px] no-underline",
            t.key === active ? "bg-leaf-deep text-white" : "text-ink hover:bg-white/70",
          )}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
