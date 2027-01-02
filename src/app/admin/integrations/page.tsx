import type { Metadata } from "next";
import { Mail, MessageCircle, ReceiptIndianRupee } from "lucide-react";
import Link from "next/link";
import { InPlaceForm } from "@/components/admin/in-place-form";
import { SaveForm } from "@/components/admin/save-form";
import { TemplateBody } from "@/components/integrations/template-body";
import { Button, ButtonLink } from "@/components/ui/button";
import { SidePanel } from "@/components/ui/side-panel";
import { Beside, FieldBox, Input, Label, Select } from "@/components/ui/inputs";
import { CardTitle, LeafCard } from "@/components/ui/leaf-card";
import { PhoneInput } from "@/components/ui/limited-input";
import { PageHeader } from "@/components/ui/page-header";
import { TabLinks } from "@/components/ui/tabs";
import { Table, Td, Th } from "@/components/ui/table";
import { requirePageRole } from "@/lib/auth";
import { cn } from "@/lib/cn";
import { db } from "@/lib/db";
import { decryptJson } from "@/lib/integrations";
import { MAX_TEXT } from "@/lib/limits";
import { EVENT_LABEL, variablesFor, type NotifyEvent } from "@/lib/notify-events";
import { DEFAULT_TALLY } from "@/lib/tally";
import { saveIntegration, saveTemplate, testSend, toggleTemplate } from "./actions";

export const metadata: Metadata = { title: "Integrations" };

const TABS = [
  { key: "channels", label: "Email, WhatsApp & Tally" },
  { key: "templates", label: "Message templates" },
  { key: "log", label: "Delivery log" },
];

export default async function IntegrationsPage({ searchParams }: PageProps<"/admin/integrations">) {
  await requirePageRole("ADMIN");
  const sp = await searchParams;
  const tab = TABS.some((t) => t.key === sp.tab) ? (sp.tab as string) : "channels";
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Integrations" subtitle="Alerts only go out on channels that are switched on. Everything is logged either way." />
      <TabLinks tabs={TABS.map((t) => ({ ...t, href: `/admin/integrations?tab=${t.key}` }))} active={tab} />
      {tab === "channels" ? <Channels /> : tab === "templates" ? <Templates editId={typeof sp.edit === "string" ? sp.edit : null} /> : <Log />}
    </div>
  );
}

function SecretField({ name, label, saved }: { name: string; label: string; saved: boolean }) {
  return (
    <Label text={label}>
      <Input name={name} type="password" autoComplete="new-password" placeholder={saved ? "Saved (leave empty to keep it)" : "Not set"} />
    </Label>
  );
}

function OnOff({ on }: { on: boolean }) {
  return <span className={cn("rounded-pill px-3 py-0.5 text-xs", on ? "bg-leaf text-white" : "bg-ink/10")}>{on ? "On" : "Off"}</span>;
}

async function Channels() {
  const rows = await db.integration.findMany();
  const get = (k: "EMAIL" | "WHATSAPP" | "TALLY") => {
    const r = rows.find((x) => x.kind === k);
    // `saved` changes with every save. The boxes for secrets go by it, so that they are empty again after one.
    return { enabled: r?.enabled ?? false, provider: r?.provider ?? "", s: (r?.settings ?? {}) as Record<string, string>, secrets: decryptJson(r?.secretsEnc ?? null), saved: r?.updatedAt.toISOString() ?? "" };
  };
  const email = get("EMAIL");
  const wa = get("WHATSAPP");
  const tally = get("TALLY");
  const t = { ...DEFAULT_TALLY, ...tally.s };

  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <LeafCard tone="white">
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2">
            <Mail className="size-5" aria-hidden /> Email
          </CardTitle>
          <OnOff on={email.enabled} />
        </div>
        <SaveForm check="emailChannel" action={saveIntegration} className="mt-4 grid items-start gap-3 sm:grid-cols-2">
          <input type="hidden" name="kind" value="EMAIL" />
          <Label text="Provider">
            <Select name="provider" defaultValue={email.provider || "smtp"}>
              <option value="smtp">SMTP (Gmail, Zoho, any mail server)</option>
              <option value="resend">Resend</option>
            </Select>
          </Label>
          <Label text="From name">
            <Input name="fromName" maxLength={MAX_TEXT.medium} defaultValue={email.s.fromName ?? "SnoBite"} />
          </Label>
          <Label text="From email">
            <Input name="fromEmail" type="email" maxLength={MAX_TEXT.email} defaultValue={email.s.fromEmail ?? ""} />
          </Label>
          <Label text="Reply-to">
            <Input name="replyTo" type="email" maxLength={MAX_TEXT.email} defaultValue={email.s.replyTo ?? ""} />
          </Label>
          <Label text="SMTP host">
            <Input name="host" maxLength={MAX_TEXT.line} defaultValue={email.s.host ?? ""} placeholder="smtp.gmail.com" />
          </Label>
          <Label text="SMTP port">
            <Input name="port" inputMode="numeric" maxLength={5} defaultValue={email.s.port ?? "587"} />
          </Label>
          <Label text="SMTP user">
            <Input name="user" maxLength={MAX_TEXT.line} defaultValue={email.s.user ?? ""} />
          </Label>
          <SecretField key={`password ${email.saved}`} name="password" label="SMTP password" saved={!!email.secrets.password} />
          <SecretField key={`apiKey ${email.saved}`} name="apiKey" label="Resend API key" saved={!!email.secrets.apiKey} />
          <Beside>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="enabled" defaultChecked={email.enabled} className="size-4 accent-leaf" /> Send emails
            </label>
          </Beside>
          <Button type="submit" className="w-fit">
            Save email
          </Button>
        </SaveForm>
        <SaveForm check="testEmail" action={testSend} className="mt-4 flex flex-wrap items-start gap-2 border-t border-ink/10 pt-4">
          <input type="hidden" name="channel" value="EMAIL" />
          <FieldBox className="flex-1">
            <Input name="to" type="email" maxLength={MAX_TEXT.email} placeholder="Send a test to…" aria-label="Test email address" />
          </FieldBox>
          <Button type="submit" size="sm" variant="outline" className="min-h-[45px]!">
            Test send
          </Button>
        </SaveForm>
      </LeafCard>

      <LeafCard tone="white">
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2">
            <MessageCircle className="size-5" aria-hidden /> WhatsApp
          </CardTitle>
          <OnOff on={wa.enabled} />
        </div>
        <p className="mt-1 text-sm text-ink/70">
          Meta WhatsApp Cloud API. Every event needs a template approved by Meta: put its name on the event in Message templates. Partners only get
          WhatsApp alerts when they have agreed to them.
        </p>
        <SaveForm check="whatsappChannel" action={saveIntegration} className="mt-4 grid items-start gap-3 sm:grid-cols-2">
          <input type="hidden" name="kind" value="WHATSAPP" />
          <Label text="Phone number ID">
            <Input name="phoneNumberId" inputMode="numeric" maxLength={20} defaultValue={wa.s.phoneNumberId ?? ""} />
          </Label>
          <Label text="Business number (optional)">
            <PhoneInput name="businessNumber" defaultValue={wa.s.businessNumber ?? ""} />
          </Label>
          <SecretField key={wa.saved} name="accessToken" label="Access token" saved={!!wa.secrets.accessToken} />
          <Label text="Template language">
            <Input name="language" maxLength={10} defaultValue={wa.s.language || "en"} />
          </Label>
          <Label text="Template variables, in order" className="sm:col-span-2">
            <Input name="paramOrder" maxLength={MAX_TEXT.line} defaultValue={wa.s.paramOrder || "order_number"} placeholder="order_number,company,total" />
          </Label>
          <label className="flex min-h-[45px] items-center gap-2 text-sm">
            <input type="checkbox" name="enabled" defaultChecked={wa.enabled} className="size-4 accent-leaf" /> Send WhatsApp messages
          </label>
          <Button type="submit" className="w-fit">
            Save WhatsApp
          </Button>
        </SaveForm>
        <SaveForm check="testWhatsapp" action={testSend} className="mt-4 flex flex-wrap items-start gap-2 border-t border-ink/10 pt-4">
          <input type="hidden" name="channel" value="WHATSAPP" />
          <FieldBox className="flex-1">
            <PhoneInput name="to" placeholder="Phone for a test" aria-label="Test phone" />
          </FieldBox>
          <FieldBox className="flex-1">
            <Input name="templateName" maxLength={MAX_TEXT.line} placeholder="Approved template name" aria-label="Template name" />
          </FieldBox>
          <Button type="submit" size="sm" variant="outline" className="min-h-[45px]!">
            Test send
          </Button>
        </SaveForm>
      </LeafCard>

      <LeafCard tone="white" className="xl:col-span-2">
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2">
            <ReceiptIndianRupee className="size-5" aria-hidden /> Tally
          </CardTitle>
          <span className="rounded-pill bg-mint px-3 py-0.5 text-xs">XML export</span>
        </div>
        <p className="mt-1 text-sm text-ink/70">
          Each order page has a “Download Tally vouchers” link: a Sales voucher with GST (CGST + SGST in your state, IGST outside it) and a Receipt per
          payment, ready for Gateway of Tally → Import → Vouchers. Ledger names must match your Tally company exactly. The automatic push through an
          office agent comes later.
        </p>
        <SaveForm check="tallyChannel" action={saveIntegration} className="mt-4 grid items-start gap-3 sm:grid-cols-3">
          <input type="hidden" name="kind" value="TALLY" />
          <Label text="Tally company name">
            <Input name="company" maxLength={MAX_TEXT.medium} defaultValue={t.company} />
          </Label>
          <Label text="Sales ledger">
            <Input name="salesLedger" maxLength={MAX_TEXT.medium} defaultValue={t.salesLedger} />
          </Label>
          <Label text="Bank ledger (receipts)">
            <Input name="bankLedger" maxLength={MAX_TEXT.medium} defaultValue={t.bankLedger} />
          </Label>
          <Label text="CGST ledger">
            <Input name="cgstLedger" maxLength={MAX_TEXT.medium} defaultValue={t.cgstLedger} />
          </Label>
          <Label text="SGST ledger">
            <Input name="sgstLedger" maxLength={MAX_TEXT.medium} defaultValue={t.sgstLedger} />
          </Label>
          <Label text="IGST ledger">
            <Input name="igstLedger" maxLength={MAX_TEXT.medium} defaultValue={t.igstLedger} />
          </Label>
          <input type="hidden" name="enabled" value="on" />
          <Button type="submit" className="w-fit">
            Save Tally ledgers
          </Button>
        </SaveForm>
      </LeafCard>
    </div>
  );
}

const COLUMNS = [
  { channel: "EMAIL", audience: "CUSTOMER", label: "Email to partner" },
  { channel: "WHATSAPP", audience: "CUSTOMER", label: "WhatsApp to partner" },
  { channel: "EMAIL", audience: "TEAM", label: "Email to team" },
  { channel: "WHATSAPP", audience: "TEAM", label: "WhatsApp to team" },
] as const;

async function Templates({ editId }: { editId: string | null }) {
  const templates = await db.notificationTemplate.findMany({ orderBy: [{ event: "asc" }, { audience: "asc" }, { channel: "asc" }] });
  const events = (Object.keys(EVENT_LABEL) as NotifyEvent[]).filter((e) => templates.some((t) => t.event === e));
  const editing = editId ? templates.find((t) => t.id === editId) : undefined;
  const title = (t: (typeof templates)[number]) =>
    `${EVENT_LABEL[t.event as NotifyEvent] ?? t.event} · ${t.channel === "EMAIL" ? "Email" : "WhatsApp"} to ${t.audience === "TEAM" ? "SnoBite team" : "partner"}`;

  return (
    <LeafCard tone="white">
      <CardTitle>Which messages go out</CardTitle>
      <p className="mt-1 text-sm text-ink/70">Switch each message on or off, or open it to change the words. A message only sends when its channel is switched on too.</p>
      <Table className="mt-4">
        <thead>
          <tr>
            <Th>When</Th>
            {COLUMNS.map((c) => (
              <Th key={c.label} className="text-center">
                {c.label}
              </Th>
            ))}
          </tr>
        </thead>
        <tbody>
          {events.map((e) => (
            <tr key={e}>
              <Td>{EVENT_LABEL[e]}</Td>
              {COLUMNS.map((c) => {
                const t = templates.find((x) => x.event === e && x.channel === c.channel && x.audience === c.audience);
                return (
                  <Td key={c.label} className="text-center">
                    {t ? (
                      <span className="inline-flex items-center gap-3">
                        <InPlaceForm action={toggleTemplate}>
                          <input type="hidden" name="id" value={t.id} />
                          <input type="hidden" name="enabled" value={String(!t.enabled)} />
                          <button type="submit" role="switch" aria-checked={t.enabled} aria-label={`${title(t)}: ${t.enabled ? "on" : "off"}`} className={cn("relative inline-block h-6 w-11 rounded-full transition-colors", t.enabled ? "bg-leaf" : "bg-ink/20")}>
                            <span className={cn("absolute top-0.5 size-5 rounded-full bg-white shadow transition-all", t.enabled ? "left-[22px]" : "left-0.5")} />
                          </button>
                        </InPlaceForm>
                        <Link href={`/admin/integrations?tab=templates&edit=${t.id}`} scroll={false} className="text-sm text-ocean" aria-label={`Edit ${title(t)}`}>
                          Edit
                        </Link>
                      </span>
                    ) : (
                      <span className="text-ink/30" title="No message for this">
                        –
                      </span>
                    )}
                  </Td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </Table>

      {editing ? (
        <SidePanel title={title(editing)} closeHref="/admin/integrations?tab=templates">
          <SaveForm key={editing.id} check={editing.channel === "EMAIL" ? "emailTemplate" : "whatsappTemplate"} action={saveTemplate} className="flex flex-col gap-4">
            <input type="hidden" name="id" value={editing.id} />
            <input type="hidden" name="event" value={editing.event} />
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="enabled" defaultChecked={editing.enabled} className="size-4 accent-leaf" /> Send this message
            </label>
            {editing.channel === "EMAIL" ? (
              <Label text="Subject">
                <Input name="subject" maxLength={MAX_TEXT.line} defaultValue={editing.subject ?? ""} />
              </Label>
            ) : (
              <Label text="Approved Meta template name">
                <Input name="providerName" maxLength={MAX_TEXT.line} defaultValue={editing.providerName ?? ""} placeholder="e.g. order_dispatched" />
              </Label>
            )}
            <TemplateBody
              defaultValue={editing.body}
              variables={variablesFor(editing.event)}
              rows={editing.channel === "EMAIL" ? 8 : 4}
              subject={editing.channel === "EMAIL" ? (editing.subject ?? "") : undefined}
            />
            <div className="flex flex-wrap gap-3">
              <Button type="submit">Save message</Button>
              <ButtonLink href="/admin/integrations?tab=templates" variant="outline" scroll={false}>
                Cancel
              </ButtonLink>
            </div>
          </SaveForm>
        </SidePanel>
      ) : null}
    </LeafCard>
  );
}

async function Log() {
  const logs = await db.notificationLog.findMany({ orderBy: { createdAt: "desc" }, take: 150 });
  const tone = { SENT: "bg-mint text-leaf-deep", FAILED: "bg-strawberry", SKIPPED: "bg-ink/10" };
  return (
    <LeafCard tone="white">
      <CardTitle>Last 150 messages</CardTitle>
      <Table className="mt-3">
        <thead>
          <tr>
            <Th>When</Th>
            <Th>Event</Th>
            <Th>Channel</Th>
            <Th>To</Th>
            <Th>Status</Th>
            <Th>Message</Th>
          </tr>
        </thead>
        <tbody>
          {logs.map((l) => (
            <tr key={l.id}>
              <Td className="whitespace-nowrap text-xs">
                {new Intl.DateTimeFormat("en-IN", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Kolkata" }).format(l.createdAt)}
              </Td>
              <Td>{EVENT_LABEL[l.event as NotifyEvent] ?? l.event}</Td>
              <Td>{l.channel === "EMAIL" ? "Email" : "WhatsApp"}</Td>
              <Td className="text-sm">{l.recipient}</Td>
              <Td>
                <span className={cn("whitespace-nowrap rounded-pill px-2 py-0.5 text-xs", tone[l.status])} title={l.error ?? undefined}>
                  {l.status === "SKIPPED" ? "Not sent" : l.status === "SENT" ? "Sent" : "Failed"}
                </span>
                {l.error ? <span className="block text-xs text-ink/60">{l.error}</span> : null}
              </Td>
              <Td className="max-w-sm truncate text-xs text-ink/70" title={l.body}>
                {l.body}
              </Td>
            </tr>
          ))}
        </tbody>
      </Table>
    </LeafCard>
  );
}
