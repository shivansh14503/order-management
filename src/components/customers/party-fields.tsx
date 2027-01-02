"use client";

import { useState } from "react";
import { Input, Label, StateSelect } from "@/components/ui/inputs";
import { CodeInput, PhoneInput } from "@/components/ui/limited-input";
import type { Place as PartyValue } from "@/lib/form-checks";
import { MAX_TEXT } from "@/lib/limits";

/**
 * Bill to and ship to, side by side, as partners get them at checkout. Fields
 * are named bill_… and ship_…; ship_… is left out while "same as" is ticked.
 */
export function PartyFields({ billing, shipping, same: startSame }: { billing?: PartyValue | null; shipping?: PartyValue | null; same: boolean }) {
  const [same, setSame] = useState(startSame);
  return (
    <div className="grid items-start gap-5 md:grid-cols-2">
      <fieldset className="leaf flex min-w-0 flex-col gap-3 bg-mint-soft p-5">
        <legend className="sr-only">Bill to</legend>
        <h3 className="text-[21px] text-ocean">Bill to</h3>
        <Place prefix="bill" nameLabel="Name on the bill" namePlaceholder="Company name if empty" v={billing} />
      </fieldset>
      <fieldset className="leaf flex min-w-0 flex-col gap-3 bg-white p-5 ring-1 ring-mint">
        <legend className="sr-only">Ship to</legend>
        <h3 className="text-[21px] text-ocean">Ship to</h3>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="shipSame" checked={same} onChange={(e) => setSame(e.target.checked)} className="size-4 accent-leaf" />
          Same as bill to
        </label>
        {same ? null : <Place prefix="ship" nameLabel="Receiver name" namePlaceholder="Contact person if empty" v={shipping} />}
      </fieldset>
    </div>
  );
}

function Place({ prefix, nameLabel, namePlaceholder, v }: { prefix: "bill" | "ship"; nameLabel: string; namePlaceholder: string; v?: PartyValue | null }) {
  const wide = "w-full min-w-0";
  return (
    <>
      <Label text={`${nameLabel} (optional)`}>
        <Input name={`${prefix}_name`} defaultValue={v?.name ?? ""} placeholder={namePlaceholder} maxLength={MAX_TEXT.name} className={wide} />
      </Label>
      <Label text="Address">
        <Input name={`${prefix}_line1`} defaultValue={v?.line1} maxLength={MAX_TEXT.line} className={wide} />
      </Label>
      <Label text="Address line 2 (optional)">
        <Input name={`${prefix}_line2`} defaultValue={v?.line2 ?? ""} maxLength={MAX_TEXT.line} className={wide} />
      </Label>
      <div className="grid items-start gap-3 sm:grid-cols-2">
        <Label text="City">
          <Input name={`${prefix}_city`} defaultValue={v?.city} maxLength={MAX_TEXT.city} className={wide} />
        </Label>
        <Label text="PIN code">
          <CodeInput kind="pin" name={`${prefix}_pincode`} defaultValue={v?.pincode} className={wide} />
        </Label>
      </div>
      <Label text="State">
        <StateSelect name={`${prefix}_state`} defaultValue={v?.state} />
      </Label>
      <Label text="Phone (optional)">
        <PhoneInput name={`${prefix}_phone`} defaultValue={v?.phone ?? ""} />
      </Label>
    </>
  );
}
