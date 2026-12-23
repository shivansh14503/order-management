"use client";

import { FileText } from "lucide-react";
import type { ReactNode } from "react";
import { DateInput } from "@/components/ui/date-input";
import { Input } from "@/components/ui/inputs";
import { cleanDigits, FSSAI_LENGTH, fssaiKind } from "@/lib/onboarding";
import { Field, fieldProps, GoodNote, HintNote } from "./fields";

/** FSSAI number, date and certificate box. Used in the setup and on the profile. */
export function FssaiFields({
  number,
  validUntil,
  errors,
  onChange,
  certificate,
  button,
}: {
  number: string;
  validUntil: string;
  errors: Partial<Record<"number" | "validUntil" | "certificate", string>>;
  onChange: (patch: { number?: string; validUntil?: string }) => void;
  /** The attached file's name, if there is one. */
  certificate: ReactNode;
  button: ReactNode;
}) {
  const full = number.length === FSSAI_LENGTH;
  return (
    <div className="flex flex-col gap-4">
      <div className="grid items-start gap-4 sm:grid-cols-2">
        <Field
          id="number"
          label="FSSAI number"
          error={errors.number}
          note={
            full ? (
              <GoodNote>
                {FSSAI_LENGTH} digits, {number[0] === "1" || number[0] === "2" ? `a ${fssaiKind(number).toLowerCase()}` : "thank you"}
              </GoodNote>
            ) : (
              <HintNote>
                {number.length} of {FSSAI_LENGTH} digits
              </HintNote>
            )
          }
        >
          <Input {...fieldProps("number", errors.number)} value={number} inputMode="numeric" autoComplete="off" placeholder={`${FSSAI_LENGTH} digits`} onChange={(e) => onChange({ number: cleanDigits(e.target.value, FSSAI_LENGTH) })} />
        </Field>
        <Field id="validUntil" label="Valid until" optional error={errors.validUntil} note={<HintNote>Only if your certificate shows a date</HintNote>}>
          <DateInput id="validUntil" name="validUntil" defaultValue={validUntil} onValueChange={(iso) => onChange({ validUntil: iso })} className="w-full" />
        </Field>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-field border-2 border-dashed border-ocean/50 px-6 py-5">
        <FileText className="size-[30px] shrink-0 text-ocean" aria-hidden />
        <div className="min-w-0 flex-[1_1_200px]">
          <b>FSSAI certificate</b>
          {certificate ?? <span className="block text-sm text-ink/75">PDF, or a clear photo in JPG or PNG</span>}
          {errors.certificate ? (
            <p role="alert" className="text-sm text-danger">
              {errors.certificate}
            </p>
          ) : null}
        </div>
        {button}
      </div>
    </div>
  );
}
