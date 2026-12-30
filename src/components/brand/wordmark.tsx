import Link from "next/link";
import { cn } from "@/lib/cn";

/**
 * Text wordmark in the store's colours. The real logo file stays out of the
 * repo until the brand assets are cleared for it; swap it in here then.
 */
export function Wordmark({
  href = "/",
  tagline = true,
  badge,
  className,
}: {
  href?: string;
  tagline?: boolean;
  badge?: string;
  className?: string;
}) {
  return (
    <Link href={href} className={cn("inline-flex items-center gap-3 no-underline", className)}>
      <span className="flex flex-col items-start leading-none">
        <span className="font-display text-[30px] font-bold tracking-normal">
          <span className="text-ocean-logo">Sno</span>
          <span className="text-leaf">Bite</span>
        </span>
        {tagline ? (
          <span className="mt-1 rounded-sm bg-leaf px-2 py-0.5 text-[9px] font-bold tracking-[1.5px] text-white">
            EAT QUICK • EAT FIT
          </span>
        ) : null}
      </span>
      {badge ? (
        <span className="rounded-pill border border-ink/60 bg-white px-2.5 py-0.5 font-display text-xs text-ink">
          {badge}
        </span>
      ) : null}
    </Link>
  );
}
