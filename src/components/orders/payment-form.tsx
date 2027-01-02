"use client";

import { useState } from "react";
import { recordPayment } from "@/app/admin/orders/actions";
import { SaveForm } from "@/components/admin/save-form";
import { Button } from "@/components/ui/button";
import { DateInput } from "@/components/ui/date-input";
import { ErrorFor } from "@/components/ui/form-errors";
import { FieldBox, Input, Select } from "@/components/ui/inputs";
import { MAX_TEXT } from "@/lib/limits";
import { overDue, rupeesToPaise } from "@/lib/pricing";

/** Records a payment on an order. An amount above what is still due has to be confirmed first. */
export function PaymentForm({ orderId, duePaise, methods, today }: { orderId: string; duePaise: number; methods: string[]; today: string }) {
  const [amount, setAmount] = useState("");
  const over = overDue(rupeesToPaise(amount) ?? 0, duePaise);

  return (
    <SaveForm check="payment" action={recordPayment} clear onSaved={() => setAmount("")} className="mt-4 flex flex-col gap-2">
      <input type="hidden" name="orderId" value={orderId} />
      <div className="grid grid-cols-2 items-start gap-2">
        <FieldBox>
          <Input name="amount" value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" maxLength={14} placeholder="Amount ₹" aria-label="Amount received, in rupees" />
        </FieldBox>
        <FieldBox>
          <DateInput name="receivedAt" defaultValue={today} aria-label="Received on" className="w-full" />
        </FieldBox>
        <FieldBox>
          <Select name="method" aria-label="Method">
            {methods.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </Select>
        </FieldBox>
        <FieldBox>
          <Input name="reference" placeholder="UTR / reference" aria-label="Reference" maxLength={MAX_TEXT.medium} />
        </FieldBox>
      </div>
      {over ? (
        <div className="flex flex-col gap-1 rounded-field bg-pineapple px-4 py-3 text-sm" aria-live="polite">
          {over}
          <input type="hidden" name="askOver" value="yes" />
          <label className="flex items-center gap-2">
            <input type="checkbox" name="over" className="size-4 accent-leaf" /> The amount is right, record it
          </label>
          <ErrorFor name="over" />
        </div>
      ) : null}
      <Button type="submit" size="sm">
        Record payment
      </Button>
    </SaveForm>
  );
}
