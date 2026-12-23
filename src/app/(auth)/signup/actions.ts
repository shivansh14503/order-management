"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { str } from "@/lib/forms";
import { isPhone } from "@/lib/onboarding";
import { getSession } from "@/lib/session";
import { confirmSignUp, pendingSignUp, resendCode, startSignUp } from "@/lib/sign-up";

export type SignUpState = {
  error?: string;
  fieldErrors?: Partial<Record<"name" | "phone" | "email" | "password", string>>;
  values?: { name: string; phone: string; email: string };
};

const SignUp = z.object({
  name: z.string().min(1, "Enter your name").max(120, "Keep this under 120 characters"),
  phone: z.string().max(20, "That number is too long").refine(isPhone, "Enter a mobile number with at least 10 digits"),
  email: z.string().toLowerCase().max(200).email("Enter a valid email address"),
  password: z.string().min(10, "Use at least 10 characters").max(72, "Use at most 72 characters"),
});

export async function signUp(_prev: SignUpState, fd: FormData): Promise<SignUpState> {
  const values = { name: str(fd, "name"), phone: str(fd, "phone"), email: str(fd, "email") };
  const parsed = SignUp.safeParse({ ...values, password: String(fd.get("password") ?? "") });
  if (!parsed.success) {
    const f = z.flattenError(parsed.error).fieldErrors;
    return { values, fieldErrors: { name: f.name?.[0], phone: f.phone?.[0], email: f.email?.[0], password: f.password?.[0] } };
  }
  const res = await startSignUp(parsed.data);
  if ("error" in res) return res.field ? { values, fieldErrors: { [res.field]: res.error } } : { values, error: res.error };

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
