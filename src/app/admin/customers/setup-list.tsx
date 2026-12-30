import Link from "next/link";
import { StepBars } from "@/components/onboarding/setup-shell";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { LeafCard } from "@/components/ui/leaf-card";
import { SidePanel } from "@/components/ui/side-panel";
import { Table, Td, Th } from "@/components/ui/table";
import { cn } from "@/lib/cn";
import { appUrl } from "@/lib/app-url";
import { formatShortDay } from "@/lib/dates";
import { db } from "@/lib/db";
import { waNumber } from "@/lib/integrations";
import { BEING_SET_UP, SETUP_STATUS, type OnboardingStatus } from "@/lib/onboarding";
import { MessageBox, ResendForm } from "./login-panels";

const LIST = "/admin/customers?list=setup";
// Who needs the team first.
const ORDER: OnboardingStatus[] = ["SENT", "FIX_ASKED", "FILLING", "INVITED"];

/** The "Being set up" tab: partners who are filling in their details or waiting to be checked. */
export async function SetupList({ declined, panel, isAdmin }: { declined: boolean; panel: { remind?: string; resend?: string }; isAdmin: boolean }) {
  const [rows, declinedCount] = await Promise.all([
    db.customer.findMany({
      where: { onboarding: declined ? "DECLINED" : { in: [...BEING_SET_UP] } },
      orderBy: { createdAt: "desc" },
      include: { _count: { select: { documents: true } }, checks: { where: { result: "FIX" }, select: { note: true } } },
    }),
    db.customer.count({ where: { onboarding: "DECLINED" } }),
  ]);
  rows.sort((a, b) => ORDER.indexOf(a.onboarding) - ORDER.indexOf(b.onboarding));
  const open = rows.find((r) => r.id === (panel.remind ?? panel.resend));

  return (
    <>
      <LeafCard tone="white">
        {rows.length === 0 ? (
          <EmptyState title={declined ? "Nobody has been turned down" : "Nobody is being set up"}>
            {declined ? null : "Partners who sign up, or who you invite, show here until you approve them."}
          </EmptyState>
        ) : (
          <Table className="min-w-[860px]">
            <thead>
              <tr>
                <Th>Company</Th>
                <Th>Joined</Th>
                <Th>Progress</Th>
                <Th>FSSAI</Th>
                <Th>Files</Th>
                <Th>Status</Th>
                <Th>
                  <span className="sr-only">Action</span>
                </Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => {
                const status = SETUP_STATUS[c.onboarding];
                const sent = c.onboarding === "SENT" || c.onboarding === "FIX_ASKED";
                const done = sent ? 4 : c.onboarding === "INVITED" ? 0 : c.setupStep - 1;
                return (
                  <tr key={c.id}>
                    <Td>
                      <Link href={`/admin/customers/${c.id}/setup`} className="font-bold text-ocean no-underline hover:underline">
                        {c.companyName || c.contactName || c.email}
                      </Link>
                      <span className="block text-sm text-ink/70">{c.companyName ? c.contactName : "No company name yet"}</span>
                    </Td>
                    <Td className="whitespace-nowrap">
                      {c.origin === "SIGNED_UP" ? "Signed up" : "Invited"}
                      <span className="block text-sm text-ink/70">{formatShortDay(c.createdAt)}</span>
                    </Td>
                    <Td>
                      {sent ? "All sent" : c.onboarding === "INVITED" ? "Not logged in yet" : `Step ${c.setupStep} of 4`}
                      <StepBars done={done} className="mt-1.5 max-w-[120px]" />
                    </Td>
                    <Td>{c.fssaiNumber ?? (c.hasFssai === false ? "Not yet" : "–")}</Td>
                    <Td>{c._count.documents || "–"}</Td>
                    <Td>
                      <span className={cn("whitespace-nowrap rounded-pill px-3 py-1 text-[13px]", status.tone)}>{status.label}</span>
                    </Td>
                    <Td className="text-right">
                      {c.onboarding === "SENT" ? (
                        <ButtonLink href={`/admin/customers/${c.id}/setup`} size="sm" className="min-h-11">
                          Check
                        </ButtonLink>
                      ) : c.onboarding === "DECLINED" ? (
                        <TextLink href={`/admin/customers/${c.id}/setup`}>Open</TextLink>
                      ) : c.onboarding === "INVITED" ? (
                        isAdmin ? <TextLink href={`${LIST}&resend=${c.id}`}>Send login again</TextLink> : null
                      ) : (
                        <TextLink href={`${LIST}&remind=${c.id}`}>Remind</TextLink>
                      )}
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}
      </LeafCard>
      {declined ? (
        <Link href={LIST} className="self-start text-sm text-ocean">
          Back to partners being set up
        </Link>
      ) : declinedCount ? (
        <Link href={`${LIST}&declined=1`} className="self-start text-sm text-ocean">
          Turned down ({declinedCount})
        </Link>
      ) : null}

      {open && panel.resend && isAdmin ? (
        <SidePanel title="Send login again" closeHref={LIST}>
          <ResendForm id={open.id} company={open.companyName || "This partner"} closeHref={LIST} />
        </SidePanel>
      ) : open && panel.remind ? (
        <SidePanel title={`Remind ${open.companyName || open.contactName || "them"}`} closeHref={LIST}>
          <p className="text-[15px]">
            {open.onboarding === "FIX_ASKED" ? "They haven’t sent the fix yet." : `They’re on step ${open.setupStep} of 4.`} Send them a message, in your own words if you like.
          </p>
          <MessageBox {...reminder(open)} />
        </SidePanel>
      ) : null}
    </>
  );
}

function TextLink({ href, children }: { href: string; children: string }) {
  return (
    <Link href={href} scroll={false} className="inline-flex min-h-11 items-center whitespace-nowrap text-[15px] text-ocean underline underline-offset-[3px]">
      {children}
    </Link>
  );
}

function reminder(c: { contactName: string | null; phone: string | null; onboarding: OnboardingStatus; setupStep: number; checks: { note: string | null }[] }) {
  const hi = c.contactName ? `Hi ${c.contactName.split(/\s+/)[0]}, ` : "Hi, ";
  const message =
    c.onboarding === "FIX_ASKED"
      ? `${hi}your SnoBite account needs ${c.checks.length === 1 ? "one small fix" : "a few small fixes"} before we can go on: ${c.checks.map((x) => x.note).filter(Boolean).join("; ")}. Log in here to send it: ${appUrl()}/login`
      : `${hi}your SnoBite partner account is waiting for you at step ${c.setupStep} of 4. Your answers are saved, so you can carry on here: ${appUrl()}/login`;
  const to = c.phone ? waNumber(c.phone) : null;
  return { message, whatsapp: to ? `https://wa.me/${to}?text=${encodeURIComponent(message)}` : null };
}
