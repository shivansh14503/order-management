"use client";

import Link from "next/link";
import { useActionState } from "react";
import { FormError } from "@/components/site/form-error";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { signUp, type SignUpState } from "./actions";

export function SignUpForm() {
  const [state, action, pending] = useActionState<SignUpState, FormData>(signUp, {});
  const e = state.fieldErrors ?? {};
  return (
    <form action={action} className="flex flex-col gap-5" noValidate>
      <TextField label="Your name" name="name" autoComplete="name" required defaultValue={state.values?.name} error={e.name} />
      <TextField label="Mobile number" name="phone" type="tel" autoComplete="tel" required defaultValue={state.values?.phone} error={e.phone} />
      <TextField label="Email" name="email" type="email" autoComplete="email" required defaultValue={state.values?.email} error={e.email} />
      <div>
        <TextField label="Password" name="password" type="password" autoComplete="new-password" required error={e.password} />
        {e.password ? null : <p className="mt-1.5 px-5 text-sm text-ink/75">At least 10 characters.</p>}
      </div>
      <FormError>{state.error}</FormError>
      <Button type="submit" disabled={pending} className="w-full">
        {pending ? "Creating your login…" : "Create my login"}
      </Button>
      <p className="border-t border-ink/10 pt-5 text-center text-[15px]">
        Already have a login?{" "}
        <Link href="/login" className="text-ocean underline underline-offset-[3px]">
          Log in
        </Link>
      </p>
    </form>
  );
}
