"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { SaveError, SaveForm } from "@/components/admin/save-form";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/inputs";
import { CardTitle, LeafCard } from "@/components/ui/leaf-card";
import { cn } from "@/lib/cn";
import { MAX_TEXT } from "@/lib/limits";
import { approvePartner, askForFix } from "../../setup-actions";

type Verdict = "GOOD" | "FIX" | "";
type Mark = { verdict: Verdict; note: string };
const CheckContext = createContext<{ marks: Record<string, Mark>; set: (item: string, mark: Partial<Mark>) => void }>({ marks: {}, set: () => {} });

/** Holds the verdict on every part. Approve and "Ask for the fix" both send all of them. */
export function CheckForm({ id, start, terms, defaults, approved, left, right }: {
  id: string;
  start: Record<string, Mark>;
  terms: { id: string; name: string; active: boolean }[];
  defaults: { type: string; paymentTermId: string; creditLimit: string };
  /** Ordering already opened by itself; approving only closes the check. */
  approved: boolean;
  left: ReactNode;
  right: ReactNode;
}) {
  const [marks, setMarks] = useState(start);
  const set = (item: string, mark: Partial<Mark>) => setMarks((was) => ({ ...was, [item]: { ...was[item], ...mark } }));
  const fixes = Object.values(marks).filter((m) => m.verdict === "FIX");
  const silent = fixes.some((m) => !m.note.trim());
  const all = (
    <>
      <input type="hidden" name="id" value={id} />
      {Object.entries(marks).map(([item, m]) => (
        <span key={item} className="hidden">
          <input type="hidden" name={`check_${item}`} value={m.verdict} />
          <input type="hidden" name={`note_${item}`} value={m.verdict === "FIX" ? m.note : ""} />
        </span>
      ))}
    </>
  );

  return (
    <CheckContext value={{ marks, set }}>
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="flex min-w-0 flex-col gap-5">{left}</div>
        <div className="flex min-w-0 flex-col gap-5">
          <LeafCard tone="mint">
            {fixes.length ? (
              <form action={askForFix} className="flex flex-col gap-4">
                {all}
                <CardTitle>Send it back</CardTitle>
                <p className="text-[15px]">
                  {fixes.length === 1 ? "1 item needs a fix." : `${fixes.length} items need a fix.`} They get your notes, and only redo what you marked.
                </p>
                {silent ? <p className="text-sm">Write what to fix on each marked item first.</p> : null}
                <AskButton disabled={silent} />
              </form>
            ) : (
              <SaveForm check="approve" action={approvePartner} className="flex flex-col gap-4">
                {({ pending, error }) => (
                  <>
                    {all}
                    <CardTitle>{approved ? "Finish the check" : "Approve this partner"}</CardTitle>
                    <p className="text-[15px]">{approved ? "They can already order. Approve once everything looks good." : "They can order as soon as you approve."}</p>
                    <Label text="Customer type">
                      <Select name="type" defaultValue={defaults.type}>
                        <option value="WHITE_LABEL">White label</option>
                        <option value="BULK">Bulk (per kg)</option>
                      </Select>
                    </Label>
                    <Label text="Payment term">
                      <Select name="paymentTermId" defaultValue={defaults.paymentTermId}>
                        <option value="">Default term</option>
                        {terms.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name}
                            {t.active ? "" : " (switched off)"}
                          </option>
                        ))}
                      </Select>
                    </Label>
                    <Label text="Credit limit (₹, optional)">
                      <Input name="creditLimit" inputMode="decimal" defaultValue={defaults.creditLimit} />
                    </Label>
                    {error ? <SaveError>{error}</SaveError> : null}
                    <Button type="submit" disabled={pending} className={wide}>
                      {pending ? WAIT : approved ? "Approve" : "Approve and open ordering"}
                    </Button>
                  </>
                )}
              </SaveForm>
            )}
          </LeafCard>
          {right}
        </div>
      </div>
    </CheckContext>
  );
}

const WAIT = "One moment…";
const wide = "w-full px-4";

function AskButton({ disabled }: { disabled: boolean }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending || disabled} className={wide}>
      {pending ? WAIT : "Ask for the fix"}
    </Button>
  );
}

/** "Looks good" / "Needs a fix" for one part, with the note the partner sees. */
export function CheckItem({ item, title, detail, was }: { item: string; title: string; detail: ReactNode; /** What was asked last time, now sent again. */ was?: string | null }) {
  const { marks, set } = useContext(CheckContext);
  const { verdict, note } = marks[item] ?? { verdict: "", note: "" };
  const button = (value: Verdict, label: string, on: string) => (
    <button
      type="button"
      aria-pressed={verdict === value}
      onClick={() => set(item, { verdict: verdict === value ? "" : value })}
      className={cn("min-h-11 rounded-pill border px-4 text-sm", verdict === value ? on : "border-ink/40 bg-white text-ink")}
    >
      {label}
    </button>
  );
  return (
    <li className="flex flex-col gap-2.5 py-3.5">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <span className="min-w-0 flex-[1_1_220px]">
          <b className="block text-base">{title}</b>
          <span className="text-[15px] [overflow-wrap:anywhere]">{detail}</span>
          {was ? <span className="block text-sm text-ink/70">Sent again. You asked: “{was}”</span> : null}
        </span>
        <span role="group" aria-label={`Your check of ${title}`} className="flex gap-1.5">
          {button("GOOD", "Looks good", "border-leaf-deep bg-leaf-deep text-white")}
          {button("FIX", "Needs a fix", "border-ink bg-strawberry text-ink")}
        </span>
      </div>
      {verdict === "FIX" ? (
        <label className="flex flex-col gap-1 text-sm">
          <span className="px-1">What should they fix?</span>
          <textarea
            rows={2}
            value={note}
            maxLength={MAX_TEXT.comment}
            onChange={(e) => set(item, { note: e.target.value })}
            placeholder="They see this message"
            className="min-h-[70px] w-full rounded-[20px] border border-ink bg-white px-[18px] py-3 text-[15px] outline-none focus:shadow-focus"
          />
        </label>
      ) : null}
    </li>
  );
}
