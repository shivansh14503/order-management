import type { Metadata } from "next";
import { createLogin, resetPassword, setLoginActive } from "@/app/admin/customers/actions";
import { Button } from "@/components/ui/button";
import { Flash } from "@/components/ui/flash";
import { Input, Label, Select, Textarea } from "@/components/ui/inputs";
import { CardTitle, LeafCard } from "@/components/ui/leaf-card";
import { PageHeader } from "@/components/ui/page-header";
import { requirePageRole } from "@/lib/auth";
import { formatDay } from "@/lib/dates";
import { db } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { saveCompany } from "./actions";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage({ searchParams }: PageProps<"/admin/settings">) {
  const me = await requirePageRole("ADMIN");
  const [sp, s, team] = await Promise.all([
    searchParams,
    getSettings(),
    db.user.findMany({ where: { role: { in: ["ADMIN", "STAFF"] } }, orderBy: { createdAt: "asc" } }),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Settings" />
      <Flash ok={sp.ok} error={sp.error} />
      <LeafCard tone="white">
        <CardTitle>Company</CardTitle>
        <form action={saveCompany} className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Label text="Company name">
            <Input name="companyName" defaultValue={s.companyName} required />
          </Label>
          <Label text="GSTIN">
            <Input name="gstin" defaultValue={s.gstin} />
          </Label>
          <Label text="State (for CGST/SGST vs IGST)">
            <Input name="state" defaultValue={s.state} required />
          </Label>
          <Label text="Address" className="sm:col-span-2">
            <Input name="address" defaultValue={s.address} />
          </Label>
          <Label text="Order number prefix">
            <Input name="orderPrefix" defaultValue={s.orderPrefix} />
          </Label>
          <Label text="Bulk order prefix">
            <Input name="bulkPrefix" defaultValue={s.bulkPrefix} />
          </Label>
          <Label text="Bulk minimum (kg)">
            <Input name="bulkMinKg" defaultValue={s.bulkMinKg} />
          </Label>
          <Label text="Bulk step (kg)">
            <Input name="bulkStepKg" defaultValue={s.bulkStepKg} />
          </Label>
          <Label text="Phone">
            <Input name="phone" defaultValue={s.phone} />
          </Label>
          <Label text="Email">
            <Input name="email" defaultValue={s.email} />
          </Label>
          <Label text="Payment methods (comma separated)">
            <Input name="paymentMethods" defaultValue={s.paymentMethods} required />
          </Label>
          <Label text="Team alert emails (comma separated)" className="sm:col-span-2 lg:col-span-3">
            <Input name="teamAlertEmails" defaultValue={s.teamAlertEmails} />
          </Label>
          <Label text="Team alert WhatsApp numbers (comma separated)" className="sm:col-span-2 lg:col-span-3">
            <Input name="teamAlertWhatsapp" defaultValue={s.teamAlertWhatsapp} />
          </Label>
          <Label text="Terms partners accept when ordering" className="sm:col-span-2 lg:col-span-3">
            <Textarea name="orderTerms" defaultValue={s.orderTerms} />
          </Label>
          <Button type="submit" className="w-fit">
            Save settings
          </Button>
        </form>
      </LeafCard>

      <LeafCard tone="mint">
        <CardTitle>Team logins</CardTitle>
        <p className="mt-1 text-sm">Admins can change masters, integrations and settings. Staff handle orders, artwork, payments and dispatch.</p>
        <ul className="mt-4 flex flex-col gap-3">
          {team.map((u) => (
            <li key={u.id} className="flex flex-wrap items-center justify-between gap-2 rounded-[20px] bg-white px-4 py-3">
              <span>
                <b>{u.name}</b> <span className="text-sm text-ink/70">{u.email}</span>
                <span className="block text-xs text-ink/60">
                  {u.role === "ADMIN" ? "Admin" : "Staff"} · {u.active ? "active" : "switched off"} · last login {u.lastLoginAt ? formatDay(u.lastLoginAt) : "never"}
                </span>
              </span>
              <span className="flex flex-wrap items-center gap-2">
                {u.id !== me.id ? (
                  <form action={setLoginActive}>
                    <input type="hidden" name="id" value={u.id} />
                    <input type="hidden" name="active" value={String(!u.active)} />
                    <Button type="submit" size="sm" variant="ghost">
                      {u.active ? "Switch off" : "Switch on"}
                    </Button>
                  </form>
                ) : null}
                <details>
                  <summary className="cursor-pointer text-sm text-ocean">New password</summary>
                  <form action={resetPassword} className="mt-2 flex gap-2">
                    <input type="hidden" name="id" value={u.id} />
                    <Input name="password" type="text" minLength={10} placeholder="10+ characters" aria-label="New password" required />
                    <Button type="submit" size="sm">
                      Set
                    </Button>
                  </form>
                </details>
              </span>
            </li>
          ))}
        </ul>
        <form action={createLogin} className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
          <Input name="name" placeholder="Name" aria-label="Name" required />
          <Input name="email" type="email" placeholder="Email" aria-label="Email" required />
          <Input name="password" type="text" minLength={10} placeholder="Password (10+ characters)" aria-label="Password" required />
          <Select name="role" aria-label="Role" defaultValue="STAFF">
            <option value="STAFF">Staff</option>
            <option value="ADMIN">Admin</option>
          </Select>
          <Button type="submit" size="sm">
            Add team member
          </Button>
        </form>
      </LeafCard>
    </div>
  );
}
