"use client";

import { SaveForm } from "@/components/admin/save-form";
import { FormError } from "@/components/site/form-error";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { choosePassword } from "../actions";

export function PasswordForm() {
  return (
    <SaveForm check="choosePassword" action={choosePassword} className="flex flex-col gap-5">
      {({ pending, error }) => (
        <>
          <TextField label="New password" name="password" type="password" autoComplete="new-password" required note={<span className="px-1 text-sm text-ink/75">At least 10 characters.</span>} />
          <TextField label="New password again" name="again" type="password" autoComplete="new-password" required />
          <FormError>{error}</FormError>
          <Button type="submit" disabled={pending} className="w-full">
            {pending ? "Saving…" : "Save and continue"}
          </Button>
        </>
      )}
    </SaveForm>
  );
}
