import { Snowflake } from "@/components/brand/snowflake";
import { cn } from "@/lib/cn";

/** The product's photo, or the snowflake mark when it has none. */
export function ProductPhoto({ src, name, className }: { src: string | null | undefined; name: string; className?: string }) {
  if (!src) return <Snowflake className={cn("size-14 text-leaf-deep/70", className)} />;
  // Plain <img>: photos can be bundled files or an admin's https link from any host.
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={name} loading="lazy" decoding="async" className={cn("object-contain", className)} />;
}
