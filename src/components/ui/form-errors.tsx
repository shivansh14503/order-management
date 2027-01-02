"use client";

import { createContext, useContext, useId, type ReactNode } from "react";
import type { FieldErrors } from "@/lib/form-checks";

/** What is wrong in the form around a field, by field name. Filled in by SaveForm and the other checked forms. */
const Errors = createContext<FieldErrors>({});

export function FormErrors({ value, children }: { value: FieldErrors; children: ReactNode }) {
  return <Errors value={value}>{children}</Errors>;
}

export function FieldError({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <span id={id} className="block max-w-sm px-1 text-sm leading-snug text-danger [overflow-wrap:anywhere]">
      {children}
    </span>
  );
}

/**
 * The message for a field and what its box needs to show it. `given` is for
 * forms that hold their own messages. `mark` names the field for the form, which
 * goes to the first box that is wrong.
 */
export function useFieldError(name: string | undefined, given?: string) {
  const errors = useContext(Errors);
  const id = useId();
  const error = given ?? (name ? errors[name] : undefined);
  return {
    error,
    mark: { "data-field": name },
    aria: error ? { "aria-invalid": true as const, "aria-describedby": id } : {},
    message: error ? <FieldError id={id}>{error}</FieldError> : null,
  };
}

/** The message of something that isn't one box, like a list of ticks. Put it where it should show. */
export function ErrorFor({ name }: { name: string }) {
  const { mark, message } = useFieldError(name);
  return (
    <span {...mark} tabIndex={-1} className="outline-none empty:hidden focus-visible:shadow-none">
      {message}
    </span>
  );
}
