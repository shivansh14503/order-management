"use client";

import { X } from "lucide-react";
import { useState } from "react";

/**
 * A list edited as chips: type and press Enter (or comma) to add, click × to
 * remove. Posts the list comma separated under `name`, like the old text box.
 */
export function ChipsInput({
  name,
  defaultValue = "",
  placeholder,
  type = "text",
  "aria-label": ariaLabel,
}: {
  name: string;
  defaultValue?: string;
  placeholder?: string;
  type?: "text" | "email" | "tel";
  "aria-label"?: string;
}) {
  const [items, setItems] = useState(() =>
    defaultValue
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
  );
  const [draft, setDraft] = useState("");
  const add = () => {
    const parts = draft
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length) setItems((prev) => [...prev, ...parts.filter((p) => !prev.includes(p))]);
    setDraft("");
  };

  return (
    <div className="flex min-h-[45px] flex-wrap items-center gap-2 rounded-field border border-ink bg-white px-3 py-2 focus-within:shadow-focus">
      <input type="hidden" name={name} value={items.join(", ")} />
      {items.map((item) => (
        <span key={item} className="flex items-center gap-1 rounded-pill bg-mint px-3 py-0.5 text-sm">
          {item}
          <button type="button" onClick={() => setItems((prev) => prev.filter((p) => p !== item))} aria-label={`Remove ${item}`} className="grid size-5 place-items-center rounded-full hover:bg-white">
            <X className="size-3" aria-hidden />
          </button>
        </span>
      ))}
      <input
        type={type}
        value={draft}
        aria-label={ariaLabel}
        placeholder={items.length ? "Add another" : placeholder}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === ",") {
            e.preventDefault();
            add();
          } else if (e.key === "Backspace" && !draft && items.length) {
            setItems((prev) => prev.slice(0, -1));
          }
        }}
        onBlur={add}
        className="min-w-40 flex-1 bg-transparent px-1 text-base outline-none"
      />
    </div>
  );
}
