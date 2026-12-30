"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useAutosave } from "@/components/onboarding/autosave";
import { Choice } from "@/components/onboarding/fields";
import { FileButton, useAttach } from "@/components/onboarding/file-button";
import { FssaiFields } from "@/components/onboarding/fssai-fields";
import { FormError } from "@/components/site/form-error";
import { Button, ButtonLink } from "@/components/ui/button";
import { LeafCard } from "@/components/ui/leaf-card";
import { FSSAI_FILE, FSSAI_LENGTH, type FssaiValues, type PartnerSetup } from "@/lib/onboarding";
import { FileName, type StoredFile } from "../documents/documents-form";
import { saveFssai } from "../actions";

const LATER: Record<PartnerSetup["noFssai"], string> = {
  hold: "You can finish setting up and place an order. We start packing once you add your FSSAI number, because it has to be printed on every pouch.",
  block: "You can finish setting up now. Ordering opens once you add your FSSAI number, because it has to be printed on every pouch.",
  free: "You can finish setting up and place an order. Add your FSSAI number when you have it, because it has to be printed on every pouch.",
};

export function FssaiForm({ initial, file, rule, fixing }: { initial: FssaiValues; file: StoredFile | null; rule: PartnerSetup["noFssai"]; fixing: boolean }) {
  const [v, setV] = useState(initial);
  const [errors, setErrors] = useState<Partial<Record<"number" | "validUntil" | "certificate", string>>>({});
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const settle = useAutosave("fssai", v);
  const certificate = useAttach(FSSAI_FILE);

  const has = v.hasFssai !== "no";
  const blocked = !has ? null : v.number.length !== FSSAI_LENGTH ? `Enter all ${FSSAI_LENGTH} digits to continue` : !file ? "Attach the certificate to continue" : null;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (pending || blocked) return;
    settle();
    start(async () => {
      setError(undefined);
      const res = await saveFssai(v);
      if (!res) return;
      if ("error" in res) setError(res.error);
      else setErrors(res.errors);
    });
  };

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      <LeafCard tone="white" className="flex flex-col gap-5 p-5 sm:p-7">
        <div>
          <h2 className="text-[25px] text-leaf">{fixing ? "FSSAI" : "3. FSSAI"}</h2>
          <p id="fssai-question" className="mt-1.5 text-[17px]">
            Does your company have an FSSAI licence or registration?
          </p>
        </div>
        <Choice
          name="hasFssai"
          labelledBy="fssai-question"
          value={has ? "yes" : "no"}
          onChange={(hasFssai) => setV({ ...v, hasFssai })}
          options={[
            { value: "yes", title: "Yes", text: "Add the number and certificate" },
            { value: "no", title: "No, not yet", text: "You can add it later" },
          ]}
        />
        {has ? (
          <FssaiFields
            number={v.number}
            validUntil={v.validUntil}
            errors={{ ...errors, ...(certificate.error ? { certificate: certificate.error } : {}) }}
            onChange={(patch) => {
              setV({ ...v, ...patch });
              setErrors({});
            }}
            certificate={file ? <FileName file={file} /> : null}
            button={
              <FileButton label={file ? "Replace" : "Choose file"} accessibleLabel={`${file ? "Replace the" : "Choose the"} FSSAI certificate`} icon={!file} busy={certificate.busy} onFile={certificate.attach} />
            }
          />
        ) : (
          <div className="leaf flex flex-col gap-2.5 bg-pineapple px-6 py-[22px] text-[15px]">
            <h3 className="text-[21px] text-ocean">That’s fine, carry on</h3>
            <p>{LATER[rule]}</p>
            <p>
              <a href="https://foscos.fssai.gov.in/" target="_blank" rel="noreferrer" className="text-ocean underline underline-offset-[3px]">
                Apply on FoSCoS, the FSSAI website
              </a>
            </p>
          </div>
        )}
      </LeafCard>
      <FormError>{error}</FormError>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending || certificate.busy || blocked !== null}>
          {pending ? "Saving…" : fixing ? "Save the fix" : "Save and continue"}
        </Button>
        {fixing ? null : (
          <ButtonLink href="/onboarding/documents" variant="outline">
            Back
          </ButtonLink>
        )}
        {blocked ? (
          <span role="status" className="text-[15px]">
            {blocked}
          </span>
        ) : null}
      </div>
    </form>
  );
}
