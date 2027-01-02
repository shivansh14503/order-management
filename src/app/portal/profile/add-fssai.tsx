"use client";

import { useState, useTransition, type FormEvent } from "react";
import { addFssaiLater } from "@/app/onboarding/actions";
import { useHeldChecks, useSave } from "@/components/admin/save-form";
import { FileButton } from "@/components/onboarding/file-button";
import { GoodNote } from "@/components/onboarding/fields";
import { FssaiFields, withFile } from "@/components/onboarding/fssai-fields";
import { FormError } from "@/components/site/form-error";
import { Button } from "@/components/ui/button";
import { FormErrors } from "@/components/ui/form-errors";
import { wrong } from "@/lib/field-checks";
import { checkFssai } from "@/lib/onboarding";
import { uploadFile, type UploadedFile } from "@/lib/upload-client";

/** For a partner who said "not yet" while setting up. */
export function AddFssai() {
  const [v, setV] = useState({ number: "", validUntil: "" });
  const [file, setFile] = useState<UploadedFile | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [uploading, startUpload] = useTransition();
  const checks = useHeldChecks(v, (values) => ({ ...wrong(checkFssai({ ...values, hasFssai: "yes" })), ...(file ? {} : { certificate: "Attach the certificate" }) }));
  const { save, error, pending } = useSave();

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    if (!checks.passes(form)) return;
    // Once the number is saved, the page shows it in place of this form.
    save(() => addFssaiLater(v, file), { wrong: (found) => checks.fromServer(form, found) });
  };

  return (
    <form method="post" onSubmit={submit} {...checks.handlers} noValidate className="mt-2 flex flex-col gap-4">
      <p className="text-[15px]">Add your number and certificate. The number has to be printed on every pouch.</p>
      <FormErrors value={withFile(checks.errors, file, fileError)}>
        <FssaiFields
          number={v.number}
          validUntil={v.validUntil}
          onChange={(patch) => setV((was) => ({ ...was, ...patch }))}
          certificate={file ? <GoodNote>{file.name}</GoodNote> : null}
          button={
            <FileButton
              label={file ? "Replace" : "Choose file"}
              accessibleLabel={`${file ? "Replace the" : "Choose the"} FSSAI certificate`}
              icon={!file}
              busy={uploading}
              onFile={(f) =>
                startUpload(async () => {
                  setFileError(null);
                  try {
                    setFile(await uploadFile(f));
                  } catch (err) {
                    setFileError((err as Error).message);
                  }
                })
              }
            />
          }
        />
      </FormErrors>
      <FormError>{error}</FormError>
      <Button type="submit" className="w-fit" disabled={pending || uploading}>
        {pending ? "Saving…" : "Save FSSAI number"}
      </Button>
    </form>
  );
}
