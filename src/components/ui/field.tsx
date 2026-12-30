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
          "flex min-h-[47px] flex-col justify-center rounded-field border bg-white px-5 pb-1 pt-[5px] focus-within:shadow-focus",
          error ? "border-danger" : "border-ink",
        )}
      >
        <span className="text-[10px] leading-[12px] tracking-[1px] text-muted">{label}</span>
        <input
          id={inputId}
          aria-invalid={error ? true : undefined}
          aria-describedby={errorId}
          className="bg-transparent text-base leading-6 tracking-[0.4px] text-ink outline-none placeholder:text-ink/40 focus-visible:shadow-none"
          {...props}
        />
      </label>
      {error ? (
        <p id={errorId} className="mt-1 px-5 text-sm text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
