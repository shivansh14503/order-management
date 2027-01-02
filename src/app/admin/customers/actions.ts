"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { FORMS, type FormValues } from "@/lib/form-checks";
import { back, optStr, saving, str, type SaveResult } from "@/lib/forms";
import { saveParties } from "@/lib/party-save";
import { hashPassword } from "@/lib/password";

/** The customer page, on the tab the form was sent from (hidden "tab" field). */
function customerPath(fd: FormData, id: string) {
  const tab = str(fd, "tab");
  return `/admin/customers/${id}${/^[a-z]+$/.test(tab) ? `?tab=${tab}` : ""}`;
}

/** revalidatePath takes a path without a query string. */
const revalidate = (path: string) => revalidatePath(path.split("?")[0]);

/** The columns behind the customer form. */
const columns = ({ creditLimit, ...d }: FormValues<"customer">) => ({ ...d, creditLimitPaise: creditLimit, ...(d.fssaiNumber ? { hasFssai: true } : {}) });

export async function createCustomer(fd: FormData): Promise<SaveResult> {
  await requireRole("ADMIN", "STAFF");
  const form = FORMS.newCustomer(fd);
  if ("errors" in form) return form;
  const { billing, shipping, ...details } = form.data;
  const data = columns(details);
  return saving(async () => {
    const defaultTerm = data.paymentTermId ? null : await db.paymentTerm.findFirst({ where: { isDefault: true, active: true } });
    const c = await db.$transaction(async (tx) => {
      const created = await tx.customer.create({ data: { ...data, paymentTermId: data.paymentTermId ?? defaultTerm?.id } });
      await saveParties(tx, created.id, { billing, shipping });
      return created;
    });
    revalidate("/admin/customers");
    redirect(`/admin/customers/${c.id}?tab=access&ok=${encodeURIComponent("Customer added. Create their login here.")}`);
  });
}

export async function updateCustomer(fd: FormData): Promise<SaveResult> {
  await requireRole("ADMIN", "STAFF");
  const id = str(fd, "id");
  const form = FORMS.customer(fd);
  if ("errors" in form) return form;
  return saving(async () => {
    await db.customer.update({ where: { id }, data: { ...columns(form.data), active: fd.get("active") === "on" } });
    // A partner who was asked for an FSSAI number and has none any more is back to "not yet", and so is the hold on production.
    await db.customer.updateMany({ where: { id, fssaiNumber: null, hasFssai: true, origin: { not: "TEAM" } }, data: { hasFssai: false } });
    revalidate(`/admin/customers/${id}`);
    return { ok: "Details saved" };
  });
}

/** The customer's bill-to and default ship-to, which checkout starts with. */
export async function updateParties(fd: FormData): Promise<SaveResult> {
  await requireRole("ADMIN", "STAFF");
  const customerId = str(fd, "customerId");
  const form = FORMS.parties(fd);
  if ("errors" in form) return form;
  return saving(async () => {
    await db.$transaction((tx) => saveParties(tx, customerId, form.data));
    revalidate(`/admin/customers/${customerId}`);
    return { ok: "Bill to and ship to saved" };
  });
}

export async function addAddress(fd: FormData): Promise<SaveResult> {
  const user = await requireRole("ADMIN", "STAFF", "CUSTOMER");
  // Partners can only add to their own company.
  const customerId = user.role === "CUSTOMER" ? user.customer!.id : str(fd, "customerId");
  const form = FORMS.address(fd);
  if ("errors" in form) return form;
  return saving(async () => {
    const count = await db.address.count({ where: { customerId, isDefault: true } });
    await db.address.create({ data: { ...form.data, label: form.data.label ?? "Address", customerId, isDefault: count === 0 } });
    if (user.role === "CUSTOMER") {
      revalidate("/portal/profile");
      back("/portal/profile", { ok: "Address added" });
    }
    revalidate(`/admin/customers/${customerId}`);
    return { ok: "Address added" };
  });
}

export async function removeAddress(fd: FormData) {
  const user = await requireRole("ADMIN", "STAFF", "CUSTOMER");
  const customerId = user.role === "CUSTOMER" ? user.customer!.id : str(fd, "customerId");
  const path = user.role === "CUSTOMER" ? "/portal/profile" : customerPath(fd, customerId);
  await db.address.deleteMany({ where: { id: str(fd, "id"), customerId } });
  revalidate(path);
  back(path, { ok: "Address removed" });
}

export async function addSpecialRate(fd: FormData): Promise<SaveResult> {
  await requireRole("ADMIN");
  const customerId = str(fd, "customerId");
  const form = FORMS.specialRate(fd);
  if ("errors" in form) return form;
  const { ratePerKg, ...data } = form.data;
  return saving(async () => {
    await db.customerProductRate.create({ data: { ...data, customerId, ratePerKgPaise: ratePerKg } });
    revalidate(`/admin/customers/${customerId}`);
    return { ok: "Special rate saved" };
  });
}

export async function endSpecialRate(fd: FormData) {
  await requireRole("ADMIN");
  const customerId = str(fd, "customerId");
  await db.customerProductRate.updateMany({ where: { id: str(fd, "id"), customerId }, data: { effectiveTo: new Date() } });
  revalidate(customerPath(fd, customerId));
  back(customerPath(fd, customerId), { ok: "Special rate ended today" });
}

/** Create a login. Used for partner logins (customerId set) and team users. */
export async function createLogin(fd: FormData): Promise<SaveResult> {
  await requireRole("ADMIN");
  const customerId = optStr(fd, "customerId");
  const form = customerId ? FORMS.partnerLogin(fd) : FORMS.teamLogin(fd);
  if ("errors" in form) return form;
  const { password, ...login } = form.data;
  const passwordHash = await hashPassword(password);
  return saving(
    async () => {
      await db.user.create({ data: { role: "CUSTOMER", ...login, customerId, passwordHash } });
      revalidate(customerId ? `/admin/customers/${customerId}` : "/admin/settings");
      return { ok: `Login created for ${login.email}. Share the password with them privately.` };
    },
    { errors: { email: "That email already has a login" } },
  );
}

export async function setLoginActive(fd: FormData) {
  const me = await requireRole("ADMIN");
  const id = str(fd, "id");
  const customerId = optStr(fd, "customerId");
  const path = customerId ? customerPath(fd, customerId) : "/admin/settings";
  if (id === me.id) back(path, { error: "You can't switch off your own login" });
  await db.user.update({ where: { id }, data: { active: str(fd, "active") === "true" } });
  revalidate(path);
  back(path, { ok: "Login updated" });
}

export async function resetPassword(fd: FormData): Promise<SaveResult> {
  await requireRole("ADMIN");
  const form = FORMS.newPassword(fd);
  if ("errors" in form) return form;
  const passwordHash = await hashPassword(form.data.password);
  return saving(async () => {
    await db.user.update({ where: { id: str(fd, "id") }, data: { passwordHash } });
    return { ok: "Password changed. Share it with them privately." };
  });
}
