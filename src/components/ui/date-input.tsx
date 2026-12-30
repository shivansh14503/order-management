"use client";

import { CalendarDays } from "lucide-react";
import { useRef, useState } from "react";
import { cn } from "@/lib/cn";

const toDisplay = (iso: string) => (/^\d{4}-\d{2}-\d{2}$/.test(iso) ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : "");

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
 * The form still receives yyyy-mm-dd under `name`, like a native date input.
 */
export function DateInput({
  name,
  defaultValue = "",
  required,
  className,
  "aria-label": ariaLabel,
  id,
  onValueChange,
}: {
  id?: string;
  /** Called with yyyy-mm-dd, or "" while the text isn't a full date. */
  onValueChange?: (iso: string) => void;
  name: string;
  defaultValue?: string;
  required?: boolean;
  className?: string;
  "aria-label"?: string;
}) {
  const [iso, setIso] = useState(defaultValue);
  const [text, setText] = useState(toDisplay(defaultValue));
  const picker = useRef<HTMLInputElement>(null);

  return (
    <span className={cn("relative inline-flex w-44 items-center", className)}>
      <input
        id={id}
        type="text"
        inputMode="numeric"
        placeholder="dd/mm/yyyy"
        aria-label={ariaLabel}
        required={required}
        value={text}
        onChange={(e) => {
          const next = e.target.value;
          setText(next);
          const parsed = toIso(next);
          setIso(parsed);
          onValueChange?.(parsed);
          e.target.setCustomValidity(next && !parsed ? "Use dd/mm/yyyy, like 19/12/2026" : "");
        }}
        className="min-h-[45px] w-full rounded-field border border-ink bg-white py-0 pl-[15px] pr-11 text-base tracking-[0.4px] text-ink outline-none focus:shadow-focus"
      />
      <input type="hidden" name={name} value={iso} />
      <input
        ref={picker}
        type="date"
        tabIndex={-1}
        aria-hidden
        value={iso}
        onChange={(e) => {
          setIso(e.target.value);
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
  );
}
