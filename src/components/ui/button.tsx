import Link from "next/link";
import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

type Variant = "primary" | "outline" | "on-color" | "ghost";
type Size = "md" | "sm";

const base =
  "inline-flex items-center justify-center gap-2 rounded-pill border-2 font-sans tracking-[1px] transition-colors duration-300 disabled:cursor-not-allowed disabled:opacity-60";

const variants: Record<Variant, string> = {
  // Filled green; hover fills with ocean, as on snobite.in.
  primary: "border-leaf bg-leaf text-white hover:border-ocean hover:bg-ocean",
  // Outline in ocean blue for secondary actions.
  outline: "border-ocean bg-transparent text-ocean hover:bg-ocean hover:text-white",
  // White outline for use on green or blue panels (text in caps there).
  "on-color": "border-white bg-transparent uppercase text-white hover:bg-white hover:text-leaf-deep",
  ghost: "border-transparent bg-transparent text-ocean hover:bg-mint-soft",
};

const sizes: Record<Size, string> = {
  md: "min-h-[45px] px-[30px] text-[15px]",
  sm: "min-h-[36px] px-5 text-sm",
};

export function buttonClasses(variant: Variant = "primary", size: Size = "md", className?: string) {
  return cn(base, variants[variant], sizes[size], className);
}

export function Button({
  variant = "primary",
  size = "md",
  className,
  ...props
}: ComponentProps<"button"> & { variant?: Variant; size?: Size }) {
  return <button className={buttonClasses(variant, size, className)} {...props} />;
}

export function ButtonLink({
  variant = "primary",
  size = "md",
  className,
  ...props
}: ComponentProps<typeof Link> & { variant?: Variant; size?: Size }) {
  return <Link className={buttonClasses(variant, size, cn("no-underline", className))} {...props} />;
}
