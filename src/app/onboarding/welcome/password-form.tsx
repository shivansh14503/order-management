"use client";

import { useActionState } from "react";
import { FormError } from "@/components/site/form-error";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { choosePassword } from "../actions";

export function PasswordForm() {
  const [state, action, pending] = useActionState(choosePassword, {});
  return (
    <form action={action} className="flex flex-col gap-5" noValidate>
      <TextField label="New password" name="password" type="password" autoComplete="new-password" required />
      <div>
        <TextField label="New password again" name="again" type="password" autoComplete="new-password" required />
        <p className="mt-1.5 px-5 text-sm text-ink/75">At least 10 characters.</p>
      </div>
      <FormError>{state.error}</FormError>
      <Button type="submit" disabled={pending} className="w-full">
        {pending ? "Saving…" : "Save and continue"}
      </Button>
    </form>
  );
}
