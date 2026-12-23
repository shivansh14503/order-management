"use client";

import { useState, useTransition } from "react";
import { FormError } from "@/components/site/form-error";
import { Button } from "@/components/ui/button";
import { sendDetails } from "../actions";

export function SendBox({ checkFirst, ready }: { checkFirst: boolean; ready: boolean }) {
  const [sure, setSure] = useState(false);
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-col gap-4 rounded-[30px] border border-ink/10 bg-white p-6 shadow-[0_10px_40px_rgb(0_0_0/0.06)]">
      <h2 className="text-[25px] text-leaf">Ready to send?</h2>
      <p className="text-[15px]">
        {checkFirst
          ? "We check your details, then open your portal for ordering. If something needs a fix, we’ll tell you exactly what."
          : "Your portal opens straight away. We check your details after that, and tell you if something needs a fix."}
      </p>
      <label className="flex gap-2.5 text-[15px]">
        <input type="checkbox" checked={sure} onChange={(e) => setSure(e.target.checked)} className="mt-1 size-4 shrink-0 accent-leaf" />
        These details are correct and I can sign for this company.
      </label>
      <FormError>{error}</FormError>
      <Button
        type="button"
        disabled={!sure || !ready || pending}
        className="w-full"
        onClick={() =>
          start(async () => {
            const res = await sendDetails(sure);
            setError(res?.error);
          })
        }
      >
        {pending ? "Sending…" : "Send to SnoBite"}
      </Button>
    </div>
  );
}
