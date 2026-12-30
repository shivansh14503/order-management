"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { Prisma } from "@/generated/prisma/client";
import { requireSetupPartner } from "@/lib/auth";
import { todayIST } from "@/components/ui/inputs";
import { db } from "@/lib/db";
import { notifyPartner } from "@/lib/notify";
import {
  checkCompany,
  checkFssai,
  COMPANY_FIELDS,
  EXTRA_FILE,
  FSSAI_FIELDS,
  FSSAI_FILE,
  fssaiKind,
  MAX_EXTRA_FILES,
  pickValues,
  type CompanyField,
} from "@/lib/onboarding";
import { getSetup, logSetup, markFixed, mayEdit, type SetupData } from "@/lib/onboarding-data";
import { attachFile, dropFiles, UploadedFileInput } from "@/lib/partner-files";
import { saveParties } from "@/lib/party-save";
import { hashPassword } from "@/lib/password";

type Problem = { error: string } | undefined;

const FILLING = ["INVITED", "FILLING"];
const NOT_NOW = "Your details are with our team, so this can't be changed right now.";

/** The signed-in partner and their setup, read fresh. */
async function mine() {
  const user = await requireSetupPartner();
  const setup = await getSetup(user.customer.id);
  if (!setup) redirect("/login");
  return { user, setup, id: setup.customer.id, filling: FILLING.includes(setup.customer.onboarding) };
}

const draftOf = (setup: SetupData) => (setup.customer.setupDraft ?? {}) as Record<string, Record<string, string> | undefined>;

function draftWith(setup: SetupData, step: "company" | "fssai", values: Record<string, string> | undefined): Prisma.InputJsonValue {
  const draft = { ...draftOf(setup) };
  if (values) draft[step] = values;
  else delete draft[step];
  return draft as Prisma.InputJsonValue;
}

/** The first login of an invited partner: their own password replaces the temporary one. */
export async function choosePassword(_prev: { error?: string }, fd: FormData): Promise<{ error?: string }> {
  const user = await requireSetupPartner({ choosingPassword: true });
  if (!user.mustChangePassword) redirect("/onboarding");
  const password = String(fd.get("password") ?? "");
  if (password.length < 10) return { error: "Use at least 10 characters" };
  if (password.length > 72) return { error: "Use at most 72 characters" };
  if (password !== String(fd.get("again") ?? "")) return { error: "The two passwords don't match" };
  const passwordHash = await hashPassword(password);
  await db.$transaction(async (tx) => {
    await tx.user.update({ where: { id: user.id }, data: { passwordHash, mustChangePassword: false } });
    const first = await tx.customer.updateMany({ where: { id: user.customer.id, onboarding: "INVITED" }, data: { onboarding: "FILLING" } });
    if (first.count) await logSetup(tx, user.customer.id, `First login by ${user.name}`);
  });
  redirect("/onboarding");
}

/** Keeps what they typed, right or wrong, so they can log out halfway. */
export async function saveDraft(step: "company" | "fssai", input: unknown): Promise<void> {
  const { setup, id } = await mine();
  if (!mayEdit(setup, step)) return;
  const values = step === "company" ? pickValues(input, COMPANY_FIELDS) : pickValues(input, FSSAI_FIELDS);
  await db.customer.update({ where: { id }, data: { setupDraft: draftWith(setup, step === "company" ? "company" : "fssai", values) } });
}

export type CompanyResult = { errors: Partial<Record<CompanyField, string>> } | { error: string };

export async function saveCompany(input: unknown): Promise<CompanyResult> {
  const { setup, id, filling } = await mine();
  if (!mayEdit(setup, "company")) return { error: NOT_NOW };
  const values = pickValues(input, COMPANY_FIELDS);
  const res = checkCompany(values);
  if ("errors" in res) {
    await db.customer.update({ where: { id }, data: { setupDraft: draftWith(setup, "company", values) } });
    return res;
  }
  const { billing, shipping, ...fields } = res.data;
  // No GSTIN any more: a GST certificate attached before makes no sense.
  const stale = fields.hasGstin ? [] : setup.customer.documents.filter((d) => d.kind === "gst");
  await db.$transaction(async (tx) => {
    await tx.customer.update({
      where: { id },
      data: { ...fields, setupStep: Math.max(setup.customer.setupStep, 2), setupDraft: draftWith(setup, "company", undefined) },
    });
    await saveParties(tx, id, { billing, shipping });
    await markFixed(tx, id, "company");
    if (!fields.hasGstin) await tx.onboardingCheck.deleteMany({ where: { customerId: id, item: "gst" } });
  });
  await dropFiles(stale);
  revalidatePath("/onboarding", "layout");
  redirect(filling ? "/onboarding/documents" : "/onboarding/status");
}

/** Attaches an uploaded file. Every kind holds one file, except "extra". */
export async function attachDocument(kind: string, input: unknown): Promise<Problem> {
  const { user, setup, id } = await mine();
  const file = UploadedFileInput.safeParse(input);
  if (!file.success) return { error: "Please choose the file again" };
  const asked = setup.asked.find((d) => d.key === kind);
  const item = setup.items.find((i) => i.key === kind);
  if (!asked && !item && kind !== FSSAI_FILE && kind !== EXTRA_FILE) return { error: "We don't ask for that document any more. Refresh the page." };
  if (!mayEdit(setup, kind)) return { error: NOT_NOW };
  if (kind === EXTRA_FILE && setup.customer.documents.filter((d) => d.kind === EXTRA_FILE).length >= MAX_EXTRA_FILES) {
    return { error: `You can add up to ${MAX_EXTRA_FILES} extra files` };
  }
  const label = kind === FSSAI_FILE ? "FSSAI certificate" : kind === EXTRA_FILE ? "Other file" : (asked?.name ?? item?.title ?? "Document");
  const res = await attachFile({ customerId: id, userId: user.id, kind, label, file: file.data });
  if (res?.error) return res;
  await markFixed(db, id, kind);
  revalidatePath("/onboarding", "layout");
}

export async function removeDocument(documentId: string): Promise<Problem> {
  const { setup } = await mine();
  const doc = setup.customer.documents.find((d) => d.id === documentId);
  if (!doc) return;
  if (!mayEdit(setup, doc.kind)) return { error: NOT_NOW };
  await dropFiles([doc]);
  revalidatePath("/onboarding", "layout");
}

export async function finishDocuments(): Promise<Problem> {
  const { setup, id, filling } = await mine();
  if (!filling) redirect("/onboarding/status");
  const missing = setup.missing.find((m) => m.step === "documents");
  if (missing) return { error: `${missing.text} to continue` };
  await db.customer.update({ where: { id }, data: { setupStep: Math.max(setup.customer.setupStep, 3) } });
  redirect("/onboarding/fssai");
}

export type FssaiResult = { errors: Partial<Record<"number" | "validUntil" | "certificate", string>> } | { error: string };

export async function saveFssai(input: unknown): Promise<FssaiResult> {
  const { setup, id, filling } = await mine();
  if (!mayEdit(setup, FSSAI_FILE)) return { error: NOT_NOW };
  const values = pickValues(input, FSSAI_FIELDS);
  const res = checkFssai(values, todayIST());
  const certificates = setup.customer.documents.filter((d) => d.kind === FSSAI_FILE);
  const errors = "errors" in res ? res.errors : res.data.hasFssai && !certificates.length ? { certificate: "Attach the certificate to continue" } : null;
  if (errors || "errors" in res) {
    await db.customer.update({ where: { id }, data: { setupDraft: draftWith(setup, "fssai", values) } });
    return { errors: errors ?? {} };
  }
  const { hasFssai, fssaiNumber, validUntil } = res.data;
  await db.$transaction(async (tx) => {
    await tx.customer.update({
      where: { id },
      data: {
        hasFssai,
        fssaiNumber,
        fssaiValidUntil: validUntil ? new Date(`${validUntil}T00:00:00+05:30`) : null,
        setupStep: 4,
        setupDraft: draftWith(setup, "fssai", undefined),
      },
    });
    await markFixed(tx, id, FSSAI_FILE);
  });
  if (!hasFssai) await dropFiles(certificates);
  revalidatePath("/onboarding", "layout");
  redirect(filling ? "/onboarding/review" : "/onboarding/status");
}

/** Sends the details to the team, the first time or after a fix. */
export async function sendDetails(agreed: boolean): Promise<Problem> {
  const { user, setup, id, filling } = await mine();
  const { customer, settings, missing } = setup;
  if (!filling && customer.onboarding !== "FIX_ASKED") redirect("/onboarding/status");
  if (filling && agreed !== true) return { error: "Tick the box to confirm your details are correct" };
  if (missing.length) return { error: `${missing[0].text} first` };
  if (customer.checks.some((c) => c.result === "FIX" && !c.fixedAt)) return { error: "Fix every item we marked, then send it again" };

  const sent = await db.$transaction(async (tx) => {
    // Guarded by the status, so two clicks send it once.
    const { count } = await tx.customer.updateMany({
      where: { id, onboarding: customer.onboarding },
      data: { onboarding: "SENT", sentAt: new Date(), ...(settings.opening === "auto" ? { portalOpen: true } : {}) },
    });
    if (!count) return false;
    // What was fixed gets checked again; what was fine stays fine.
    await tx.onboardingCheck.updateMany({ where: { customerId: id, result: "FIX" }, data: { result: null } });
    await logSetup(tx, id, filling ? `Details sent by ${user.name}` : `Fix sent by ${user.name}`);
    return true;
  });
  if (sent) await notifyPartner("partner.sent", id);
  revalidatePath("/", "layout");
  redirect("/onboarding/status");
}

/** A partner who said "not yet" adds their FSSAI number from their profile, once they are ordering. */
export async function addFssaiLater(input: unknown, certificate: unknown): Promise<FssaiResult | { ok: true }> {
  const { user, setup, id } = await mine();
  if (!user.customer.portalOpen || setup.customer.fssaiNumber) return { error: "Your FSSAI number is already saved. Message us on WhatsApp to change it." };
  const res = checkFssai({ ...pickValues(input, FSSAI_FIELDS), hasFssai: "yes" }, todayIST());
  const file = UploadedFileInput.safeParse(certificate);
  if ("errors" in res || !file.success) {
    return { errors: { ...("errors" in res ? res.errors : {}), ...(file.success ? {} : { certificate: "Attach the certificate" }) } };
  }
  const { fssaiNumber, validUntil } = res.data;
  const attached = await attachFile({ customerId: id, userId: user.id, kind: FSSAI_FILE, label: "FSSAI certificate", file: file.data });
  if (attached?.error) return { error: attached.error };
  await db.$transaction(async (tx) => {
    await tx.customer.update({ where: { id }, data: { hasFssai: true, fssaiNumber, fssaiValidUntil: validUntil ? new Date(`${validUntil}T00:00:00+05:30`) : null } });
    await logSetup(tx, id, `FSSAI number added by ${user.name}`);
  });
  await notifyPartner("partner.fssai_added", id, { note: `${fssaiKind(fssaiNumber!)} ${fssaiNumber}` });
  revalidatePath("/portal", "layout");
  return { ok: true };
}
