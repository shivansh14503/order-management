"use client";

import Link from "next/link";
import { Check, MessageCircle } from "lucide-react";
import { useActionState, useState } from "react";
import { SaveError, SaveForm } from "@/components/admin/save-form";
import { Button, buttonClasses, ButtonLink } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/inputs";
import { LeafCard } from "@/components/ui/leaf-card";
import { PhoneInput } from "@/components/ui/limited-input";
import { MAX_TEXT } from "@/lib/limits";
import { invitePartner, resendLogin, type LoginReady, type ResendState } from "./setup-actions";

const link = "inline-flex min-h-11 items-center text-[15px] text-ocean underline underline-offset-[3px]";

/** A message for the team to send themselves: WhatsApp with one click, or copy it. */
export function MessageBox({ message, whatsapp }: { message: string; whatsapp: string | null }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <b className="text-[15px]">Message</b>
        <p className="rounded-field border border-ink/30 px-5 py-[18px] text-[15px] [overflow-wrap:anywhere]">{message}</p>
      </div>
      <div className="flex flex-wrap gap-3">
        {whatsapp ? (
          <a href={whatsapp} target="_blank" rel="noreferrer" className={buttonClasses("primary", "md", "no-underline")}>
            <MessageCircle className="size-[18px]" aria-hidden /> Send on WhatsApp
          </a>
        ) : null}
        <Button
          type="button"
          variant="outline"
          onClick={async () => {
            await navigator.clipboard.writeText(message);
            setCopied(true);
          }}
        >
          {copied ? "Copied" : "Copy message"}
        </Button>
      </div>
      {whatsapp ? null : <p className="text-sm text-ink/70">There’s no mobile number for them, so copy the message and send it yourself.</p>}
    </div>
  );
}

function Ready({ ready }: { ready: LoginReady }) {
  return (
    <div className="flex flex-col gap-[18px]">
      <LeafCard className="flex gap-3 px-6 py-5">
        <Check className="mt-0.5 size-[22px] shrink-0 text-leaf-deep" aria-hidden />
        <span>
          <b className="block text-base">Login ready for {ready.company || ready.name}</b>
          <span className="text-[15px]">Send it to {ready.name}. You see the temporary password only now, and it stops working once they choose their own.</span>
        </span>
      </LeafCard>
      <MessageBox message={ready.message} whatsapp={ready.whatsapp} />
    </div>
  );
}

export function InviteForm({ terms }: { terms: { id: string; name: string }[] }) {
  const [round, setRound] = useState(0);
  return <InviteRound key={round} terms={terms} again={() => setRound(round + 1)} />;
}

function InviteRound({ terms, again }: { terms: { id: string; name: string }[]; again: () => void }) {
  const [ready, setReady] = useState<LoginReady | null>(null);
  if (ready) {
    return (
      <>
        <Ready ready={ready} />
        <button type="button" onClick={again} className={`${link} self-start`}>
          Invite another partner
        </button>
      </>
    );
  }
  return (
    <SaveForm check="invite" action={invitePartner} onSaved={(res) => "ready" in res && setReady(res.ready)} className="flex flex-col gap-[18px]">
      {({ pending, error }) => (
        <>
          <p className="text-[15px]">Just the basics. They add their GSTIN, addresses, documents and FSSAI when they first log in.</p>
          <div className="grid items-start gap-3.5 sm:grid-cols-2">
            <Label text="Company name">
              <Input name="companyName" maxLength={MAX_TEXT.company} />
            </Label>
            <Label text="Contact person">
              <Input name="contactName" maxLength={MAX_TEXT.name} />
            </Label>
            <Label text="Login email">
              <Input name="email" type="email" maxLength={MAX_TEXT.email} />
            </Label>
            <Label text="Mobile / WhatsApp (optional)">
              <PhoneInput name="phone" />
            </Label>
            <Label text="Customer type">
              <Select name="type" defaultValue="WHITE_LABEL">
                <option value="WHITE_LABEL">White label</option>
                <option value="BULK">Bulk (per kg)</option>
              </Select>
            </Label>
            <Label text="Payment term">
              <Select name="paymentTermId">
                <option value="">Default term</option>
                {terms.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </Select>
            </Label>
          </div>
          {error ? <SaveError>{error}</SaveError> : null}
          <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
            <Button type="submit" disabled={pending}>
              {pending ? "Creating…" : "Create login"}
            </Button>
            <Link href="/admin/customers?add=1" scroll={false} className={link}>
              Fill in all their details myself
            </Link>
          </div>
        </>
      )}
    </SaveForm>
  );
}

export function ResendForm({ id, company, closeHref }: { id: string; company: string; closeHref: string }) {
  const [state, action, pending] = useActionState<ResendState, FormData>(resendLogin, {});
  if (state.ready) return <Ready ready={state.ready} />;
  return (
    <form action={action} className="flex flex-col gap-[18px]">
      <input type="hidden" name="id" value={id} />
      <p className="text-[15px]">{company} hasn’t logged in yet. This makes a new temporary password, and the one you sent before stops working.</p>
      {state.error ? (
        <p role="alert" className="rounded-field bg-strawberry/60 px-5 py-3 text-sm">
          {state.error}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? "Making it…" : "Make a new login"}
        </Button>
        <ButtonLink href={closeHref} variant="outline" scroll={false}>
          Cancel
        </ButtonLink>
      </div>
    </form>
  );
}
