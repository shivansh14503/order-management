import { Snowflake } from "@/components/brand/snowflake";
import { cn } from "@/lib/cn";

/**
 * A product's photo, always square and cropped the same way, everywhere in the
 * portal. Products without a photo yet show a plain placeholder.
 */
export function ProductPhoto({ src, name, className }: { src: string | null | undefined; name: string; className?: string }) {
  const box = cn("aspect-square shrink-0 overflow-hidden rounded-[14px]", className);
  if (!src) {
    return (
      <span className={cn(box, "grid place-items-center bg-mint")} role="img" aria-label={name ? `${name}: no photo yet` : "No photo yet"}>
        <Snowflake className="size-1/3 text-leaf-deep/50" />
      </span>
    );
  }
  // Plain <img>: photos are already resized to 800 × 800 on upload.
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={name} loading="lazy" decoding="async" className={cn(box, "bg-white object-cover")} />;
}

/** The fruit card partners pick from: photo, name, then whatever the page adds. */
export function ProductCardBody({ src, name, children }: { src: string | null | undefined; name: string; children?: React.ReactNode }) {
  return (
    <>
      <ProductPhoto src={src} name="" className="w-full" />
      <span className="font-display text-xl text-ocean">{name}</span>
      {children}
    </>
  );
}

export const productCardClass = "leaf flex w-full flex-col items-center gap-1 border border-ink/10 bg-white p-3 text-center text-ink no-underline transition-transform hover:-translate-y-0.5";
