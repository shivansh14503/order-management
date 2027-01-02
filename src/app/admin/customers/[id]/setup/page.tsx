import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, ExternalLink } from "lucide-react";
import type { ReactNode } from "react";
import { CompanyDetails, DetailList, FileLinks } from "@/components/onboarding/details";
import { StepBars } from "@/components/onboarding/setup-shell";
import { Button, ButtonLink } from "@/components/ui/button";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import { CardTitle, LeafCard } from "@/components/ui/leaf-card";
import { requirePageRole } from "@/lib/auth";
import { cn } from "@/lib/cn";
import { formatMoment, formatShortDay } from "@/lib/dates";
import { db } from "@/lib/db";
import { FSSAI_FILE, fssaiKind, SETUP_STATUS } from "@/lib/onboarding";
import { getSetup, type SetupData, type SetupItem } from "@/lib/onboarding-data";
import { declinePartner, restorePartner } from "../../setup-actions";
import { CheckForm, CheckItem } from "./check-form";

export const metadata: Metadata = { title: "Check a partner" };

const LIST = "/admin/customers?list=setup";

export default async function CheckPartnerPage({ params }: PageProps<"/admin/customers/[id]/setup">) {
  const me = await requirePageRole("ADMIN", "STAFF");
  const { id } = await params;
  const [setup, events, users, terms] = await Promise.all([
    getSetup(id),
    db.onboardingEvent.findMany({ where: { customerId: id }, orderBy: { createdAt: "desc" }, take: 30 }),
    db.user.findMany({ where: { customerId: id }, orderBy: { createdAt: "asc" }, select: { email: true, emailConfirmed: true } }),
    db.paymentTerm.findMany({ where: { OR: [{ active: true }, { customers: { some: { id } } }] }, orderBy: { name: "asc" } }),
  ]);
  if (!setup) notFound();
  const c = setup.customer;
  if (c.onboarding === "APPROVED") redirect(`/admin/customers/${id}`);
  const status = SETUP_STATUS[c.onboarding];
  const checking = c.onboarding === "SENT" || c.onboarding === "FIX_ASKED";
  const unconfirmed = users.filter((u) => !u.emailConfirmed);

  const activity = (
    <>
      <LeafCard tone="white">
        <CardTitle>Activity</CardTitle>
        <ol className="mt-3 flex flex-col gap-3.5 text-[15px]">
          {events.map((e, i) => (
            <li key={e.id} className="flex gap-3">
              <span aria-hidden className={cn("mt-1.5 size-3 shrink-0 rounded-full", i === 0 ? "bg-leaf" : "bg-mint")} />
              <span className="min-w-0 [overflow-wrap:anywhere]">
                {e.text}
                <span className="block text-sm text-ink/70">{formatMoment(e.createdAt)}</span>
              </span>
            </li>
          ))}
        </ol>
      </LeafCard>
      {c.onboarding !== "DECLINED" && !c.portalOpen ? (
        <form action={declinePartner} className="px-2">
          <input type="hidden" name="id" value={c.id} />
          <ConfirmSubmit confirmLabel="Yes, turn down" question="They won’t be able to log in.">
            Turn down this partner
          </ConfirmSubmit>
        </form>
      ) : null}
    </>
  );

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <Link href={LIST} className="inline-flex min-h-11 items-center gap-1.5 self-start text-[15px] text-ocean no-underline hover:underline">
          <ArrowLeft className="size-4" aria-hidden /> Being set up
        </Link>
        <div className="flex flex-wrap items-center gap-3.5">
          <h1 className="text-[27px] text-leaf">{c.companyName || c.contactName || c.email}</h1>
          <span className={cn("rounded-pill px-3 py-0.5 text-[13px]", status.tone)}>{status.label}</span>
        </div>
      </div>

      {unconfirmed.length ? (
        <LeafCard tone="pineapple" className="py-4 text-[15px]">
          <b>Email not confirmed.</b> They signed up while email was switched off, so nobody has checked that {unconfirmed.map((u) => u.email).join(", ")} is theirs. Call or message them before you approve.
        </LeafCard>
      ) : null}
      {c.onboarding === "FIX_ASKED" ? (
        <LeafCard tone="orange" className="flex flex-wrap items-center justify-between gap-3 py-4">
          <p className="text-[15px]">
            <b>Waiting for them to send the fix.</b> You can still change your check below.
          </p>
          <ButtonLink href={`${LIST}&remind=${c.id}`} variant="outline" size="sm" className="min-h-11">
            Remind them
          </ButtonLink>
        </LeafCard>
      ) : null}

      {checking ? (
        <CheckForm
          // A new check starts when they send again or the verdicts change.
          key={`${c.onboarding}-${c.sentAt?.getTime()}-${c.checks.map((x) => x.updatedAt.getTime()).join()}`}
          id={c.id}
          terms={terms}
          approved={c.portalOpen}
          start={Object.fromEntries(setup.items.map((i) => [i.key, { verdict: i.check?.result ?? "", note: i.check?.result === "FIX" ? (i.check.note ?? "") : "" }]))}
          defaults={{ type: c.type, paymentTermId: c.paymentTermId ?? "", creditLimit: c.creditLimitPaise != null ? String(c.creditLimitPaise / 100) : "" }}
          left={<Sent setup={setup} />}
          right={activity}
        />
      ) : (
        <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
          <div className="flex min-w-0 flex-col gap-5">
            <Unfinished setup={setup} isAdmin={me.role === "ADMIN"} />
          </div>
          <div className="flex min-w-0 flex-col gap-5">{activity}</div>
        </div>
      )}
    </div>
  );
}

const again = (i: SetupItem | undefined) => (i?.check && i.check.result === null ? i.check.note : null);

/** What they sent, part by part, each with its verdict buttons. */
function Sent({ setup }: { setup: SetupData }) {
  const { customer: c, items } = setup;
  const company = items.find((i) => i.key === "company")!;
  const fssai = items.find((i) => i.key === FSSAI_FILE);
  const documents = items.filter((i) => i !== company && i !== fssai);
  return (
    <>
      <LeafCard tone="white">
        <CardTitle className="mb-3">Company</CardTitle>
        <CompanyDetails customer={c} />
        <ul className="mt-4 border-t border-ink/[0.08]">
          <CheckItem item="company" title="Company details" detail={c.gstin ? "Name, GSTIN and addresses" : "Name, PAN and addresses"} was={again(company)} />
        </ul>
      </LeafCard>
      <LeafCard tone="white">
        <CardTitle>Documents</CardTitle>
        {documents.length ? (
          <ul className="divide-y divide-ink/[0.08]">
            {documents.map((i) => (
              <CheckItem key={i.key} item={i.key} title={i.title} detail={i.files.length ? <FileLinks files={i.files} /> : "No file"} was={again(i)} />
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-[15px] text-ink/70">No files attached.</p>
        )}
      </LeafCard>
      {fssai ? (
        <LeafCard tone="white">
          <CardTitle className="mb-3.5">FSSAI</CardTitle>
          {c.fssaiNumber ? (
            <div className="flex flex-wrap gap-6">
              <CertificatePreview file={fssai.files[0]} />
              <div className="flex min-w-0 flex-[1_1_280px] flex-col gap-3">
                <span>
                  <span className="text-sm text-ink/70">{fssaiKind(c.fssaiNumber)}</span>
                  <b className="block text-[21px] tracking-[1px]">{c.fssaiNumber}</b>
                </span>
                <DetailList
                  rows={[
                    ["Certificate", <FileLinks key="f" files={fssai.files} />],
                    ["Valid until", c.fssaiValidUntil ? formatShortDay(c.fssaiValidUntil) : "No date on it"],
                  ]}
                />
                <a href="https://foscos.fssai.gov.in/" target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-1.5 self-start text-[15px] text-ocean underline underline-offset-[3px]">
                  Check this number on FoSCoS <ExternalLink className="size-4" aria-hidden />
                </a>
              </div>
            </div>
          ) : (
            <p className="text-[15px]">
              They answered <b>“No, not yet”</b>. {{ hold: "They can order, and production is held until they add the number.", block: "They can’t order until they add the number.", free: "They can order without it." }[setup.settings.noFssai]}
            </p>
          )}
          <ul className="mt-3 border-t border-ink/[0.08]">
            <CheckItem item={FSSAI_FILE} title="FSSAI" detail={c.fssaiNumber ? "Number and certificate match" : "No number yet"} was={again(fssai)} />
          </ul>
        </LeafCard>
      ) : null}
    </>
  );
}

function CertificatePreview({ file }: { file: SetupItem["files"][number] | undefined }) {
  if (!file) return null;
  const src = `/api/files/${file.fileKey}`;
  return (
    <a href={src} target="_blank" rel="noreferrer" aria-label={`Open ${file.fileName}`} className="relative block h-[245px] w-[190px] shrink-0 overflow-hidden border border-ink/20 bg-white">
      {file.mimeType === "application/pdf" ? (
        // The browser's own PDF viewer, without its toolbar. The link sits on top so a click opens the file.
        <>
          <iframe src={`${src}#toolbar=0&navpanes=0&view=FitH`} title="Preview of the FSSAI certificate" tabIndex={-1} className="pointer-events-none size-full" loading="lazy" />
          <span className="absolute inset-0" />
        </>
      ) : (
        // Private files are served by /api/files after a permission check, so next/image can't fetch them.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="Preview of the FSSAI certificate" className="size-full object-contain" />
      )}
    </a>
  );
}

/** Not sent yet, or turned down: what there is so far, read only. */
function Unfinished({ setup, isAdmin }: { setup: SetupData; isAdmin: boolean }) {
  const { customer: c, items } = setup;
  const files = c.documents;
  const text: ReactNode =
    c.onboarding === "INVITED"
      ? "They haven’t logged in yet."
      : c.onboarding === "DECLINED"
        ? "You turned this partner down, so they can’t log in."
        : `They’re on step ${c.setupStep} of 4. You can check their details once they send them.`;
  return (
    <>
      <LeafCard tone={c.onboarding === "DECLINED" ? "strawberry" : "mint"} className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0 flex-[1_1_240px]">
          <p className="text-[15px]">{text}</p>
          {c.onboarding === "FILLING" ? <StepBars done={c.setupStep - 1} className="mt-2 max-w-[200px]" /> : null}
        </div>
        {c.onboarding === "DECLINED" ? (
          <form action={restorePartner}>
            <input type="hidden" name="id" value={c.id} />
            <Button type="submit" variant="outline" size="sm" className="min-h-11">
              Bring them back
            </Button>
          </form>
        ) : c.onboarding === "INVITED" && !isAdmin ? null : (
          <ButtonLink href={`${LIST}&${c.onboarding === "INVITED" ? "resend" : "remind"}=${c.id}`} variant="outline" size="sm" className="min-h-11">
            {c.onboarding === "INVITED" ? "Send login again" : "Remind them"}
          </ButtonLink>
        )}
      </LeafCard>
      <LeafCard tone="white">
        <CardTitle className="mb-3">So far</CardTitle>
        <CompanyDetails customer={c} />
        {files.length ? (
          <div className="mt-4 border-t border-ink/[0.08] pt-4">
            <FileLinks files={files} />
          </div>
        ) : null}
        {items.some((i) => i.key === FSSAI_FILE) ? <p className="mt-3 text-[15px]">FSSAI: {c.fssaiNumber ?? "Not yet"}</p> : null}
      </LeafCard>
    </>
  );
}
