import Link from "next/link";
import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

type Variant = "primary" | "outline" | "on-color" | "ghost";
type Size = "md" | "sm";

const base =
  "inline-flex items-center justify-center gap-2 rounded-button border-2 font-sans leading-[18px] tracking-[1px] disabled:cursor-not-allowed disabled:opacity-50";

const variants: Record<Variant, string> = {
  // Filled green. On snobite.in the hover only thickens the ring from 2px to 3px.
  primary: "border-leaf bg-leaf text-white transition-shadow duration-100 hover:shadow-[0_0_0_1px_var(--color-leaf)]",
  // Outline in ocean blue for secondary actions; hover fills blue over 300ms.
  outline: "border-ocean bg-white text-ocean transition-colors duration-300 ease-linear hover:bg-ocean hover:text-white",
  // White outline for green or blue panels (text in caps there). Hover fills white and the
  // text takes the panel colour: set --panel on the panel when it is not green.
  "on-color":
    "border-white bg-transparent uppercase text-white transition-colors duration-300 ease-linear hover:bg-white hover:text-[color:var(--panel,var(--color-leaf))]",
  ghost: "border-transparent bg-transparent text-ocean transition-colors duration-300 hover:bg-ocean/[0.04]",
};

const sizes: Record<Size, string> = {
  md: "min-h-[49px] min-w-[124px] px-[30px] text-[15px]",
  sm: "min-h-[36px] px-5 text-[14px]",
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
