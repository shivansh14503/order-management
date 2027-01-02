"use client";

import type { FormEvent, ReactNode } from "react";
import { useHeldChecks } from "@/components/admin/save-form";
import { FormErrors } from "@/components/ui/form-errors";
import { Input, StateSelect, Textarea } from "@/components/ui/inputs";
import { CodeInput, PhoneInput } from "@/components/ui/limited-input";
import { wrong } from "@/lib/field-checks";
import { MAX_TEXT } from "@/lib/limits";
import { checkDelivery, shipToBilling, type BillToValue, type ShipToValue } from "@/lib/party";
import { phoneInBox } from "@/lib/validate";

export type SavedAddress = { id: string; label: string; line1: string; line2: string | null; city: string; state: string; pincode: string; phone: string | null };

/** What is in the boxes of this step. `same`: goods go to the billing address. */
export type Delivery = { billTo: BillToValue; shipTo: ShipToValue; same: boolean; notes: string };

/** Who the order is billed to and where it goes. `onDone` gets everything as it will be saved. */
export function PartyStep({
  value,
  onChange,
  savedAddresses,
  intro,
  buttons,
  onDone,
}: {
  value: Delivery;
  onChange: (value: Delivery) => void;
  savedAddresses: SavedAddress[];
  intro: string;
  /** With a submit button. */
  buttons: ReactNode;
  onDone: (value: Delivery) => void;
}) {
  const checks = useHeldChecks(value, (v) => wrong(checkDelivery(v)));
  const { billTo, same } = value;
  const shipTo = same ? shipToBilling(billTo) : value.shipTo;
  const setBill = (patch: Partial<BillToValue>) => onChange({ ...value, billTo: { ...billTo, ...patch } });
  const setShip = (patch: Partial<ShipToValue>) => onChange({ ...value, shipTo: { ...value.shipTo, ...patch } });

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const res = checkDelivery(value);
    if (checks.passes(e.currentTarget) && "data" in res) onDone({ ...res.data, same });
  }

  return (
    <form method="post" noValidate onSubmit={submit} {...checks.handlers} className="flex flex-col gap-5">
      <FormErrors value={checks.errors}>
        <h2 className="text-[27px] text-leaf">4. Billing &amp; shipping</h2>
        <p className="-mt-3 text-sm text-ink/70">{intro} Change anything for this order.</p>
        <div className="grid items-start gap-5 md:grid-cols-2">
          <fieldset className="leaf flex min-w-0 flex-col gap-3 bg-mint-soft p-5">
            <legend className="sr-only">Billing details</legend>
            <h3 className="text-[21px] text-ocean">Billing details</h3>
            <Field label="Company name">
              <Input name="bill_name" value={billTo.name} onChange={(e) => setBill({ name: e.target.value })} maxLength={MAX_TEXT.company} />
            </Field>
            <div className="grid items-start gap-3 xl:grid-cols-2">
              <Field label="GSTIN" optional>
                <CodeInput kind="gstin" name="bill_gstin" value={billTo.gstin} onValueChange={(gstin) => setBill({ gstin })} />
              </Field>
              <Field label="Phone" optional>
                <PhoneInput name="bill_phone" value={billTo.phone} onValueChange={(phone) => setBill({ phone })} />
              </Field>
            </div>
            <Field label="Billing email" optional>
              <Input name="bill_email" type="email" value={billTo.email} onChange={(e) => setBill({ email: e.target.value })} maxLength={MAX_TEXT.email} />
            </Field>
            <AddressFields of="bill" value={billTo} onChange={setBill} />
          </fieldset>

          <fieldset className="leaf flex min-w-0 flex-col gap-3 bg-white p-5 ring-1 ring-mint">
            <legend className="sr-only">Shipping details</legend>
            <h3 className="text-[21px] text-ocean">Shipping details</h3>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={same} onChange={(e) => onChange({ ...value, same: e.target.checked, shipTo })} className="size-4 accent-leaf" />
              Same as billing details
            </label>
            {!same && savedAddresses.length ? (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="text-ink/70">Use a saved address:</span>
                {savedAddresses.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={(e) => {
                      setShip({ line1: a.line1, line2: a.line2 ?? "", city: a.city, state: a.state, pincode: a.pincode, phone: a.phone ? phoneInBox(a.phone) : shipTo.phone });
                      checks.recheck(e.currentTarget.form!);
                    }}
                    className="rounded-pill border border-ocean px-3 py-1 text-ocean [overflow-wrap:anywhere] hover:bg-ocean hover:text-white"
                  >
                    {a.label}
                  </button>
                ))}
              </div>
            ) : null}
            <Field label="Receiver name">
              <Input name="ship_name" value={shipTo.name} onChange={(e) => setShip({ name: e.target.value })} maxLength={MAX_TEXT.company} disabled={same} />
            </Field>
            <Field label="Receiver phone" optional>
              <PhoneInput name="ship_phone" value={shipTo.phone} onValueChange={(phone) => setShip({ phone })} disabled={same} />
            </Field>
            <AddressFields of="ship" value={shipTo} onChange={setShip} disabled={same} />
          </fieldset>
        </div>
        <Field label="Notes for the team" optional>
          <Textarea name="notes" value={value.notes} onChange={(e) => onChange({ ...value, notes: e.target.value })} rows={3} />
        </Field>
        <div className="flex flex-wrap items-center gap-3">
          {buttons}
          {Object.keys(checks.errors).length ? (
            <span role="alert" className="text-[15px] text-danger">
              Check the fields marked in red
            </span>
          ) : null}
        </div>
      </FormErrors>
    </form>
  );
}

function Field({ label, optional, children }: { label: string; optional?: boolean; children: ReactNode }) {
  return (
    <label className="flex min-w-0 flex-col gap-1">
      <span className="text-xs uppercase tracking-[1px] text-ink/70">
        {label}
        {optional ? <span className="normal-case tracking-normal text-ink/50"> (optional)</span> : null}
      </span>
      {children}
    </label>
  );
}

type AddressValue = Omit<ShipToValue, "name" | "phone">;

function AddressFields({ of, value, onChange, disabled }: { of: "bill" | "ship"; value: AddressValue; onChange: (patch: Partial<AddressValue>) => void; disabled?: boolean }) {
  const text = (k: keyof AddressValue) => ({
    name: `${of}_${k}`,
    value: value[k],
    disabled,
    onChange: (e: { target: { value: string } }) => onChange({ [k]: e.target.value }),
  });
  return (
    <div className="flex flex-col gap-3" aria-label={of === "bill" ? "Billing address" : "Shipping address"} role="group">
      <Field label="Address">
        <Input {...text("line1")} maxLength={MAX_TEXT.line} />
      </Field>
      <Field label="Address line 2" optional>
        <Input {...text("line2")} maxLength={MAX_TEXT.line} />
      </Field>
      <Field label="State">
        <StateSelect {...text("state")} />
      </Field>
      <div className="grid items-start gap-3 xl:grid-cols-2">
        <Field label="City">
          <Input {...text("city")} maxLength={MAX_TEXT.city} />
        </Field>
        <Field label="PIN code">
          <CodeInput kind="pin" name={`${of}_pincode`} value={value.pincode} onValueChange={(pincode) => onChange({ pincode })} disabled={disabled} />
        </Field>
      </div>
    </div>
  );
}
