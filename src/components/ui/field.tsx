import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

/** Pill input with its label inside the border, as on the store's forms. */
export function TextField({
  label,
  error,
  className,
  id,
  ...props
}: ComponentProps<"input"> & { label: string; error?: string }) {
  const inputId = id ?? props.name;
  const errorId = error ? `${inputId}-error` : undefined;
  return (
    <div className={className}>
      <label
        htmlFor={inputId}
        className={cn(
          "flex flex-col rounded-field border-[1.5px] bg-white px-6 py-2 focus-within:shadow-focus",
          error ? "border-danger" : "border-ink",
        )}
      >
        <span className="text-[11px] uppercase tracking-[1px] text-muted">{label}</span>
        <input
          id={inputId}
          aria-invalid={error ? true : undefined}
          aria-describedby={errorId}
          className="bg-transparent text-base text-ink outline-none placeholder:text-ink/40 focus-visible:shadow-none"
          {...props}
        />
      </label>
      {error ? (
        <p id={errorId} className="mt-1 px-6 text-sm text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
