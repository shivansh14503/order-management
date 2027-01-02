import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

export function Table({ className, ...props }: ComponentProps<"table">) {
  return (
    // relative: a header only screen readers get, in a column further right, must not widen the page.
    <div className="relative overflow-x-auto">
      <table className={cn("w-full border-collapse text-left text-[15px]", className)} {...props} />
    </div>
  );
}

export function Th({ className, ...props }: ComponentProps<"th">) {
  return <th className={cn("border-b border-ink/10 px-3 py-3 text-xs font-normal uppercase tracking-[1px] text-ink/70", className)} {...props} />;
}

export function Td({ className, ...props }: ComponentProps<"td">) {
  return <td className={cn("border-b border-ink/5 px-3 py-3 align-middle", className)} {...props} />;
}
