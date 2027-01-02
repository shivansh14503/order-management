"use client";

import { FileText } from "lucide-react";
import type { ReactNode } from "react";
import { DateInput } from "@/components/ui/date-input";
import { ErrorFor } from "@/components/ui/form-errors";
import { CodeInput } from "@/components/ui/limited-input";
import { fssaiKind } from "@/lib/onboarding";
import { FSSAI_LENGTH, fssaiError } from "@/lib/validate";
import { Field, fieldProps, GoodNote, HintNote } from "./fields";

/** FSSAI number, date and certificate box. Used in the setup and on the profile, inside FormErrors. */
export function FssaiFields({
  number,
  validUntil,
  onChange,
  certificate,
  button,
}: {
  number: string;
  validUntil: string;
  onChange: (patch: { number?: string; validUntil?: string }) => void;
  /** The attached file's name, if there is one. */
  certificate: ReactNode;
  button: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-4">
      <div className="grid items-start gap-4 sm:grid-cols-2">
        <Field
          id="number"
          label="FSSAI number"
          note={
            fssaiError(number) ? (
              <HintNote>
                {number.length} of {FSSAI_LENGTH} digits
              </HintNote>
            ) : (
              <GoodNote>
                {FSSAI_LENGTH} digits, a {fssaiKind(number).toLowerCase()}
              </GoodNote>
            )
          }
        >
          <CodeInput kind="fssai" {...fieldProps("number")} value={number} placeholder={`${FSSAI_LENGTH} digits`} onValueChange={(number) => onChange({ number })} />
        </Field>
        <Field id="validUntil" label="Valid until" optional note={<HintNote>Only if your certificate shows a date</HintNote>}>
          <DateInput {...fieldProps("validUntil")} defaultValue={validUntil} onValueChange={(validUntil) => onChange({ validUntil })} />
        </Field>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-field border-2 border-dashed border-ocean/50 px-6 py-5">
        <FileText className="size-[30px] shrink-0 text-ocean" aria-hidden />
        <div className="min-w-0 flex-[1_1_200px]">
          <b>FSSAI certificate</b>
          {certificate ?? <span className="block text-sm text-ink/75">PDF, or a clear photo in JPG or PNG</span>}
          <ErrorFor name="certificate" />
        </div>
        {button}
      </div>
    </div>
  );
}

/** The messages to show, with the one about the file: it comes and goes with the upload, not with typing. */
export function withFile(errors: Record<string, string>, file: unknown, uploadError: string | null): Record<string, string> {
  const { certificate: noFile, ...others } = errors;
  const certificate = uploadError ?? (file ? null : noFile);
  return certificate ? { ...others, certificate } : others;
}
