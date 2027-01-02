"use client";

import { X } from "lucide-react";
import { useState } from "react";
import { useFieldError } from "@/components/ui/form-errors";
import { cn } from "@/lib/cn";
import { formatPhone, isEmail, phoneDigits, phoneError } from "@/lib/validate";

const split = (text: string) =>
  text
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

const same = (v: string) => v;
const plain = { type: "text", wrong: () => null, keep: same, show: same, clean: same, full: () => null };
/**
 * What goes in the list: how it is checked before it becomes a chip, and how it
 * is kept and shown. `clean` and `full` are for the box itself: which characters
 * it takes, and what it says when there is no room for more.
 */
const KINDS: Record<"text" | "email" | "phone", { type: string; wrong: (v: string) => string | null; keep: (v: string) => string; show: (v: string) => string; clean: (v: string) => string; full: (v: string) => string | null }> = {
  text: plain,
  email: { ...plain, type: "email", wrong: (v) => (isEmail(v) ? null : "isn’t a full email address, like name@company.com"), keep: (v) => v.toLowerCase() },
  phone: {
    type: "tel",
    wrong: (v) => (phoneError(v) ? "isn’t a mobile number with 10 digits" : null),
    keep: phoneDigits,
    show: formatPhone,
    clean: (v) => v.replace(/[^\d\s,+().-]/g, ""),
    full: (v) => (split(v).some((p) => phoneDigits(p).length > 10) ? "A mobile number has only 10 digits" : null),
  },
};

/**
 * A list edited as chips: type and press Enter (or comma) to add, click × to
 * remove. Posts the list comma separated under `name`, like the old text box.
 * Something that can't be added stays in the box and is posted too, so that the
 * form says what is wrong instead of leaving it out.
 */
export function ChipsInput({
  name,
  defaultValue = "",
  placeholder,
  kind = "text",
  "aria-label": ariaLabel,
}: {
  name: string;
  defaultValue?: string;
  placeholder?: string;
  kind?: keyof typeof KINDS;
  "aria-label"?: string;
}) {
  const { type, wrong, keep, show, clean, full } = KINDS[kind];
  const [items, setItems] = useState(() => split(defaultValue).map((v) => (wrong(v) ? v : keep(v))));
  const [draft, setDraft] = useState("");
  const [refused, setRefused] = useState<string>();
  const { error, mark, aria, message } = useFieldError(name, refused);

  const add = () => {
    const parts = split(draft);
    const good = parts.filter((p) => !wrong(p)).map(keep);
    const bad = parts.filter((p) => wrong(p));
    if (good.length) setItems((prev) => [...new Set([...prev, ...good])]);
    setDraft(bad.join(", "));
    setRefused(bad.length ? `${bad[0]} ${wrong(bad[0])}` : undefined);
  };

  return (
    <>
      <div {...mark} className={cn("flex min-h-[45px] flex-wrap items-center gap-2 rounded-field border bg-white px-3 py-2 focus-within:shadow-focus", error ? "border-danger" : "border-ink")}>
        <input type="hidden" name={name} value={[...items, ...split(draft)].join(", ")} />
        {items.map((item) => (
          <span key={item} className="flex items-center gap-1 rounded-pill bg-mint px-3 py-0.5 text-sm">
            {show(item)}
            <button type="button" onClick={() => setItems((prev) => prev.filter((p) => p !== item))} aria-label={`Remove ${show(item)}`} className="grid size-5 place-items-center rounded-full hover:bg-white">
              <X className="size-3" aria-hidden />
            </button>
          </span>
        ))}
        <input
          type={type}
          value={draft}
          aria-label={ariaLabel}
          placeholder={items.length ? "Add another" : placeholder}
          onChange={(e) => {
            const next = clean(e.target.value);
            const noRoom = next.length > draft.length ? full(next) : null;
            if (!noRoom) setDraft(next);
            setRefused(noRoom ?? undefined);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === ",") {
              e.preventDefault();
              add();
            } else if (e.key === "Backspace" && !draft && items.length) {
              setItems((prev) => prev.slice(0, -1));
            }
          }}
          onBlur={add}
          className="min-w-40 flex-1 bg-transparent px-1 text-base outline-none focus-visible:shadow-none"
          {...aria}
        />
      </div>
      {message}
    </>
  );
}
