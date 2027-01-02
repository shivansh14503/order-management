"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { FormError } from "@/components/site/form-error";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { cleanDigits } from "@/lib/validate";
import { confirmCode, type CodeState } from "../actions";

const linkButton = "min-h-11 px-2 text-[15px] text-ocean underline underline-offset-[3px]";

export function CodeForm() {
  const [state, action, pending] = useActionState<CodeState, FormData>(confirmCode, {});
  const [code, setCode] = useState("");
  return (
    <form action={action} className="flex flex-col gap-5" noValidate>
      <TextField label="6-digit code" name="code" value={code} onChange={(e) => setCode(cleanDigits(e.target.value, 6))} inputMode="numeric" autoComplete="one-time-code" required autoFocus />
      <FormError>{state.error}</FormError>
      {state.sent ? (
        <p role="status" className="rounded-field bg-mint px-6 py-3 text-sm">
          A new code is on its way. Only the newest one works.
        </p>
      ) : null}
      <Button type="submit" disabled={pending} className="w-full">
        {pending ? "One moment…" : "Confirm and continue"}
      </Button>
      <div className="flex flex-wrap justify-center gap-x-3">
        <button type="submit" name="do" value="resend" disabled={pending} className={linkButton}>
          Send a new code
        </button>
        <Link href="/signup" className={`${linkButton} inline-flex items-center`}>
          Change the email
        </Link>
      </div>
    </form>
  );
}
