"use client";

import { Plus, X } from "lucide-react";
import { useState, useTransition, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/inputs";
import { CardTitle, LeafCard } from "@/components/ui/leaf-card";
import { cn } from "@/lib/cn";
import { BUILT_IN_DOCUMENTS, type Ask, type PartnerSetup } from "@/lib/onboarding";
import { saveSetup } from "./actions";

const ASK: { value: Ask; label: string }[] = [
  { value: "required", label: "Required" },
  { value: "optional", label: "Optional" },
  { value: "off", label: "Don’t ask" },
];
const NOTES: Partial<Record<string, string>> = {
  gst: "Skipped for a partner with no GSTIN",
  pan: "Always required for a partner with no GSTIN",
};
const builtIn = (key: string) => (BUILT_IN_DOCUMENTS as readonly string[]).includes(key);

export function PartnerSetupForm({ initial, emailOn }: { initial: PartnerSetup; emailOn: boolean }) {
  const [s, setS] = useState(initial);
  const [message, setMessage] = useState<{ ok?: string; error?: string }>({});
  const [pending, start] = useTransition();
  const change = (patch: Partial<PartnerSetup>) => {
    setS((was) => ({ ...was, ...patch }));
    setMessage({});
  };
  const setDoc = (key: string, patch: Partial<PartnerSetup["documents"][number]>) => change({ documents: s.documents.map((d) => (d.key === key ? { ...d, ...patch } : d)) });

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => setMessage(await saveSetup(s)));
      }}
      className="flex flex-col gap-6"
    >
      <LeafCard tone="white">
        <CardTitle>Documents to ask for</CardTitle>
        <ul className="divide-y divide-ink/[0.08]">
          {s.documents.map((d) => (
            <li key={d.key} className="flex flex-wrap items-center gap-x-5 gap-y-2 py-3.5">
              {builtIn(d.key) ? (
                <span className="min-w-0 flex-[1_1_260px]">
                  <b className="block text-base">{d.name}</b>
                  <span className="text-sm text-ink/75">{NOTES[d.key] ?? d.help}</span>
                </span>
              ) : (
                <span className="flex min-w-0 flex-[1_1_260px] flex-wrap items-center gap-2">
                  <Input value={d.name} onChange={(e) => setDoc(d.key, { name: e.target.value })} aria-label="Document name" placeholder="Document name, like Trade licence" maxLength={80} required className="min-w-0 flex-[1_1_200px]" />
                  <Input value={d.help} onChange={(e) => setDoc(d.key, { help: e.target.value })} aria-label="Hint for the partner" placeholder="Hint for the partner (optional)" maxLength={160} className="min-w-0 flex-[1_1_200px]" />
                </span>
              )}
              <span className="flex items-center gap-1">
                <span role="group" aria-label={d.name || "New document"} className="flex flex-wrap gap-1">
                  {ASK.map((a) => (
                    <button
                      key={a.value}
                      type="button"
                      aria-pressed={d.ask === a.value}
                      onClick={() => setDoc(d.key, { ask: a.value })}
                      className={cn("min-h-11 rounded-pill border px-4 text-sm", d.ask === a.value ? "border-leaf-deep bg-leaf-deep text-white" : "border-ink/40 bg-white")}
                    >
                      {a.label}
                    </button>
                  ))}
                </span>
                {builtIn(d.key) ? null : (
                  <button type="button" aria-label={`Remove ${d.name || "this document"}`} onClick={() => change({ documents: s.documents.filter((x) => x.key !== d.key) })} className="grid size-11 place-items-center rounded-full text-ocean hover:bg-mint">
                    <X className="size-4" aria-hidden />
                  </button>
                )}
              </span>
            </li>
          ))}
        </ul>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="mt-2 min-h-11"
          onClick={() => change({ documents: [...s.documents, { key: `doc_${crypto.randomUUID().slice(0, 8)}`, name: "", help: "", ask: "optional" }] })}
        >
          <Plus className="size-4" aria-hidden /> Add a document
        </Button>
        <p className="mt-3 text-sm text-ink/70">Partners who already sent their details aren’t asked again.</p>
      </LeafCard>

      <div className="grid gap-6 lg:grid-cols-3">
        <Options
          title="How partners join"
          name="join"
          value={s.join}
          onChange={(join) => change({ join })}
          options={[
            { value: "open", title: "They sign up, or you invite them", text: "Anyone can create a login on the partner page" },
            { value: "invite", title: "Only partners you invite", text: "The sign-up button is hidden" },
          ]}
        >
          {s.join === "open" && !emailOn ? (
            <p className="rounded-field bg-pineapple px-4 py-3 text-sm">Email is switched off in Integrations, so new partners can’t get the 6-digit code. They can still sign up, and you see “Email not confirmed” when you check them.</p>
          ) : null}
        </Options>
        <Options
          title="If a partner has no FSSAI number"
          name="noFssai"
          value={s.noFssai}
          onChange={(noFssai) => change({ noFssai })}
          options={[
            { value: "hold", title: "Let them order, hold the packing", text: "Production starts once the number is added" },
            { value: "block", title: "No ordering until they add it", text: "They can finish the form, nothing more" },
            { value: "free", title: "No limit", text: "You keep track of it yourself" },
          ]}
        />
        <Options
          title="After they send their details"
          name="opening"
          value={s.opening}
          onChange={(opening) => change({ opening })}
          options={[
            { value: "check", title: "We check, then ordering opens", text: "You approve each partner" },
            { value: "auto", title: "Ordering opens straight away", text: "You check the details later" },
          ]}
        />
      </div>

      <div className="flex flex-wrap items-center justify-end gap-3">
        {message.error || message.ok ? (
          <p role={message.error ? "alert" : "status"} className={cn("rounded-field px-5 py-3 text-[15px]", message.error ? "bg-strawberry" : "bg-mint")}>
            {message.error ?? message.ok}
          </p>
        ) : null}
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save partner setup"}
        </Button>
      </div>
    </form>
  );
}

function Options<T extends string>({ title, name, value, onChange, options, children }: { title: string; name: string; value: T; onChange: (value: T) => void; options: { value: T; title: string; text: string }[]; children?: ReactNode }) {
  return (
    <LeafCard tone="white" role="radiogroup" aria-label={title} className="flex flex-col gap-1">
      <CardTitle>{title}</CardTitle>
      {options.map((o) => (
        <label key={o.value} className="flex gap-3 py-2.5 text-base">
          <input type="radio" name={name} value={o.value} checked={o.value === value} onChange={() => onChange(o.value)} className="mt-1 size-4 shrink-0 accent-leaf" />
          <span>
            {o.title}
            <span className="block text-sm text-ink/75">{o.text}</span>
          </span>
        </label>
      ))}
      {children}
    </LeafCard>
  );
}
