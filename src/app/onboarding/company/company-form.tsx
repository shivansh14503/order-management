"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useAutosave } from "@/components/onboarding/autosave";
import { Choice, Field, fieldProps, GoodNote, HintNote } from "@/components/onboarding/fields";
import { FormError } from "@/components/site/form-error";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/inputs";
import { LeafCard } from "@/components/ui/leaf-card";
import { ADDRESS_MAX, BUSINESS_TYPES, cleanCode, cleanDigits, COMPANY_FIELDS, gstState, isGstin, PAN_RE, panFromGstin, type CompanyField, type CompanyValues } from "@/lib/onboarding";
import { INDIAN_STATES } from "@/lib/states";
import { saveCompany } from "../actions";

type Errors = Partial<Record<CompanyField, string>>;

export function CompanyForm({ initial, fixing }: { initial: CompanyValues; fixing: boolean }) {
  const [v, setV] = useState(initial);
  const [errors, setErrors] = useState<Errors>({});
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const settle = useAutosave("company", v);

  const set = (patch: Partial<CompanyValues>) => {
    setV((was) => ({ ...was, ...patch }));
    setErrors((was) => Object.fromEntries(Object.entries(was).filter(([k]) => !(k in patch))));
  };
  const text = (k: CompanyField) => ({ ...fieldProps(k, errors[k]), name: k, value: v[k], onChange: (e: { target: { value: string } }) => set({ [k]: e.target.value }) });

  const hasGstin = v.hasGstin !== "no";
  const gstOk = isGstin(v.gstin);
  const panOk = PAN_RE.test(v.pan);
  const same = v.shipSame !== "no";
  const blocked = hasGstin ? (gstOk ? null : "Enter your GSTIN to continue") : panOk ? null : "Enter your PAN to continue";

  const onGstin = (raw: string) => {
    const gstin = cleanCode(raw, 15);
    const state = gstState(gstin);
    // Fill in the state, unless they chose one that didn't come from the GSTIN.
    const fill = state && (!v.bill_state || v.bill_state === gstState(v.gstin));
    set(fill ? { gstin, bill_state: state } : { gstin });
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (pending || blocked) return;
    settle();
    start(async () => {
      setError(undefined);
      const res = await saveCompany(v);
      // On success the page has already moved on.
      if (!res) return;
      if ("error" in res) return setError(res.error);
      setErrors(res.errors);
      const first = COMPANY_FIELDS.find((k) => res.errors[k]);
      if (first) document.getElementById(first)?.focus();
    });
  };

  const place = (prefix: "bill" | "ship") => {
    const k = (f: string) => `${prefix}_${f}` as CompanyField;
    return (
      <>
        <Field id={k("name")} label={prefix === "bill" ? "Name on the bill" : "Receiver name"} optional error={errors[k("name")]}>
          <Input {...text(k("name"))} maxLength={120} placeholder={prefix === "bill" ? "Company name if empty" : "Contact person if empty"} />
        </Field>
        <Field id={k("address")} label="Address" error={errors[k("address")]}>
          <Textarea {...text(k("address"))} rows={5} maxLength={ADDRESS_MAX} placeholder="Building, street, area and landmark" autoComplete={prefix === "bill" ? "street-address" : undefined} style={{ minHeight: 140 }} />
        </Field>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field id={k("state")} label="State" error={errors[k("state")]}>
            <Select {...text(k("state"))}>
              <option value="">Choose a state</option>
              {INDIAN_STATES.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </Select>
          </Field>
          <Field id={k("city")} label="City" error={errors[k("city")]}>
            <Input {...text(k("city"))} maxLength={80} />
          </Field>
          <Field id={k("pincode")} label="PIN code" error={errors[k("pincode")]}>
            <Input {...text(k("pincode"))} inputMode="numeric" onChange={(e) => set({ [k("pincode")]: cleanDigits(e.target.value, 6) })} />
          </Field>
        </div>
      </>
    );
  };

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      <LeafCard tone="white" className="flex flex-col gap-6 p-5 sm:p-7">
        <h2 className="text-[25px] text-leaf">{fixing ? "Company details" : "1. Company details"}</h2>
        <div className="grid items-start gap-4 sm:grid-cols-2">
          <Field id="companyName" label="Company name" error={errors.companyName} className="sm:col-span-2">
            <Input {...text("companyName")} maxLength={160} autoComplete="organization" />
          </Field>
          <Field id="businessType" label="Business type" error={errors.businessType}>
            <Select {...text("businessType")}>
              <option value="">Choose one</option>
              {Object.entries(BUSINESS_TYPES).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </Select>
          </Field>
          <Field id="contactName" label="Contact person" error={errors.contactName}>
            <Input {...text("contactName")} maxLength={120} autoComplete="name" />
          </Field>
          <Field
            id="phone"
            label="Mobile number"
            error={errors.phone}
            note={
              <label className="flex min-h-9 items-center gap-2 px-1 text-sm">
                <input type="checkbox" checked={v.whatsapp === "yes"} onChange={(e) => set({ whatsapp: e.target.checked ? "yes" : "no" })} className="size-4 accent-leaf" />
                Send me updates on WhatsApp too
              </label>
            }
          >
            <Input {...text("phone")} type="tel" maxLength={20} autoComplete="tel" />
          </Field>
          <Field id="email" label="Email" error={errors.email}>
            <Input {...text("email")} type="email" maxLength={200} autoComplete="email" />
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
                error={errors.gstin}
                note={
                  gstOk ? (
                    <GoodNote>
                      {gstState(v.gstin)} · PAN {panFromGstin(v.gstin)}
                    </GoodNote>
                  ) : (
                    <HintNote>15 characters, like 06ABCDE1234F1Z5</HintNote>
                  )
                }
              >
                <Input {...text("gstin")} autoCapitalize="characters" autoComplete="off" spellCheck={false} onChange={(e) => onGstin(e.target.value)} />
              </Field>
            ) : (
              <Field id="pan" label="PAN card number" error={errors.pan} note={panOk ? <GoodNote>PAN looks right</GoodNote> : <HintNote>10 characters, like ABCDE1234F</HintNote>}>
                <Input {...text("pan")} autoCapitalize="characters" autoComplete="off" spellCheck={false} onChange={(e) => set({ pan: cleanCode(e.target.value, 10) })} />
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
      <FormError>{error}</FormError>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending || blocked !== null}>
          {pending ? "Saving…" : fixing ? "Save the fix" : "Save and continue"}
        </Button>
        {blocked ? (
          <span role="status" className="text-[15px]">
            {blocked}
          </span>
        ) : Object.keys(errors).length ? (
          <span role="alert" className="text-[15px] text-danger">
            Check the fields marked in red
          </span>
        ) : null}
      </div>
    </form>
  );
}
