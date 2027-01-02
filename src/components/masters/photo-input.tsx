"use client";

import { ImageUp } from "lucide-react";
import { useEffect, useState } from "react";
import { useFieldError } from "@/components/ui/form-errors";
import { cn } from "@/lib/cn";
import { photoError } from "@/lib/validate";

export const PHOTO_ACCEPT = "image/jpeg,image/png,image/webp";

/**
 * File picker for a photo (JPG, PNG or WebP, up to 4 MB). Calls onPreview with a
 * local URL so the page can show the photo before it is saved.
 */
export function PhotoInput({
  name = "image",
  label,
  required,
  onPreview,
  className,
}: {
  name?: string;
  label: string;
  required?: boolean;
  onPreview?: (url: string | null) => void;
  className?: string;
}) {
  const { error, mark, aria, message } = useFieldError(name);
  const [file, setFile] = useState<string | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => () => (url ? URL.revokeObjectURL(url) : undefined), [url]);

  return (
    <label className={cn("flex min-w-0 flex-col gap-1", className)}>
      <span className="px-1 text-[13px] tracking-[0.4px] text-ink">{label}</span>
      <span className={cn("flex min-h-[45px] cursor-pointer items-center gap-2 rounded-field border border-dashed px-[15px] text-sm focus-within:shadow-focus", error ? "border-danger" : "border-ink")}>
        <ImageUp className="size-4 shrink-0 text-ocean" aria-hidden />
        <span className={file ? "truncate" : "min-w-0 py-2"}>{file ?? "Choose a JPG, PNG or WebP (max 4 MB)"}</span>
        <input
          type="file"
          name={name}
          accept={PHOTO_ACCEPT}
          required={required}
          className="sr-only"
          {...mark}
          {...aria}
          onChange={(e) => {
            const f = e.target.files?.[0] ?? null;
            setFile(f?.name ?? null);
            const next = f && !photoError(f) ? URL.createObjectURL(f) : null;
            setUrl(next);
            onPreview?.(next);
          }}
        />
      </span>
      {message}
    </label>
  );
}
