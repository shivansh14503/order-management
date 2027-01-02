import type { Metadata } from "next";
import Link from "next/link";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import { setLoginActive } from "@/app/admin/customers/actions";
import { SaveForm } from "@/components/admin/save-form";
import { NewLoginForm, NewPasswordForm } from "@/components/customers/login-forms";
import { Button } from "@/components/ui/button";
import { Input, Label, StateSelect, Textarea } from "@/components/ui/inputs";
import { CardTitle, LeafCard } from "@/components/ui/leaf-card";
import { CodeInput, PhoneInput } from "@/components/ui/limited-input";
import { PageHeader } from "@/components/ui/page-header";
import { requirePageRole } from "@/lib/auth";
import { formatDay } from "@/lib/dates";
import { db } from "@/lib/db";
import { MAX_TEXT } from "@/lib/limits";
import { getSettings } from "@/lib/settings";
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
      <SaveForm check="company" action={saveCompany} className="flex flex-col gap-6">
        <LeafCard tone="white" id="company" className="scroll-mt-6">
          <CardTitle>Company &amp; GST</CardTitle>
          <p className="mt-1 text-sm text-ink/70">Printed on Tally vouchers. Your state decides CGST + SGST or IGST.</p>
          <div className="mt-4 grid items-start gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <Label text="Company name">
              <Input name="companyName" defaultValue={s.companyName} maxLength={MAX_TEXT.company} />
            </Label>
            <Label text="GSTIN">
              <CodeInput kind="gstin" name="gstin" defaultValue={s.gstin} />
            </Label>
            <Label text="State">
              <StateSelect name="state" defaultValue={s.state} />
            </Label>
            <Label text="Address" className="sm:col-span-2 lg:col-span-3">
              <Input name="address" defaultValue={s.address} />
            </Label>
            <Label text="Phone">
              <PhoneInput name="phone" defaultValue={s.phone} />
            </Label>
            <Label text="Email">
              <Input name="email" type="email" defaultValue={s.email} maxLength={MAX_TEXT.email} />
            </Label>
          </div>
        </LeafCard>

        <div className="grid gap-6 lg:grid-cols-2">
          <LeafCard tone="white" id="numbers" className="scroll-mt-6">
            <CardTitle>Order numbers</CardTitle>
            <p className="mt-1 text-sm text-ink/70">The start of every new order number, like {s.orderPrefix}2612-101.</p>
            <div className="mt-4 grid items-start gap-3 sm:grid-cols-2">
              <Label text="Pouch orders">
                <Input name="orderPrefix" defaultValue={s.orderPrefix} maxLength={12} />
              </Label>
              <Label text="Bulk orders">
                <Input name="bulkPrefix" defaultValue={s.bulkPrefix} maxLength={12} />
              </Label>
            </div>
          </LeafCard>
          <LeafCard tone="white" id="bulk" className="scroll-mt-6">
            <CardTitle>Bulk orders</CardTitle>
            <p className="mt-1 text-sm text-ink/70">How much a bulk buyer can order, in kg.</p>
            <div className="mt-4 grid items-start gap-3 sm:grid-cols-2">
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
          <div className="mt-4 flex flex-col gap-1">
            <ChipsInput name="paymentMethods" defaultValue={s.paymentMethods} placeholder="Bank transfer" aria-label="Payment methods" />
          </div>
        </LeafCard>

        <LeafCard tone="white" id="alerts" className="scroll-mt-6">
          <CardTitle>Team alerts</CardTitle>
          <p className="mt-1 text-sm text-ink/70">Who in your team gets alerts. Switch channels and messages on in Integrations.</p>
          <div className="mt-4 grid gap-3">
            <Label text="Emails">
              <ChipsInput name="teamAlertEmails" kind="email" defaultValue={s.teamAlertEmails} placeholder="orders@snobite.in" aria-label="Team alert emails" />
            </Label>
            <Label text="WhatsApp numbers">
              <ChipsInput name="teamAlertWhatsapp" kind="phone" defaultValue={s.teamAlertWhatsapp} placeholder="98765 43210" aria-label="Team alert WhatsApp numbers" />
            </Label>
          </div>
        </LeafCard>

        <LeafCard tone="white" id="terms" className="scroll-mt-6">
          <CardTitle>Order terms</CardTitle>
          <p className="mt-1 text-sm text-ink/70">Partners tick that they accept these when they place an order.</p>
          <div className="mt-4 flex flex-col gap-1">
            <Textarea name="orderTerms" defaultValue={s.orderTerms} aria-label="Order terms" />
          </div>
        </LeafCard>

        <div className="sticky bottom-4 z-10 flex justify-end">
          <Button type="submit" className="shadow-lg">
            Save settings
          </Button>
        </div>
      </SaveForm>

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
                  <NewPasswordForm userId={u.id} />
                </details>
              </span>
            </li>
          ))}
        </ul>
        <NewLoginForm />
      </LeafCard>
    </div>
  );
}
