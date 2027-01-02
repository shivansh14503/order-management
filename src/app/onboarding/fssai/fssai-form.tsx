"use client";

import { useState, type FormEvent } from "react";
import { useHeldChecks, useSave } from "@/components/admin/save-form";
import { useAutosave } from "@/components/onboarding/autosave";
import { Choice } from "@/components/onboarding/fields";
import { FileButton, useAttach } from "@/components/onboarding/file-button";
import { FssaiFields, withFile } from "@/components/onboarding/fssai-fields";
import { FormError } from "@/components/site/form-error";
import { Button, ButtonLink } from "@/components/ui/button";
import { FormErrors } from "@/components/ui/form-errors";
import { LeafCard } from "@/components/ui/leaf-card";
import { wrong } from "@/lib/field-checks";
import { checkFssai, FSSAI_FILE, type FssaiValues, type PartnerSetup } from "@/lib/onboarding";
import { FileName, type StoredFile } from "../documents/documents-form";
import { saveFssai } from "../actions";

const LATER: Record<PartnerSetup["noFssai"], string> = {
  hold: "You can finish setting up and place an order. We start packing once you add your FSSAI number, because it has to be printed on every pouch.",
  block: "You can finish setting up now. Ordering opens once you add your FSSAI number, because it has to be printed on every pouch.",
  free: "You can finish setting up and place an order. Add your FSSAI number when you have it, because it has to be printed on every pouch.",
};

export function FssaiForm({ initial, file, rule, fixing }: { initial: FssaiValues; file: StoredFile | null; rule: PartnerSetup["noFssai"]; fixing: boolean }) {
  const [v, setV] = useState(initial);
  const has = v.hasFssai !== "no";
  const checks = useHeldChecks(v, (values) => ({ ...wrong(checkFssai(values)), ...(values.hasFssai === "no" || file ? {} : { certificate: "Attach the certificate" }) }));
  const { save, error, pending } = useSave();
  const settle = useAutosave("fssai", v);
  const certificate = useAttach(FSSAI_FILE);

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    if (pending || !checks.passes(form)) return;
    settle();
    // When it works, the page moves on by itself.
    save(() => saveFssai(v), { wrong: (found) => checks.fromServer(form, found) });
  };

  return (
    <form method="post" onSubmit={submit} {...checks.handlers} noValidate className="flex flex-col gap-5">
      <FormErrors value={withFile(checks.errors, file, certificate.error)}>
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
              onChange={(patch) => setV((was) => ({ ...was, ...patch }))}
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
      </FormErrors>
      <FormError>{error}</FormError>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending || certificate.busy}>
          {pending ? "Saving…" : fixing ? "Save the fix" : "Save and continue"}
        </Button>
        {fixing ? null : (
          <ButtonLink href="/onboarding/documents" variant="outline">
            Back
          </ButtonLink>
        )}
      </div>
    </form>
  );
}
