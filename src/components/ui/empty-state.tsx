import type { ReactNode } from "react";
import { Snowflake } from "@/components/brand/snowflake";

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 px-6 py-12 text-center">
      <Snowflake className="size-10" />
      <p className="font-display text-xl text-ocean">{title}</p>
      {children ? <div className="max-w-md text-[15px] text-ink/70">{children}</div> : null}
    </div>
  );
}
