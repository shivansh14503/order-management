import { Input, Label, Select, Textarea } from "@/components/ui/inputs";

type Term = { id: string; name: string; active: boolean };
type Values = {
  companyName?: string;
  contactName?: string | null;
  email?: string | null;
  phone?: string | null;
  whatsappOptIn?: boolean;
  gstin?: string | null;
  pan?: string | null;
  fssaiNumber?: string | null;
  type?: string;
  paymentTermId?: string | null;
  creditLimitPaise?: number | null;
  notes?: string | null;
};

/** Business details fields, shared by the add and edit forms. */
export function CustomerFields({ terms, v = {} }: { terms: Term[]; v?: Values }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <Label text="Company name">
        <Input name="companyName" defaultValue={v.companyName} required />
      </Label>
      <Label text="Contact person">
        <Input name="contactName" defaultValue={v.contactName ?? ""} />
      </Label>
      <Label text="GSTIN">
        <Input name="gstin" defaultValue={v.gstin ?? ""} pattern="[0-9]{2}[A-Za-z]{5}[0-9]{4}[A-Za-z][0-9A-Za-z][Zz][0-9A-Za-z]" title="15 characters, like 06ABCDE1234F1Z5" className="uppercase" />
      </Label>
      <Label text="PAN">
        <Input name="pan" defaultValue={v.pan ?? ""} pattern="[A-Za-z]{5}[0-9]{4}[A-Za-z]" title="10 characters, like ABCDE1234F" className="uppercase" />
      </Label>
      <Label text="FSSAI number">
        <Input name="fssaiNumber" defaultValue={v.fssaiNumber ?? ""} inputMode="numeric" pattern="[0-9]{14}" title="14 digits" />
      </Label>
      <Label text="Email for alerts">
        <Input name="email" type="email" defaultValue={v.email ?? ""} />
      </Label>
      <Label text="Phone / WhatsApp">
        <Input name="phone" defaultValue={v.phone ?? ""} placeholder="+91" />
      </Label>
      <label className="flex items-center gap-2 self-end pb-2 text-sm">
        <input type="checkbox" name="whatsappOptIn" defaultChecked={v.whatsappOptIn} className="size-4 accent-leaf" />
        Agreed to WhatsApp alerts
      </label>
      <Label text="Customer type">
        <Select name="type" defaultValue={v.type ?? "WHITE_LABEL"}>
          <option value="WHITE_LABEL">White label</option>
          <option value="BULK">Bulk (per kg)</option>
        </Select>
      </Label>
      <Label text="Payment term">
        <Select name="paymentTermId" defaultValue={v.paymentTermId ?? ""}>
          <option value="">Default term</option>
          {terms.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
              {t.active ? "" : " (switched off)"}
            </option>
          ))}
        </Select>
      </Label>
      <Label text="Credit limit (₹, credit terms only)">
        <Input name="creditLimit" inputMode="decimal" pattern="[0-9,]+([.][0-9]{1,2})?" title="An amount in rupees" defaultValue={v.creditLimitPaise != null ? String(v.creditLimitPaise / 100) : ""} />
      </Label>
      <Label text="Internal notes" className="sm:col-span-2 lg:col-span-3">
        <Textarea name="notes" defaultValue={v.notes ?? ""} />
      </Label>
    </div>
  );
}
