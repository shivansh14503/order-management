import { Check } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/** A label above a field, with its error or a hint below. Spread `fieldProps(id, error)` on the field itself. */
export function Field({ id, label, optional, error, note, className, children }: { id: string; label: string; optional?: boolean; error?: string; note?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-1", className)}>
      <label htmlFor={id} className="px-1 text-sm">
        {label}
        {optional ? <span className="text-ink/65"> (optional)</span> : null}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="px-1 text-sm text-danger">
          {error}
        </p>
      ) : (
        note
      )}
    </div>
  );
}

export const fieldProps = (id: string, error?: string) => ({
  id,
  "aria-invalid": error ? true : undefined,
  "aria-describedby": error ? `${id}-error` : undefined,
  className: cn("w-full min-w-0", error && "border-danger"),
});

export function GoodNote({ children }: { children: ReactNode }) {
  return (
    <span className="flex items-center gap-1.5 px-1 text-sm text-leaf-deep">
      <Check className="size-4 shrink-0" aria-hidden />
      {children}
    </span>
  );
}

export const HintNote = ({ children }: { children: ReactNode }) => <span className="px-1 text-sm text-ink/75">{children}</span>;

/** A yes/no question as two big leaf cards. */
export function Choice<T extends string>({ name, labelledBy, value, options, onChange }: { name: string; labelledBy: string; value: T; options: { value: T; title: string; text: string }[]; onChange: (value: T) => void }) {
  return (
    <div role="radiogroup" aria-labelledby={labelledBy} className="grid gap-3 sm:grid-cols-2">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <label
            key={o.value}
            className={cn("leaf flex cursor-pointer items-start gap-3 px-5 py-[18px] focus-within:shadow-focus", on ? "bg-mint-soft ring-2 ring-inset ring-leaf" : "bg-white ring-1 ring-inset ring-ink/30")}
          >
            <input type="radio" name={name} value={o.value} checked={on} onChange={() => onChange(o.value)} className="sr-only" />
            <span aria-hidden className={cn("mt-px grid size-6 shrink-0 place-items-center rounded-full", on ? "bg-leaf text-white" : "bg-white text-transparent ring-1 ring-inset ring-ink/50")}>
              <Check className="size-3.5" />
            </span>
            <span>
              <b className="block text-[17px]">{o.title}</b>
              <span className="text-sm text-ink/75">{o.text}</span>
            </span>
          </label>
        );
      })}
    </div>
  );
}
