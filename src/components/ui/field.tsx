"use client";

import type { ComponentProps, ReactNode } from "react";
import { FieldError, useFieldError } from "@/components/ui/form-errors";
import { usePhoneBox } from "@/components/ui/limited-input";
import { cn } from "@/lib/cn";

type Props = ComponentProps<"input"> & { label: string; error?: string };

/** Pill input with its label inside the border, as on the store's forms. */
export function TextField({ label, error: given, className, id, note, front, ...props }: Props & { note?: ReactNode; /** Shown before the text, like +91. */ front?: string }) {
  const inputId = id ?? props.name;
  const { error, mark } = useFieldError(props.name, given);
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
        <span className="flex text-base leading-6 tracking-[0.4px]">
          {front ? (
            <span aria-hidden className="select-none pr-2 text-ink/70">
              {front}
            </span>
          ) : null}
          <input
            id={inputId}
            aria-invalid={error ? true : undefined}
            aria-describedby={errorId}
            className="w-full min-w-0 flex-1 bg-transparent text-ink outline-none placeholder:text-ink/40 focus-visible:shadow-none"
            {...mark}
            {...props}
          />
        </span>
      </label>
      {error ? (
        <div className="mt-1 px-4">
          <FieldError id={errorId}>{error}</FieldError>
        </div>
      ) : note ? (
        <div className="mt-1 px-4">{note}</div>
      ) : null}
    </div>
  );
}

/** An Indian mobile number in the same look, with +91 in front. The form gets the 10 digits. */
export function PhoneField({ defaultValue, ...props }: Omit<Props, "value" | "defaultValue" | "onChange"> & { defaultValue?: string }) {
  const { note, input } = usePhoneBox({ defaultValue });
  return <TextField {...props} {...input} front="+91" note={note} />;
}
