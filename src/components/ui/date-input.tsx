"use client";

import { CalendarDays } from "lucide-react";
import { useRef, useState } from "react";
import { useFieldError } from "@/components/ui/form-errors";
import { box } from "@/components/ui/inputs";
import { cn } from "@/lib/cn";

/** Text that isn't a full date yet is shown as it was typed. */
const toDisplay = (iso: string) => (/^\d{4}-\d{2}-\d{2}$/.test(iso) ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : iso);

function toIso(text: string): string {
  const m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(text.trim());
  if (!m) return "";
  const [d, mo, y] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d) return "";
  return `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/**
 * Date field that always reads dd/mm/yyyy, whatever the browser's language.
 * The form receives yyyy-mm-dd under `name`, like a native date input. A date
 * that isn't finished or doesn't exist arrives as it was typed, so that the
 * form's check can say so instead of taking it for an empty box.
 */
export function DateInput({
  name,
  defaultValue = "",
  required,
  className,
  "aria-label": ariaLabel,
  id,
  error: given,
  onValueChange,
}: {
  id?: string;
  /** Called with yyyy-mm-dd, or with the text while it isn't a full date. */
  onValueChange?: (value: string) => void;
  name: string;
  defaultValue?: string;
  required?: boolean;
  className?: string;
  error?: string;
  "aria-label"?: string;
}) {
  const [text, setText] = useState(toDisplay(defaultValue));
  const picker = useRef<HTMLInputElement>(null);
  const { error, mark, aria, message } = useFieldError(name, given);
  const iso = toIso(text);

  return (
    <>
      <span {...mark} className={cn("relative inline-flex w-44 items-center", className)}>
        <input
          id={id}
          type="text"
          inputMode="numeric"
          placeholder="dd/mm/yyyy"
          maxLength={12}
          aria-label={ariaLabel}
          required={required}
          value={text}
          onChange={(e) => {
            const next = e.target.value;
            setText(next);
            onValueChange?.(toIso(next) || next);
          }}
          className={box(error, "w-full py-0 pr-11!")}
          {...aria}
        />
        <input type="hidden" name={name} value={iso || text} />
        <input
          ref={picker}
          type="date"
          tabIndex={-1}
          aria-hidden
          value={iso}
          onChange={(e) => {
            setText(toDisplay(e.target.value));
            onValueChange?.(e.target.value);
          }}
          className="pointer-events-none absolute bottom-0 right-3 size-px opacity-0"
        />
        <button
          type="button"
          aria-label="Pick a date"
          onClick={() => picker.current?.showPicker?.()}
          className="absolute right-2 grid size-8 place-items-center rounded-full text-ocean hover:bg-mint"
        >
          <CalendarDays className="size-4" aria-hidden />
        </button>
      </span>
      {message}
    </>
  );
}
