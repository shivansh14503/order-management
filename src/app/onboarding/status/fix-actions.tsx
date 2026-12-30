"use client";

import { useState, useTransition } from "react";
import { FileButton, useAttach } from "@/components/onboarding/file-button";
import { FormError } from "@/components/site/form-error";
import { Button } from "@/components/ui/button";
import { sendDetails } from "../actions";

export function FixUpload({ kind, title, done }: { kind: string; title: string; done: boolean }) {
  const { attach, busy, error } = useAttach(kind);
  return (
    <span className="flex flex-col gap-1">
      <FileButton
        label={done ? "Replace it" : "Upload a new file"}
        accessibleLabel={`${done ? "Replace" : "Upload"} the file for ${title}`}
        variant={done ? "outline" : "primary"}
        size="md"
        busy={busy}
        onFile={attach}
      />
      {error ? (
        <span role="alert" className="text-sm text-danger">
          {error}
        </span>
      ) : null}
    </span>
  );
}

export function SendAgain() {
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-wrap items-center gap-4">
      <Button
        type="button"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const res = await sendDetails(true);
            setError(res?.error);
          })
        }
      >
        {pending ? "Sending…" : "Send again"}
      </Button>
      <FormError>{error}</FormError>
    </div>
  );
}
