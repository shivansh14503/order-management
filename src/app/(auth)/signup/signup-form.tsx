"use client";

import Link from "next/link";
import { SaveForm } from "@/components/admin/save-form";
import { FormError } from "@/components/site/form-error";
import { Button } from "@/components/ui/button";
import { PhoneField, TextField } from "@/components/ui/field";
import { signUp } from "./actions";

export function SignUpForm() {
  return (
    <SaveForm check="signUp" action={signUp} className="flex flex-col gap-5">
      {({ pending, error }) => (
        <>
          <TextField label="Your name" name="name" autoComplete="name" required />
          <PhoneField label="Mobile number" name="phone" required />
          <TextField label="Email" name="email" type="email" autoComplete="email" required />
          <TextField label="Password" name="password" type="password" autoComplete="new-password" required note={<PasswordNote />} />
          <FormError>{error}</FormError>
          <Button type="submit" disabled={pending} className="w-full">
            {pending ? "Creating your login…" : "Create my login"}
          </Button>
          <p className="border-t border-ink/10 pt-5 text-center text-[15px]">
            Already have a login?{" "}
            <Link href="/login" className="text-ocean underline underline-offset-[3px]">
              Log in
            </Link>
          </p>
        </>
      )}
    </SaveForm>
  );
}

export const PasswordNote = () => <span className="px-1 text-sm text-ink/75">At least 10 characters.</span>;
