"use client";

import { Upload } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import { displayName } from "@/lib/sizes";
import { uploadFile, type UploadedFile } from "@/lib/upload-client";
import { DEFAULT_PLACEMENT, PouchBackMockup, PouchMockup, type BackDetails, type Placement } from "./pouch-mockup";

export type PouchShape = {
  widthIn: number;
  heightIn: number;
  zone: { x: number; y: number; w: number; h: number };
  labelCode: string;
  /** "2 × 4 in", or null when it isn't known for an older order. */
  labelSize: string | null;
  /** Photo of the empty pouch, if the admin uploaded one. */
  imageUrl?: string | null;
  back: { zone: { x: number; y: number; w: number; h: number }; imageUrl: string | null };
};

/** Upload a label, see both sides of the pouch and nudge the label inside its zone on the front. */
export function ArtworkPicker({
  pouch,
  back,
  value,
  placement,
  onChange,
  children,
}: {
  pouch: PouchShape;
  /** What is printed on the back. */
  back: BackDetails;
  value: UploadedFile | null;
  placement: Placement;
  onChange: (file: UploadedFile | null, placement: Placement) => void;
  /** Shown beside the upload box, under the back of the pouch. */
  children?: ReactNode;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  async function upload(file: File) {
    setError(null);
    setBusy(true);
    try {
      onChange(await uploadFile(file), DEFAULT_PLACEMENT);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const slider = (key: keyof Placement, label: string, min: number, max: number) => (
    <label className="flex flex-col gap-1 text-xs uppercase tracking-[1px] text-ink/70">
      {label}
      <input
        type="range"
        min={min}
        max={max}
        step={0.01}
        value={placement[key]}
        onChange={(e) => onChange(value, { ...placement, [key]: Number(e.target.value) })}
        className="accent-leaf"
      />
    </label>
  );

  return (
    <div className="grid gap-5 md:grid-cols-[1fr_1fr]">
      <PouchMockup
        widthIn={pouch.widthIn}
        heightIn={pouch.heightIn}
        zone={pouch.zone}
        pouchImageUrl={pouch.imageUrl}
        imageUrl={value ? `/api/files/${value.key}` : null}
        isPdf={value?.mime === "application/pdf"}
        placement={placement}
        caption={`Front, with your ${displayName(pouch.labelCode)} label`}
      />
      <PouchBackMockup widthIn={pouch.widthIn} heightIn={pouch.heightIn} back={pouch.back} details={back} caption="Back, with your MRP" />
      <div className="flex flex-col gap-4">
        <div
          className="flex flex-col items-center gap-3 rounded-field border-2 border-dashed border-ocean/50 bg-white p-6 text-center"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const f = e.dataTransfer.files?.[0];
            if (f) upload(f);
          }}
        >
          <Upload className="size-8 text-ocean" aria-hidden />
          <p className="text-[15px]">{value ? value.name : "Drop your label file here"}</p>
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
            <button
              type="button"
              onClick={() => input.current?.click()}
              disabled={busy}
              className="rounded-pill border-2 border-ocean px-5 py-2 text-sm text-ocean hover:bg-ocean hover:text-white disabled:opacity-60"
            >
              {busy ? "Uploading…" : value ? "Replace file" : "Choose file"}
            </button>
            {value && !busy ? (
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  onChange(null, DEFAULT_PLACEMENT);
                }}
                className="text-sm text-ocean underline"
              >
                Remove
              </button>
            ) : null}
          </div>
          <input
            ref={input}
            type="file"
            accept="image/png,image/jpeg,application/pdf"
            className="sr-only"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) upload(f);
              e.target.value = "";
            }}
          />
          {error ? (
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
          ) : null}
        </div>
        {value && value.mime !== "application/pdf" ? (
          <div className="grid grid-cols-3 gap-3">
            {slider("scale", "Size", 0.4, 1.2)}
            {slider("x", "Left / right", 0, 1)}
            {slider("y", "Up / down", 0, 1)}
          </div>
        ) : null}
      </div>
      <div className="flex flex-col gap-4">
        {children}
        <div className="rounded-field bg-mint-soft p-4 text-sm">
          <p className="font-display">Label spec</p>
          <ul className="mt-1 list-disc pl-5 text-ink/80">
            <li>{pouch.labelSize ? `Size ${pouch.labelSize} (${displayName(pouch.labelCode)} label)` : `Size of the ${displayName(pouch.labelCode)} label you ordered`}</li>
            <li>PNG, JPG or PDF, up to 20 MB. 300 DPI or more prints best.</li>
            <li>Keep text 3 mm inside the edges.</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
