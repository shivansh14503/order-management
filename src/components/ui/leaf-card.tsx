import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

type Tone = "mint" | "white" | "pineapple" | "mango" | "orange" | "strawberry" | "kiwi";

const tones: Record<Tone, string> = {
  mint: "bg-mint",
  white: "bg-white border border-mint",
  pineapple: "bg-pineapple",
  mango: "bg-mango",
  orange: "bg-orange",
  strawberry: "bg-strawberry",
  kiwi: "bg-kiwi",
};

/** The signature card shape (radius 30px 10px 30px). Use for every card and tile. */
export function LeafCard({
  tone = "mint",
  className,
  ...props
}: ComponentProps<"div"> & { tone?: Tone }) {
  return <div className={cn("leaf min-w-0 p-6", tones[tone], className)} {...props} />;
}

export function CardTitle({ className, ...props }: ComponentProps<"h3">) {
  return <h3 className={cn("text-[21px] text-ocean", className)} {...props} />;
}
