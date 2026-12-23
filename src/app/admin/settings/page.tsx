import type { Metadata } from "next";
import Link from "next/link";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import { createLogin, resetPassword, setLoginActive } from "@/app/admin/customers/actions";
import { Button } from "@/components/ui/button";
import { Input, Label, Select, Textarea } from "@/components/ui/inputs";
import { CardTitle, LeafCard } from "@/components/ui/leaf-card";
import { PageHeader } from "@/components/ui/page-header";
import { requirePageRole } from "@/lib/auth";
import { formatDay } from "@/lib/dates";
import { db } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { INDIAN_STATES } from "@/lib/states";
import { ChipsInput } from "@/components/ui/chips-input";
import { saveCompany } from "./actions";

export const metadata: Metadata = { title: "Settings" };

const SECTIONS = [
  { id: "company", label: "Company & GST" },
  { id: "numbers", label: "Order numbers" },
  { id: "bulk", label: "Bulk orders" },
  { id: "payments", label: "Payments" },
  { id: "alerts", label: "Team alerts" },
  { id: "terms", label: "Order terms" },
  { id: "team", label: "Team" },
];

export default async function SettingsPage() {
  const me = await requirePageRole("ADMIN");
  const [s, team] = await Promise.all([
    getSettings(),
    db.user.findMany({ where: { role: { in: ["ADMIN", "STAFF"] } }, orderBy: { createdAt: "asc" } }),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Settings" />
      <nav aria-label="Settings sections" className="flex flex-wrap gap-2 text-[15px]">
        {SECTIONS.map((x) => (
          <a key={x.id} href={`#${x.id}`} className="rounded-pill bg-mint px-4 py-1.5 text-ink no-underline hover:bg-mint-strong/40">
            {x.label}
          </a>
        ))}
        <Link href="/admin/settings/partners" className="rounded-pill bg-leaf-deep px-4 py-1.5 text-white no-underline hover:bg-leaf-deep/90">
          Partner setup
        </Link>
      </nav>
      <form action={saveCompany} className="flex flex-col gap-6">
        <LeafCard tone="white" id="company" className="scroll-mt-6">
          <CardTitle>Company &amp; GST</CardTitle>
          <p className="mt-1 text-sm text-ink/70">Printed on Tally vouchers. Your state decides CGST + SGST or IGST.</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <Label text="Company name">
              <Input name="companyName" defaultValue={s.companyName} required />
            </Label>
            <Label text="GSTIN">
              <Input name="gstin" defaultValue={s.gstin} />
            </Label>
            <Label text="State">
              <Select name="state" defaultValue={s.state} required>
                {!INDIAN_STATES.includes(s.state as (typeof INDIAN_STATES)[number]) ? <option value={s.state}>{s.state || "Choose a state"}</option> : null}
                {INDIAN_STATES.map((st) => (
                  <option key={st}>{st}</option>
                ))}
              </Select>
            </Label>
            <Label text="Address" className="sm:col-span-2 lg:col-span-3">
              <Input name="address" defaultValue={s.address} />
            </Label>
            <Label text="Phone">
              <Input name="phone" defaultValue={s.phone} />
            </Label>
            <Label text="Email">
              <Input name="email" defaultValue={s.email} />
            </Label>
          </div>
        </LeafCard>

        <div className="grid gap-6 lg:grid-cols-2">
          <LeafCard tone="white" id="numbers" className="scroll-mt-6">
            <CardTitle>Order numbers</CardTitle>
            <p className="mt-1 text-sm text-ink/70">The start of every new order number, like {s.orderPrefix}2612-101.</p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <Label text="Pouch orders">
                <Input name="orderPrefix" defaultValue={s.orderPrefix} />
              </Label>
              <Label text="Bulk orders">
                <Input name="bulkPrefix" defaultValue={s.bulkPrefix} />
              </Label>
            </div>
          </LeafCard>
          <LeafCard tone="white" id="bulk" className="scroll-mt-6">
            <CardTitle>Bulk orders</CardTitle>
            <p className="mt-1 text-sm text-ink/70">How much a bulk buyer can order, in kg.</p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <Label text="Minimum (kg)">
                <Input name="bulkMinKg" defaultValue={s.bulkMinKg} inputMode="numeric" />
              </Label>
              <Label text="In steps of (kg)">
                <Input name="bulkStepKg" defaultValue={s.bulkStepKg} inputMode="numeric" />
              </Label>
            </div>
          </LeafCard>
        </div>

        <LeafCard tone="white" id="payments" className="scroll-mt-6">
          <CardTitle>Payments</CardTitle>
          <p className="mt-1 text-sm text-ink/70">The choices when you record a payment on an order. Type one and press Enter.</p>
          <div className="mt-4">
            <ChipsInput name="paymentMethods" defaultValue={s.paymentMethods} placeholder="Bank transfer" aria-label="Payment methods" />
          </div>
        </LeafCard>

        <LeafCard tone="white" id="alerts" className="scroll-mt-6">
          <CardTitle>Team alerts</CardTitle>
          <p className="mt-1 text-sm text-ink/70">Who in your team gets alerts. Switch channels and messages on in Integrations.</p>
          <div className="mt-4 grid gap-3">
            <Label text="Emails">
              <ChipsInput name="teamAlertEmails" type="email" defaultValue={s.teamAlertEmails} placeholder="orders@snobite.in" aria-label="Team alert emails" />
            </Label>
            <Label text="WhatsApp numbers">
              <ChipsInput name="teamAlertWhatsapp" type="tel" defaultValue={s.teamAlertWhatsapp} placeholder="+91" aria-label="Team alert WhatsApp numbers" />
            </Label>
          </div>
        </LeafCard>

        <LeafCard tone="white" id="terms" className="scroll-mt-6">
          <CardTitle>Order terms</CardTitle>
          <p className="mt-1 text-sm text-ink/70">Partners tick that they accept these when they place an order.</p>
          <Textarea name="orderTerms" defaultValue={s.orderTerms} aria-label="Order terms" className="mt-4 w-full" />
        </LeafCard>

        <div className="sticky bottom-4 z-10 flex justify-end">
          <Button type="submit" className="shadow-lg">
            Save settings
          </Button>
        </div>
      </form>

      <LeafCard tone="mint" id="team" className="scroll-mt-6">
        <CardTitle>Team logins</CardTitle>
        <p className="mt-1 text-sm">Admins can change masters, integrations and settings. Staff handle orders, artwork, payments and dispatch.</p>
        <ul className="mt-4 flex flex-col gap-3">
          {team.map((u) => (
            <li key={u.id} className="flex flex-wrap items-center justify-between gap-2 rounded-field bg-white px-4 py-3">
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
                    {u.active ? (
                      <ConfirmSubmit confirmLabel="Yes, switch off" question="They won't be able to log in.">
                        Switch off
                      </ConfirmSubmit>
                    ) : (
                      <Button type="submit" size="sm" variant="ghost">
                        Switch on
                      </Button>
                    )}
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
