import { addAddress } from "@/app/admin/customers/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/inputs";

export function AddressForm({ customerId, tab }: { customerId?: string; tab?: string }) {
  return (
    <details className="mt-4">
      <summary className="cursor-pointer text-ocean">Add an address</summary>
      <form action={addAddress} className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {customerId ? <input type="hidden" name="customerId" value={customerId} /> : null}
        {tab ? <input type="hidden" name="tab" value={tab} /> : null}
        <Input name="label" placeholder="Label, e.g. Warehouse" aria-label="Label" />
        <Input name="line1" placeholder="Street and number" aria-label="Street" required />
        <Input name="line2" placeholder="Area / landmark" aria-label="Area" />
        <Input name="city" placeholder="City" aria-label="City" required />
        <Input name="state" placeholder="State" aria-label="State" required />
        <Input name="pincode" placeholder="PIN code" aria-label="PIN code" inputMode="numeric" required />
        <Input name="phone" placeholder="Phone at this address" aria-label="Phone" />
        <Button type="submit" size="sm" className="w-fit">
          Save address
        </Button>
      </form>
    </details>
  );
}
