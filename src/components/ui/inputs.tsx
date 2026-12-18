import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

const field =
  "min-h-[40px] rounded-field border-[1.5px] border-ink/70 bg-white px-4 text-[15px] text-ink outline-none focus:shadow-focus disabled:bg-ink/5";

/** Compact pill input for dense admin forms. */
export function Input({ className, ...props }: ComponentProps<"input">) {
  return <input className={cn(field, className)} {...props} />;
}

export function Select({ className, ...props }: ComponentProps<"select">) {
  return <select className={cn(field, "pr-8", className)} {...props} />;
}

export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return <textarea className={cn(field, "min-h-[96px] rounded-[20px] py-2", className)} {...props} />;
}

export function Label({ text, children, className }: { text: string; children: React.ReactNode; className?: string }) {
  return (
    <label className={cn("flex flex-col gap-1", className)}>
      <span className="px-1 text-xs uppercase tracking-[1px] text-ink/70">{text}</span>
      {children}
    </label>
  );
}

/** Today's date in India time, for date inputs. */
export function todayIST(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
}
