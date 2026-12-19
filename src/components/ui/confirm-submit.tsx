"use client";

import { useState, type ReactNode } from "react";
import { buttonClasses } from "@/components/ui/button";
import { cn } from "@/lib/cn";

/**
 * A submit button that asks once before it acts: the first click turns it into
 * "Yes, …" and "Keep". Use it inside the form whose action it should run.
 */
export function ConfirmSubmit({
  children,
  question,
  confirmLabel,
  className,
  variant = "ghost",
  danger = true,
  plain = false,
  name,
  value,
  "aria-label": ariaLabel,
}: {
  children: ReactNode;
  question?: string;
  confirmLabel: string;
  className?: string;
  variant?: "ghost" | "outline";
  danger?: boolean;
  /** Trigger keeps only `className` (for small icon buttons). */
  plain?: boolean;
  name?: string;
  value?: string;
  "aria-label"?: string;
}) {
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <button type="button" aria-label={ariaLabel} onClick={() => setAsking(true)} className={plain ? className : cn(buttonClasses(variant, "sm"), danger && "text-danger!", className)}>
        {children}
      </button>
    );
  }
  return (
    <span className="inline-flex flex-wrap items-center gap-2" role="group" aria-label={question ?? confirmLabel}>
      {question ? <span className="text-sm">{question}</span> : null}
      <button type="submit" name={name} value={value} autoFocus className={buttonClasses("primary", "sm", danger ? "border-danger! bg-danger! hover:shadow-none!" : undefined)}>
        {confirmLabel}
      </button>
      <button type="button" onClick={() => setAsking(false)} className={buttonClasses("outline", "sm")}>
        Keep
      </button>
    </span>
  );
}
