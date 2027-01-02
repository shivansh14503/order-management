"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { back, dateIST, optStr, paise, str } from "@/lib/forms";
import { PAN_RE } from "@/lib/onboarding";
import { GSTIN_RE as GSTIN } from "@/lib/party";
import { readParties, saveParties } from "@/lib/party-save";
import { hashPassword } from "@/lib/password";

/** The customer page, on the tab the form was sent from (hidden "tab" field). */
function customerPath(fd: FormData, id: string) {
  const tab = str(fd, "tab");
  return `/admin/customers/${id}${/^[a-z]+$/.test(tab) ? `?tab=${tab}` : ""}`;
}

/** revalidatePath takes a path without a query string. */
const revalidate = (path: string) => revalidatePath(path.split("?")[0]);

function customerFields(fd: FormData, path: string) {
  const companyName = str(fd, "companyName");
  if (!companyName) back(path, { error: "Company name is required" });
  const gstin = optStr(fd, "gstin")?.toUpperCase() ?? null;
  if (gstin && !GSTIN.test(gstin)) back(path, { error: "That GSTIN doesn't look right (15 characters, like 06ABCDE1234F1Z5)" });
  const pan = optStr(fd, "pan")?.toUpperCase() ?? null;
  if (pan && !PAN_RE.test(pan)) back(path, { error: "That PAN doesn't look right (10 characters, like ABCDE1234F)" });
  const fssaiNumber = optStr(fd, "fssaiNumber");
  if (fssaiNumber && !/^\d{14}$/.test(fssaiNumber)) back(path, { error: "An FSSAI number has 14 digits" });
  const limitRaw = str(fd, "creditLimit");
  const creditLimitPaise = limitRaw ? paise(fd, "creditLimit") : null;
  if (limitRaw && creditLimitPaise == null) back(path, { error: "Credit limit must be an amount in rupees" });
  const type = str(fd, "type") === "BULK" ? "BULK" : "WHITE_LABEL";
  return {
    companyName,
    contactName: optStr(fd, "contactName"),
    email: optStr(fd, "email")?.toLowerCase() ?? null,
    phone: optStr(fd, "phone"),
    whatsappOptIn: fd.get("whatsappOptIn") === "on",
    gstin,
    pan,
    fssaiNumber,
    ...(fssaiNumber ? { hasFssai: true } : {}),
    type: type as "BULK" | "WHITE_LABEL",
    paymentTermId: optStr(fd, "paymentTermId"),
    creditLimitPaise,
    notes: optStr(fd, "notes"),
  };
}

export async function createCustomer(fd: FormData) {
  await requireRole("ADMIN", "STAFF");
  const data = customerFields(fd, "/admin/customers?add=1");
  const defaultTerm = data.paymentTermId ? null : await db.paymentTerm.findFirst({ where: { isDefault: true, active: true } });
  const parties = readParties(fd);
  if ("error" in parties) back("/admin/customers?add=1", { error: parties.error });
  const c = await db.$transaction(async (tx) => {
    const created = await tx.customer.create({ data: { ...data, paymentTermId: data.paymentTermId ?? defaultTerm?.id } });
    await saveParties(tx, created.id, parties);
    return created;
  });
  revalidate("/admin/customers");
  redirect(`/admin/customers/${c.id}?tab=access&ok=${encodeURIComponent("Customer added. Create their login here.")}`);
}

export async function updateCustomer(fd: FormData) {
  await requireRole("ADMIN", "STAFF");
  const id = str(fd, "id");
  const path = customerPath(fd, id);
  await db.customer.update({ where: { id }, data: { ...customerFields(fd, path), active: fd.get("active") === "on" } });
  // A partner who was asked for an FSSAI number and has none any more is back to "not yet", and so is the hold on production.
  await db.customer.updateMany({ where: { id, fssaiNumber: null, hasFssai: true, origin: { not: "TEAM" } }, data: { hasFssai: false } });
  revalidate(path);
  back(path, { ok: "Details saved" });
}

/** The customer's bill-to and default ship-to, which checkout starts with. */
export async function updateParties(fd: FormData) {
  await requireRole("ADMIN", "STAFF");
  const customerId = str(fd, "customerId");
  const path = customerPath(fd, customerId);
  const parties = readParties(fd);
  if ("error" in parties) back(path, { error: parties.error });
  await db.$transaction((tx) => saveParties(tx, customerId, parties));
  revalidate(path);
  back(path, { ok: "Bill to and ship to saved" });
}

export async function addAddress(fd: FormData) {
  const user = await requireRole("ADMIN", "STAFF", "CUSTOMER");
  // Partners can only add to their own company.
  const customerId = user.role === "CUSTOMER" ? user.customer!.id : str(fd, "customerId");
  const path = user.role === "CUSTOMER" ? "/portal/profile" : customerPath(fd, customerId);
  const data = {
    label: str(fd, "label") || "Address",
    line1: str(fd, "line1"),
    line2: optStr(fd, "line2"),
    city: str(fd, "city"),
    state: str(fd, "state"),
    pincode: str(fd, "pincode"),
    phone: optStr(fd, "phone"),
  };
  if (!data.line1 || !data.city || !data.state || !/^\d{6}$/.test(data.pincode)) {
    back(path, { error: "Address needs a street, city, state and a 6-digit PIN code" });
  }
  const count = await db.address.count({ where: { customerId, isDefault: true } });
  await db.address.create({ data: { ...data, customerId, isDefault: count === 0 } });
  revalidate(path);
  back(path, { ok: "Address added" });
}

export async function removeAddress(fd: FormData) {
  const user = await requireRole("ADMIN", "STAFF", "CUSTOMER");
  const customerId = user.role === "CUSTOMER" ? user.customer!.id : str(fd, "customerId");
  const path = user.role === "CUSTOMER" ? "/portal/profile" : customerPath(fd, customerId);
  await db.address.deleteMany({ where: { id: str(fd, "id"), customerId } });
  revalidate(path);
  back(path, { ok: "Address removed" });
}

export async function addSpecialRate(fd: FormData) {
  await requireRole("ADMIN");
  const customerId = str(fd, "customerId");
  const path = customerPath(fd, customerId);
  const rate = paise(fd, "ratePerKg");
  const from = dateIST(fd, "effectiveFrom");
  const to = str(fd, "effectiveTo") ? dateIST(fd, "effectiveTo") : null;
  if (!rate || !from) back(path, { error: "Special rates need a rate per kg and a start date" });
  if (to && to <= from) back(path, { error: "The end date must be after the start date" });
  await db.customerProductRate.create({
    data: { customerId, productId: str(fd, "productId"), ratePerKgPaise: rate, effectiveFrom: from, effectiveTo: to },
  });
  revalidate(path);
  back(path, { ok: "Special rate saved" });
}

export async function endSpecialRate(fd: FormData) {
  await requireRole("ADMIN");
  const customerId = str(fd, "customerId");
  await db.customerProductRate.updateMany({ where: { id: str(fd, "id"), customerId }, data: { effectiveTo: new Date() } });
  revalidate(customerPath(fd, customerId));
  back(customerPath(fd, customerId), { ok: "Special rate ended today" });
}

/** Create a login. Used for partner logins (customerId set) and team users. */
export async function createLogin(fd: FormData) {
  await requireRole("ADMIN");
  const customerId = optStr(fd, "customerId");
  const path = customerId ? customerPath(fd, customerId) : "/admin/settings";
  const email = str(fd, "email").toLowerCase();
  const name = str(fd, "name");
  const password = str(fd, "password");
  const role = customerId ? "CUSTOMER" : str(fd, "role") === "ADMIN" ? "ADMIN" : "STAFF";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !name) back(path, { error: "Enter a name and a valid email" });
  if (password.length < 10) back(path, { error: "Passwords need at least 10 characters" });
  try {
    await db.user.create({
      data: { email, name, phone: optStr(fd, "phone"), role, customerId, passwordHash: await hashPassword(password) },
    });
  } catch (e) {
    if ((e as { code?: string }).code === "P2002") back(path, { error: `${email} already has a login` });
    throw e;
  }
  revalidate(path);
  back(path, { ok: `Login created for ${email}. Share the password with them privately.` });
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

export async function resetPassword(fd: FormData) {
  await requireRole("ADMIN");
  const id = str(fd, "id");
  const customerId = optStr(fd, "customerId");
  const path = customerId ? customerPath(fd, customerId) : "/admin/settings";
  const password = str(fd, "password");
  if (password.length < 10) back(path, { error: "Passwords need at least 10 characters" });
  await db.user.update({ where: { id }, data: { passwordHash: await hashPassword(password) } });
  back(path, { ok: "Password changed. Share it with them privately." });
}
