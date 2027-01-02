"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { uploadArtworkVersion } from "@/app/portal/orders/actions";
import { SaveError, useSave } from "@/components/admin/save-form";
import type { UploadedFile } from "@/lib/upload-client";
import { ArtworkPicker, type PouchShape } from "./artwork-picker";
import { DEFAULT_PLACEMENT, type BackDetails, type Placement } from "./pouch-mockup";

export function ReuploadArtwork({ orderItemId, pouch, back }: { orderItemId: string; pouch: PouchShape; back: BackDetails }) {
  const [file, setFile] = useState<UploadedFile | null>(null);
  const [placement, setPlacement] = useState<Placement>(DEFAULT_PLACEMENT);
  const { save, error, pending } = useSave();
  const router = useRouter();

  return (
    <div className="flex flex-col gap-4">
      <ArtworkPicker
        pouch={pouch}
        back={back}
        value={file}
        placement={placement}
        onChange={(f, p) => {
          setFile(f);
          setPlacement(p);
        }}
      />
      {error ? <SaveError>{error}</SaveError> : null}
      <button
        type="button"
        disabled={!file || pending}
        onClick={() =>
          save(() => uploadArtworkVersion({ orderItemId, artwork: file, placement }), {
            saved: () => {
              setFile(null);
              router.refresh();
            },
          })
        }
        className="w-fit rounded-pill border-2 border-leaf bg-leaf px-6 py-2.5 text-white transition-shadow duration-100 hover:shadow-[0_0_0_1px_var(--color-leaf)] disabled:opacity-50"
      >
        {pending ? "Sending…" : "Send this artwork for review"}
      </button>
    </div>
  );
}
