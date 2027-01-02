"use client";

import { useFieldError } from "@/components/ui/form-errors";
import { box } from "@/components/ui/inputs";

/** One cell of the table of fill weights: a small box with its unit, and its message below. */
export function GramsCell({ name, defaultValue = "", "aria-label": label }: { name: string; defaultValue?: string; "aria-label": string }) {
  const { error, mark, aria, message } = useFieldError(name);
  return (
    <span className="inline-flex max-w-36 flex-col items-center gap-1">
      <span className="flex items-center gap-1">
        <input name={name} defaultValue={defaultValue} inputMode="numeric" aria-label={label} className={box(error, "w-20 text-center")} {...mark} {...aria} />g
      </span>
      {message}
    </span>
  );
}
