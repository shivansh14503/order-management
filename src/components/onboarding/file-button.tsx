"use client";

import { Upload } from "lucide-react";
import { useRef, useState, useTransition } from "react";
import { attachDocument } from "@/app/onboarding/actions";
import { Button } from "@/components/ui/button";
import { UPLOAD_TYPES, uploadFile } from "@/lib/upload-client";

/** Uploads a file and attaches it to the partner. `attach` runs it for a file that was dropped. */
export function useAttach(kind: string) {
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const attach = (file: File) =>
    start(async () => {
      setError(null);
      try {
        const res = await attachDocument(kind, await uploadFile(file));
        if (res?.error) setError(res.error);
      } catch (e) {
        setError((e as Error).message);
      }
    });
  return { attach, busy, error, setError };
}

export function FileButton({
  label,
  accessibleLabel,
  busy,
  onFile,
  variant = "outline",
  size = "sm",
  icon = true,
}: {
  label: string;
  /** Says which file the button is for, to screen readers. */
  accessibleLabel: string;
  busy: boolean;
  onFile: (file: File) => void;
  variant?: "primary" | "outline";
  size?: "sm" | "md";
  icon?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <Button type="button" variant={variant} size={size} disabled={busy} aria-label={accessibleLabel} onClick={() => input.current?.click()} className={size === "sm" ? "min-h-11" : undefined}>
        {icon ? <Upload className="size-4" aria-hidden /> : null}
        {busy ? "Uploading…" : label}
      </Button>
      <input
        ref={input}
        type="file"
        accept={UPLOAD_TYPES}
        tabIndex={-1}
        aria-hidden
        className="sr-only"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onFile(f);
          e.target.value = "";
        }}
      />
    </>
  );
}

export const fileHref = (key: string) => `/api/files/${key}`;
