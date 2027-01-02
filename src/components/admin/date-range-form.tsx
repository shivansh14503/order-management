"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { DateInput } from "@/components/ui/date-input";
import { FormErrors } from "@/components/ui/form-errors";
import { Beside, Label } from "@/components/ui/inputs";
import { wrong } from "@/lib/field-checks";
import { FORMS, type FieldErrors } from "@/lib/form-checks";

/** The dates of a report, in its address. A wrong date gets its message here instead of showing another period. */
export function DateRangeForm({ from, to }: { from: string; to: string }) {
  const [errors, setErrors] = useState<FieldErrors>({});
  return (
    <form
      noValidate
      onSubmit={(e) => {
        const found = wrong(FORMS.reportRange(new FormData(e.currentTarget)));
        setErrors(found);
        if (Object.keys(found).length) e.preventDefault();
      }}
      className="flex flex-wrap items-start gap-3"
    >
      <FormErrors value={errors}>
        <Label text="From">
          <DateInput name="from" defaultValue={from} />
        </Label>
        <Label text="To">
          <DateInput name="to" defaultValue={to} />
        </Label>
        <Beside>
          <Button type="submit" size="sm" variant="outline">
            Show
          </Button>
        </Beside>
      </FormErrors>
    </form>
  );
}
