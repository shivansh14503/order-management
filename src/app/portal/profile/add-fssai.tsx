"use client";

import { useState, useTransition, type FormEvent } from "react";
import { addFssaiLater } from "@/app/onboarding/actions";
import { FileButton } from "@/components/onboarding/file-button";
import { GoodNote } from "@/components/onboarding/fields";
import { FssaiFields } from "@/components/onboarding/fssai-fields";
import { FormError } from "@/components/site/form-error";
import { Button } from "@/components/ui/button";
import { FSSAI_LENGTH } from "@/lib/onboarding";
import { uploadFile, type UploadedFile } from "@/lib/upload-client";

/** For a partner who said "not yet" while setting up. */
export function AddFssai() {
  const [v, setV] = useState({ number: "", validUntil: "" });
  const [file, setFile] = useState<UploadedFile | null>(null);
  const [errors, setErrors] = useState<Partial<Record<"number" | "validUntil" | "certificate", string>>>({});
  const [error, setError] = useState<string>();
  const [uploading, startUpload] = useTransition();
  const [saving, startSave] = useTransition();

  const submit = (e: FormEvent) => {
    e.preventDefault();
    startSave(async () => {
      setError(undefined);
      const res = await addFssaiLater(v, file);
      if ("error" in res) setError(res.error);
      else if ("errors" in res) setErrors(res.errors);
    });
  };

  return (
    <form onSubmit={submit} noValidate className="mt-2 flex flex-col gap-4">
      <p className="text-[15px]">Add your number and certificate. The number has to be printed on every pouch.</p>
      <FssaiFields
        number={v.number}
        validUntil={v.validUntil}
        errors={errors}
        onChange={(patch) => {
          setV({ ...v, ...patch });
          setErrors({});
        }}
        certificate={file ? <GoodNote>{file.name}</GoodNote> : null}
        button={
          <FileButton
            label={file ? "Replace" : "Choose file"}
            accessibleLabel={`${file ? "Replace the" : "Choose the"} FSSAI certificate`}
            icon={!file}
            busy={uploading}
            onFile={(f) =>
              startUpload(async () => {
                setErrors({});
                try {
                  setFile(await uploadFile(f));
                } catch (err) {
                  setErrors({ certificate: (err as Error).message });
                }
              })
            }
          />
        }
      />
      <FormError>{error}</FormError>
      <Button type="submit" className="w-fit" disabled={saving || uploading || v.number.length !== FSSAI_LENGTH || !file}>
        {saving ? "Saving…" : "Save FSSAI number"}
      </Button>
    </form>
  );
}
