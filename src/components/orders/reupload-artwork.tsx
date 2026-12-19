"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { uploadArtworkVersion } from "@/app/portal/orders/actions";
import { ArtworkPicker, type PouchShape, type UploadedFile } from "./artwork-picker";
import { DEFAULT_PLACEMENT, type Placement } from "./pouch-mockup";

export function ReuploadArtwork({ orderItemId, pouch, pastel, caption }: { orderItemId: string; pouch: PouchShape; pastel: string; caption: string }) {
  const [file, setFile] = useState<UploadedFile | null>(null);
  const [placement, setPlacement] = useState<Placement>(DEFAULT_PLACEMENT);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();

  return (
    <div className="flex flex-col gap-4">
      <ArtworkPicker
        pouch={pouch}
        pastel={pastel}
        caption={caption}
        value={file}
        placement={placement}
        onChange={(f, p) => {
          setFile(f);
          setPlacement(p);
        }}
      />
      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}
      <button
        type="button"
        disabled={!file || pending}
        onClick={() =>
          start(async () => {
            setError(null);
            const res = await uploadArtworkVersion({ orderItemId, artwork: file, placement });
            if (res?.error) setError(res.error);
            else {
              setFile(null);
              router.refresh();
            }
          })
        }
        className="w-fit rounded-pill border-2 border-leaf bg-leaf px-6 py-2.5 text-white transition-shadow duration-100 hover:shadow-[0_0_0_1px_var(--color-leaf)] disabled:opacity-50"
      >
        {pending ? "Sending…" : "Send this artwork for review"}
      </button>
    </div>
  );
}
