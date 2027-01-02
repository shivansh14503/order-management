"use client";

import { useState, type FormEvent } from "react";
import { useHeldChecks, useSave } from "@/components/admin/save-form";
import { useAutosave } from "@/components/onboarding/autosave";
import { Choice, Field, fieldProps, GoodNote, HintNote } from "@/components/onboarding/fields";
import { FormError } from "@/components/site/form-error";
import { Button } from "@/components/ui/button";
import { FormErrors } from "@/components/ui/form-errors";
import { Input, Select, StateSelect, Textarea } from "@/components/ui/inputs";
import { LeafCard } from "@/components/ui/leaf-card";
import { CodeInput, PhoneInput } from "@/components/ui/limited-input";
import { wrong } from "@/lib/field-checks";
import { MAX_TEXT } from "@/lib/limits";
import { ADDRESS_MAX, BUSINESS_TYPES, checkCompany, type CompanyField, type CompanyValues } from "@/lib/onboarding";
import { GSTIN_EXAMPLE, gstinError, gstState, PAN_HELP, PAN_RE, panFromGstin } from "@/lib/validate";
import { saveCompany } from "../actions";

export function CompanyForm({ initial, fixing }: { initial: CompanyValues; fixing: boolean }) {
  const [v, setV] = useState(initial);
  const checks = useHeldChecks(v, (values) => wrong(checkCompany(values)));
  const { save, error, pending } = useSave();
  const settle = useAutosave("company", v);

  const set = (patch: Partial<CompanyValues>) => setV((was) => ({ ...was, ...patch }));
  const text = (k: CompanyField) => ({ ...fieldProps(k), value: v[k], onChange: (e: { target: { value: string } }) => set({ [k]: e.target.value }) });
  const held = (k: CompanyField) => ({ ...fieldProps(k), value: v[k], onValueChange: (value: string) => set({ [k]: value }) });

  const hasGstin = v.hasGstin !== "no";
  const same = v.shipSame !== "no";
  // Once every character is there, a typing mistake is said at once.
  const gstinProblem = v.gstin.length === 15 ? gstinError(v.gstin) : null;
  const gstOk = v.gstin.length === 15 && !gstinProblem;
  const panOk = PAN_RE.test(v.pan);
  const errors = {
    ...checks.errors,
    ...(hasGstin && gstinProblem ? { gstin: gstinProblem } : {}),
    ...(!hasGstin && v.pan.length === 10 && !panOk ? { pan: PAN_HELP } : {}),
  };

  const onGstin = (gstin: string) => {
    const state = gstState(gstin);
    // Fill in the state, unless they chose one that didn't come from the GSTIN.
    const fill = state && (!v.bill_state || v.bill_state === gstState(v.gstin));
    set(fill ? { gstin, bill_state: state } : { gstin });
  };

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    if (pending || !checks.passes(form)) return;
    settle();
    // When it works, the page moves on by itself.
    save(() => saveCompany(v), { wrong: (found) => checks.fromServer(form, found) });
  };

  const place = (prefix: "bill" | "ship") => {
    const k = (f: string) => `${prefix}_${f}` as CompanyField;
    return (
      <>
        <Field id={k("name")} label={prefix === "bill" ? "Name on the bill" : "Receiver name"} optional>
          <Input {...text(k("name"))} maxLength={MAX_TEXT.name} placeholder={prefix === "bill" ? "Company name if empty" : "Contact person if empty"} />
        </Field>
        <Field id={k("address")} label="Address">
          <Textarea {...text(k("address"))} rows={5} maxLength={ADDRESS_MAX} placeholder="Building, street, area and landmark" autoComplete={prefix === "bill" ? "street-address" : undefined} style={{ minHeight: 140 }} />
        </Field>
        <div className="grid items-start gap-3 sm:grid-cols-3">
          <Field id={k("state")} label="State">
            <StateSelect {...text(k("state"))} />
          </Field>
          <Field id={k("city")} label="City">
            <Input {...text(k("city"))} maxLength={MAX_TEXT.city} />
          </Field>
          <Field id={k("pincode")} label="PIN code">
            <CodeInput kind="pin" {...held(k("pincode"))} />
          </Field>
        </div>
      </>
    );
  };

  return (
    <form method="post" onSubmit={submit} {...checks.handlers} noValidate className="flex flex-col gap-5">
      <FormErrors value={errors}>
        <LeafCard tone="white" className="flex flex-col gap-6 p-5 sm:p-7">
          <h2 className="text-[25px] text-leaf">{fixing ? "Company details" : "1. Company details"}</h2>
          <div className="grid items-start gap-4 sm:grid-cols-2">
            <Field id="companyName" label="Company name" className="sm:col-span-2">
              <Input {...text("companyName")} maxLength={MAX_TEXT.company} autoComplete="organization" />
            </Field>
            <Field id="businessType" label="Business type">
              <Select {...text("businessType")}>
                <option value="">Choose one</option>
                {Object.entries(BUSINESS_TYPES).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field id="contactName" label="Contact person">
              <Input {...text("contactName")} maxLength={MAX_TEXT.name} autoComplete="name" />
            </Field>
            <div className="flex min-w-0 flex-col gap-1">
              <Field id="phone" label="Mobile number">
                <PhoneInput {...held("phone")} />
              </Field>
              <label className="flex min-h-9 items-center gap-2 px-1 text-sm">
                <input type="checkbox" checked={v.whatsapp === "yes"} onChange={(e) => set({ whatsapp: e.target.checked ? "yes" : "no" })} className="size-4 accent-leaf" />
                Send me updates on WhatsApp too
              </label>
            </div>
            <Field id="email" label="Email">
              <Input {...text("email")} type="email" maxLength={MAX_TEXT.email} autoComplete="email" />
            </Field>
          </div>

          <div className="flex flex-col gap-3">
            <p id="gst-question" className="text-[17px]">
              Does your company have a GSTIN?
            </p>
            <Choice
              name="hasGstin"
              labelledBy="gst-question"
              value={hasGstin ? "yes" : "no"}
              onChange={(hasGstin) => set({ hasGstin })}
              options={[
                { value: "yes", title: "Yes", text: "Enter your GSTIN" },
                { value: "no", title: "No", text: "Enter your PAN instead" },
              ]}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              {hasGstin ? (
                <Field
                  id="gstin"
                  label="GSTIN"
                  note={
                    gstOk ? (
                      <GoodNote>
                        {gstState(v.gstin)} · PAN {panFromGstin(v.gstin)}
                      </GoodNote>
                    ) : (
                      <HintNote>15 characters, like {GSTIN_EXAMPLE}</HintNote>
                    )
                  }
                >
                  <CodeInput kind="gstin" {...held("gstin")} onValueChange={onGstin} />
                </Field>
              ) : (
                <Field id="pan" label="PAN card number" note={panOk ? <GoodNote>PAN looks right</GoodNote> : <HintNote>10 characters, like ABCDE1234F</HintNote>}>
                  <CodeInput kind="pan" {...held("pan")} />
                </Field>
              )}
            </div>
          </div>

          <fieldset className="leaf flex min-w-0 flex-col gap-3 bg-mint-soft p-5">
            <legend className="sr-only">Bill to</legend>
            <h3 className="text-[21px] text-ocean">Bill to</h3>
            {place("bill")}
          </fieldset>
          <fieldset className="leaf flex min-w-0 flex-col gap-3 bg-white p-5 ring-1 ring-inset ring-mint">
            <legend className="sr-only">Ship to</legend>
            <h3 className="text-[21px] text-ocean">Ship to</h3>
            <label className="flex min-h-11 items-center gap-2.5 text-[15px]">
              <input type="checkbox" checked={same} onChange={(e) => set({ shipSame: e.target.checked ? "yes" : "no" })} className="size-4 accent-leaf" />
              Same as bill to
            </label>
            {same ? null : place("ship")}
          </fieldset>
        </LeafCard>
      </FormErrors>
      <FormError>{error}</FormError>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : fixing ? "Save the fix" : "Save and continue"}
        </Button>
        {Object.keys(errors).length ? (
          <span role="alert" className="text-[15px] text-danger">
            Check the fields marked in red
          </span>
        ) : null}
      </div>
    </form>
  );
}
