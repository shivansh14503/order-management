"use client";

import { useRef, useState } from "react";
import { Textarea } from "@/components/ui/inputs";

const SAMPLE: Record<string, string> = {
  order_number: "SB-WL-2612-101",
  company: "Demo Partner Foods",
  total: "₹60,638",
  status: "In production",
  comment: "Please make the logo a little bigger",
  amount: "₹30,000",
  courier: "Delhivery",
  awb: "1234567890",
  tracking_link: "https://track.example.com/1234567890",
  order_link: "https://snobite-portal.vercel.app/portal/orders/…",
  contact: "Riya Sharma",
  note: "FSSAI: The photo is blurred. Please send the PDF from FoSCoS.",
  portal_link: "https://snobite-portal.vercel.app/onboarding",
};

const fill = (text: string) => text.replace(/\{\{\s*(\w+)\s*\}\}/g, (m, v: string) => SAMPLE[v] ?? m);

/** Message box with click-to-insert variables and a preview filled from a sample order. */
export function TemplateBody({ defaultValue, variables, rows, subject }: { defaultValue: string; variables: readonly string[]; rows: number; subject?: string }) {
  const [body, setBody] = useState(defaultValue);
  const ref = useRef<HTMLTextAreaElement>(null);

  const insert = (v: string) => {
    const el = ref.current;
    const token = `{{${v}}}`;
    if (!el) return setBody((b) => b + token);
    const start = el.selectionStart ?? body.length;
    const end = el.selectionEnd ?? body.length;
    setBody(body.slice(0, start) + token + body.slice(end));
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + token.length, start + token.length);
    });
  };

  return (
    <div className="flex flex-col gap-3">
      <label className="flex flex-col gap-1">
        <span className="px-1 text-[13px] tracking-[0.4px]">Message</span>
        <Textarea ref={ref} name="body" value={body} onChange={(e) => setBody(e.target.value)} rows={rows} required />
      </label>
      <div>
        <p className="mb-1 px-1 text-[13px]">Click to insert at the cursor</p>
        <div className="flex flex-wrap gap-1">
          {variables.map((v) => (
            <button key={v} type="button" onClick={() => insert(v)} className="rounded-pill bg-mint px-2 py-0.5 font-mono text-xs hover:bg-mint-strong/50">
              {`{{${v}}}`}
            </button>
          ))}
        </div>
      </div>
      <div className="rounded-field bg-mint-soft p-4">
        <p className="mb-2 text-xs uppercase tracking-[1.3px] text-ink/70">Preview with sample details</p>
        {subject ? <p className="mb-2 font-bold">{fill(subject)}</p> : null}
        <p className="whitespace-pre-wrap text-[15px]">{fill(body)}</p>
      </div>
    </div>
  );
}
