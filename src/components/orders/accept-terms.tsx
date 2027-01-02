"use client";

import { FieldError } from "@/components/ui/form-errors";

/** The tick for the order terms. `missing`: someone tried to order without it. */
export function AcceptTerms({ terms, accepted, missing, onChange }: { terms: string; accepted: boolean; missing: boolean; onChange: (accepted: boolean) => void }) {
  const wrong = missing && !accepted;
  return (
    <div className="flex flex-col gap-1">
      <label className="flex items-start gap-3 text-sm">
        <input
          type="checkbox"
          checked={accepted}
          onChange={(e) => onChange(e.target.checked)}
          aria-invalid={wrong || undefined}
          aria-describedby={wrong ? "terms-missing" : undefined}
          className="mt-1 size-4 shrink-0 accent-leaf"
        />
        <span>{terms}</span>
      </label>
      {wrong ? <FieldError id="terms-missing">Tick the box to accept the order terms</FieldError> : null}
    </div>
  );
}
