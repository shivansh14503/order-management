import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

const field =
  "min-h-[45px] rounded-field border border-ink bg-white px-[15px] text-base tracking-[0.4px] text-ink outline-none focus:shadow-focus disabled:bg-ink/5";

/** Compact pill input for dense admin forms. */
export function Input({ className, ...props }: ComponentProps<"input">) {
  return <input className={cn(field, className)} {...props} />;
}

export function Select({ className, ...props }: ComponentProps<"select">) {
  return <select className={cn(field, "select-chevron pr-11", className)} {...props} />;
}

export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return <textarea className={cn(field, "min-h-[100px] py-3", className)} {...props} />;
}

export function Label({ text, children, className }: { text: string; children: React.ReactNode; className?: string }) {
  return (
    <label className={cn("flex min-w-0 flex-col gap-1", className)}>
      <span className="px-1 text-[13px] tracking-[0.4px] text-ink">{text}</span>
      {children}
    </label>
  );
}

/** Today's date in India time, for date inputs. */
export function todayIST(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
}
