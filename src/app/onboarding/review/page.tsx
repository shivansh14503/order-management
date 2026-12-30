import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { CompanyDetails, FileLinks } from "@/components/onboarding/details";
import { SetupShell } from "@/components/onboarding/setup-shell";
import { ButtonLink } from "@/components/ui/button";
import { LeafCard } from "@/components/ui/leaf-card";
import { formatShortDay } from "@/lib/dates";
import { FSSAI_FILE, fssaiKind, lowerFirst } from "@/lib/onboarding";
import { openStep } from "@/lib/onboarding-page";
import { SendBox } from "./send-box";

export const metadata: Metadata = { title: "Review and send" };

export default async function ReviewStep() {
  const { setup } = await openStep("review");
  const { customer: c, missing } = setup;
  const checkFirst = setup.settings.opening === "check";
  const documents = c.documents.filter((d) => d.kind !== FSSAI_FILE);
  return (
    <SetupShell step="review" reached={c.setupStep} checkFirst={checkFirst} side={<SendBox checkFirst={checkFirst} ready={missing.length === 0} />}>
      <h2 className="text-[25px] text-leaf">4. Review and send</h2>
      {missing.length ? (
        <LeafCard tone="orange" className="flex flex-wrap items-center justify-between gap-3 py-4">
          <p className="text-[15px]">
            <b>Before you send:</b> {missing.map((m) => lowerFirst(m.text)).join(", ")}.
          </p>
          <ButtonLink href={`/onboarding/${missing[0].step}`} size="sm" className="min-h-11">
            Do it now
          </ButtonLink>
        </LeafCard>
      ) : null}
      <Block title="Company" href="/onboarding/company">
        <CompanyDetails customer={c} />
      </Block>
      <div className="grid gap-5 md:grid-cols-2">
        <Block title="Documents" href="/onboarding/documents">
          {documents.length ? <FileLinks files={documents} /> : <p className="text-[15px] text-ink/75">No files attached.</p>}
        </Block>
        <Block title="FSSAI" href="/onboarding/fssai">
          {c.fssaiNumber ? (
            <>
              <p className="mb-2 text-[15px]">
                {fssaiKind(c.fssaiNumber)} <b>{c.fssaiNumber}</b>
                {c.fssaiValidUntil ? <span className="block text-ink/75">Valid until {formatShortDay(c.fssaiValidUntil)}</span> : null}
              </p>
              <FileLinks files={c.documents.filter((d) => d.kind === FSSAI_FILE)} />
            </>
          ) : (
            <p className="text-[15px]">Not yet. You can add it later.</p>
          )}
        </Block>
      </div>
    </SetupShell>
  );
}

function Block({ title, href, children }: { title: string; href: string; children: ReactNode }) {
  return (
    <LeafCard tone="white" className="p-5 sm:p-7">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h3 className="text-[21px] text-ocean">{title}</h3>
        <Link href={href} aria-label={`Edit ${title}`} className="inline-flex min-h-11 items-center px-2 text-[15px] text-ocean underline underline-offset-[3px]">
          Edit
        </Link>
      </div>
      {children}
    </LeafCard>
  );
}
