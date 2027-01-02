"use client";

import { useLayoutEffect, useState, type ChangeEvent, type ComponentProps } from "react";
import { useFieldError } from "@/components/ui/form-errors";
import { box } from "@/components/ui/inputs";
import { cn } from "@/lib/cn";
import { cleanCode, cleanDigits, phoneDigits, phoneInBox, typeLimited } from "@/lib/validate";

/** Either hold the text yourself (`value` and `onValueChange`), or give a `defaultValue` and read it from the form. */
type Held = { value?: string; defaultValue?: string; onValueChange?: (value: string) => void };
type Rule = { clean: (typed: string) => string; max: number; unit: "digits" | "characters"; /** Said when it is full, or when too much was pasted. */ full: string };

/**
 * A box that only takes the characters it is for, and no more of them than
 * there can be: letters don't go into a phone number, nor does an 11th digit.
 */
function useLimited({ value, defaultValue = "", onValueChange }: Held, { clean, max, unit, full }: Rule) {
  const [own, setOwn] = useState(defaultValue);
  const [note, setNote] = useState<string | null>(null);
  const text = value ?? own;
  // Where the cursor belongs when the box didn't take what was typed. It is a new object each time, so the box is drawn again even when its text stays the same.
  const [caret, setCaret] = useState<{ box: HTMLInputElement; at: number } | null>(null);
  useLayoutEffect(() => {
    if (caret && document.activeElement === caret.box) caret.box.setSelectionRange(caret.at, caret.at);
  }, [caret]);

  return {
    text,
    note,
    input: {
      value: text,
      onChange: (e: ChangeEvent<HTMLInputElement>) => {
        const el = e.target;
        const typed = clean(el.value);
        const next = typeLimited(text, typed, max);
        if (next !== el.value) {
          const before = clean(el.value.slice(0, el.selectionStart ?? undefined)).length;
          setCaret({ box: el, at: Math.max(0, before - Math.max(0, typed.length - next.length)) });
        }
        setNote(next === typed ? null : typed.length === max + 1 ? full : `That had ${typed.length} ${unit}, so it wasn’t added. ${full}`);
        setOwn(next);
        if (next !== text) onValueChange?.(next);
      },
      onBlur: () => setNote(null),
    },
  };
}

function Note({ children }: { children: string | null }) {
  return (
    <span role="status" className="block max-w-sm px-1 text-sm leading-snug text-ink/75 empty:hidden">
      {children}
    </span>
  );
}

type InputProps = Omit<ComponentProps<"input">, "value" | "defaultValue" | "onChange" | "type" | "maxLength"> & Held & { error?: string };

const PHONE: Rule = { clean: phoneDigits, max: 10, unit: "digits", full: "A mobile number has only 10 digits." };
const phoneBox = { type: "tel", inputMode: "numeric", autoComplete: "tel-national" } as const;

/** The text of a phone box: digits only, never more than 10. "+91" and a first 0 drop out. */
export function usePhoneBox(held: Held) {
  const { text, note, input } = useLimited({ ...held, defaultValue: phoneInBox(held.defaultValue ?? "") }, PHONE);
  return { text, note: <Note>{note}</Note>, input: { ...phoneBox, ...input } };
}

/** An Indian mobile number, with +91 in front. The form gets the 10 digits. */
export function PhoneInput({ value, defaultValue, onValueChange, className, error: given, disabled, ...props }: InputProps) {
  const { note, input } = usePhoneBox({ value: value === undefined ? undefined : phoneInBox(value), defaultValue, onValueChange });
  const { error, mark, aria, message } = useFieldError(props.name, given);
  return (
    <>
      <span className={cn("flex min-h-[45px] items-center rounded-field border focus-within:shadow-focus", error ? "border-danger" : "border-ink", disabled ? "bg-ink/5" : "bg-white", className)}>
        <span aria-hidden className="select-none pl-[15px] pr-2 text-base tracking-[0.4px] text-ink/70">
          +91
        </span>
        <input
          className="min-h-[43px] w-full min-w-0 flex-1 rounded-r-field bg-transparent pr-[15px] text-base tracking-[0.4px] text-ink outline-none focus-visible:shadow-none"
          disabled={disabled}
          {...mark}
          {...aria}
          {...props}
          {...input}
        />
      </span>
      {message ?? note}
    </>
  );
}

const digits = { clean: (v: string) => cleanDigits(v, 99), unit: "digits" } as const;
const numbers = { inputMode: "numeric", autoComplete: "off" } as const;
const characters = { clean: (v: string) => cleanCode(v, 99), unit: "characters" } as const;
const capitals = { autoCapitalize: "characters", autoComplete: "off", spellCheck: false } as const;
const CODES = {
  pin: { rule: { ...digits, max: 6, full: "A PIN code has only 6 digits." }, look: { ...numbers, autoComplete: "postal-code" } },
  fssai: { rule: { ...digits, max: 14, full: "An FSSAI number has only 14 digits." }, look: numbers },
  hsn: { rule: { ...digits, max: 8, full: "An HSN code has at most 8 digits." }, look: numbers },
  gstin: { rule: { ...characters, max: 15, full: "A GSTIN has only 15 characters." }, look: capitals },
  pan: { rule: { ...characters, max: 10, full: "A PAN has only 10 characters." }, look: capitals },
} satisfies Record<string, { rule: Rule; look: ComponentProps<"input"> }>;

/** A PIN code, GSTIN, PAN, FSSAI or HSN number: other characters don't go in, and capitals come by themselves. */
export function CodeInput({ kind, value, defaultValue, onValueChange, className, error: given, ...props }: InputProps & { kind: keyof typeof CODES }) {
  const { rule, look } = CODES[kind];
  const { note, input } = useLimited({ value, defaultValue: rule.clean(defaultValue ?? ""), onValueChange }, rule);
  const { error, mark, aria, message } = useFieldError(props.name, given);
  return (
    <>
      <input type="text" className={box(error, className)} {...look} {...mark} {...aria} {...props} {...input} />
      {message ?? <Note>{note}</Note>}
    </>
  );
}
