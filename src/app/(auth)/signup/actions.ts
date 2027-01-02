"use server";

import { redirect } from "next/navigation";
import { FORMS } from "@/lib/form-checks";
import { str, type SaveResult } from "@/lib/forms";
import { getSession } from "@/lib/session";
import { confirmSignUp, pendingSignUp, resendCode, startSignUp } from "@/lib/sign-up";

/** Goes on to the next page when it works. */
export async function signUp(fd: FormData): Promise<SaveResult> {
  const form = FORMS.signUp(fd);
  if ("errors" in form) return form;
  const res = await startSignUp(form.data);
  if ("error" in res) return res.field ? { errors: { [res.field]: res.error } } : { error: res.error };

  const session = await getSession();
  if ("userId" in res) {
    await logIn(res.userId);
    redirect("/onboarding");
  }
  session.signUpId = res.signUpId;
  await session.save();
  redirect("/signup/confirm");
}

export type CodeState = { error?: string; sent?: boolean };

/** One form, two buttons: "Confirm and continue" and "Send a new code". */
export async function confirmCode(_prev: CodeState, fd: FormData): Promise<CodeState> {
  const session = await getSession();
  const row = await pendingSignUp(session.signUpId);
  if (!row) redirect("/signup");
  if (str(fd, "do") === "resend") {
    const { error } = await resendCode(row);
    return error ? { error } : { sent: true };
  }
  const res = await confirmSignUp(row, str(fd, "code").replace(/\s/g, ""));
  if ("error" in res) return { error: res.error };
  await logIn(res.userId);
  redirect("/onboarding");
}

async function logIn(userId: string) {
  const session = await getSession();
  session.userId = userId;
  session.role = "CUSTOMER";
  delete session.signUpId;
  await session.save();
}
