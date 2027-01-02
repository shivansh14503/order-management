import { Beside, Input, Label, Select, Textarea } from "@/components/ui/inputs";
import { CodeInput, PhoneInput } from "@/components/ui/limited-input";
import { MAX_TEXT } from "@/lib/limits";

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
    <div className="grid items-start gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <Label text="Company name">
        <Input name="companyName" defaultValue={v.companyName} maxLength={MAX_TEXT.company} />
      </Label>
      <Label text="Contact person">
        <Input name="contactName" defaultValue={v.contactName ?? ""} maxLength={MAX_TEXT.name} />
      </Label>
      <Label text="GSTIN">
        <CodeInput kind="gstin" name="gstin" defaultValue={v.gstin ?? ""} />
      </Label>
      <Label text="PAN">
        <CodeInput kind="pan" name="pan" defaultValue={v.pan ?? ""} />
      </Label>
      <Label text="FSSAI number">
        <CodeInput kind="fssai" name="fssaiNumber" defaultValue={v.fssaiNumber ?? ""} />
      </Label>
      <Label text="Email for alerts">
        <Input name="email" type="email" defaultValue={v.email ?? ""} maxLength={MAX_TEXT.email} />
      </Label>
      <Label text="Phone / WhatsApp">
        <PhoneInput name="phone" defaultValue={v.phone ?? ""} />
      </Label>
      <Beside>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="whatsappOptIn" defaultChecked={v.whatsappOptIn} className="size-4 accent-leaf" />
          Agreed to WhatsApp alerts
        </label>
      </Beside>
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
        <Input name="creditLimit" inputMode="decimal" defaultValue={v.creditLimitPaise != null ? String(v.creditLimitPaise / 100) : ""} />
      </Label>
      <Label text="Internal notes" className="sm:col-span-2 lg:col-span-3">
        <Textarea name="notes" defaultValue={v.notes ?? ""} />
      </Label>
    </div>
  );
}
