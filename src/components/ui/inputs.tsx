"use client";

import type { ComponentProps, ReactNode } from "react";
import { useFieldError } from "@/components/ui/form-errors";
import { cn } from "@/lib/cn";
import { INDIAN_STATES } from "@/lib/states";
import { stateName } from "@/lib/validate";

/** The look of a box: the same pill everywhere, with a red edge when something is wrong. */
export const box = (error: unknown, className?: string) =>
  cn(
    "min-h-[45px] rounded-field border bg-white px-[15px] text-base tracking-[0.4px] text-ink outline-none focus:shadow-focus disabled:bg-ink/5",
    error ? "border-danger" : "border-ink",
    className,
  );

/** Compact pill input for dense admin forms. Inside a checked form it shows its own message below. */
export function Input({ className, error: given, ...props }: ComponentProps<"input"> & { error?: string }) {
  const { error, mark, aria, message } = useFieldError(props.name, given);
  return (
    <>
      <input className={box(error, className)} {...mark} {...aria} {...props} />
      {message}
    </>
  );
}

export function Select({ className, error: given, ...props }: ComponentProps<"select"> & { error?: string }) {
  const { error, mark, aria, message } = useFieldError(props.name, given);
  return (
    <>
      <select className={box(error, cn("select-chevron pr-11", className))} {...mark} {...aria} {...props} />
      {message}
    </>
  );
}

/** The state of an address. A name from before there was a list is put right where it can be. */
export function StateSelect({ value, defaultValue, ...props }: Omit<ComponentProps<typeof Select>, "children" | "value" | "defaultValue"> & { value?: string; defaultValue?: string }) {
  const known = (name: string) => stateName(name) ?? "";
  return (
    <Select {...props} {...(value === undefined ? { defaultValue: known(defaultValue ?? "") } : { value: known(value) })}>
      <option value="">Choose a state</option>
      {INDIAN_STATES.map((s) => (
        <option key={s}>{s}</option>
      ))}
    </Select>
  );
}

export function Textarea({ className, error: given, ...props }: ComponentProps<"textarea"> & { error?: string }) {
  const { error, mark, aria, message } = useFieldError(props.name, given);
  return (
    <>
      <textarea className={box(error, cn("min-h-[100px] py-3", className))} {...mark} {...aria} {...props} />
      {message}
    </>
  );
}

export function Label({ text, children, className }: { text: string; children: ReactNode; className?: string }) {
  return (
    <label className={cn("flex min-w-0 flex-col gap-1", className)}>
      <span className="px-1 text-[13px] tracking-[0.4px] text-ink">{text}</span>
      {children}
    </label>
  );
}

/** A box without a label of its own, in a row or a grid. It keeps its message below it. */
export function FieldBox({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cn("flex min-w-0 flex-col gap-1", className)}>{children}</span>;
}

/** A button or tick in a row of labelled boxes. It stays level with them when one shows a message below. */
export function Beside({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col gap-1", className)}>
      <span aria-hidden className="text-[13px] tracking-[0.4px]">
        &nbsp;
      </span>
      <div className="flex min-h-[45px] items-center gap-3">{children}</div>
    </div>
  );
}
