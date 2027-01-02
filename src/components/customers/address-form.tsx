import { addAddress } from "@/app/admin/customers/actions";
import { SaveForm } from "@/components/admin/save-form";
import { Button } from "@/components/ui/button";
import { Input, Label, StateSelect } from "@/components/ui/inputs";
import { CodeInput, PhoneInput } from "@/components/ui/limited-input";
import { MAX_TEXT } from "@/lib/limits";

export function AddressForm({ customerId }: { customerId?: string }) {
  return (
    <details className="mt-4">
      <summary className="cursor-pointer text-ocean">Add an address</summary>
      <SaveForm check="address" action={addAddress} clear className="mt-3 grid items-start gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {customerId ? <input type="hidden" name="customerId" value={customerId} /> : null}
        <Label text="Label (optional)">
          <Input name="label" maxLength={MAX_TEXT.short} placeholder="Like Warehouse" className="w-full min-w-0" />
        </Label>
        <Label text="Street and number">
          <Input name="line1" maxLength={MAX_TEXT.line} className="w-full min-w-0" />
        </Label>
        <Label text="Area or landmark (optional)">
          <Input name="line2" maxLength={MAX_TEXT.line} className="w-full min-w-0" />
        </Label>
        <Label text="City">
          <Input name="city" maxLength={MAX_TEXT.city} className="w-full min-w-0" />
        </Label>
        <Label text="State">
          <StateSelect name="state" className="w-full min-w-0" />
        </Label>
        <Label text="PIN code">
          <CodeInput kind="pin" name="pincode" className="w-full min-w-0" />
        </Label>
        <Label text="Phone (optional)">
          <PhoneInput name="phone" />
        </Label>
        <Button type="submit" size="sm" className="w-fit sm:col-span-2 lg:col-span-3">
          Save address
        </Button>
      </SaveForm>
    </details>
  );
}
