"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { setItemMrp } from "@/app/portal/orders/actions";
import { useSave } from "@/components/admin/save-form";
import { box } from "@/components/ui/inputs";
import { formatPaise } from "@/lib/format";
import { checkMrp, rupeesToPaise } from "@/lib/pricing";

/** The MRP of one order line, with a small form to set or change it while that is still possible. */
export function MrpEditor({ orderItemId, mrpPaise, canEdit }: { orderItemId: string; mrpPaise: number | null; canEdit: boolean }) {
  const [value, setValue] = useState(mrpPaise != null ? String(mrpPaise / 100) : "");
  /** What is wrong with the amount, once someone tried to save it. */
  const [wrong, setWrong] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const { save, error, pending } = useSave();
  const router = useRouter();
  const problemId = useId();
  const problem = wrong ?? error;

  return (
    <form
      method="post"
      noValidate
      className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-field bg-mint-soft px-5 py-3 text-[15px]"
      onSubmit={(e) => {
        e.preventDefault();
        const found = checkMrp(rupeesToPaise(value));
        setWrong(found);
        setSaved(false);
        if (found) return;
        save(() => setItemMrp(orderItemId, value), {
          saved: () => {
            setSaved(true);
            router.refresh();
          },
        });
      }}
    >
      <span>
        MRP on the back: {mrpPaise != null ? formatPaise(mrpPaise) : "not set yet"}
      </span>
      {canEdit ? (
        <span className="flex items-center gap-2">
          <input
            value={value}
            onChange={(e) => {
              setValue(e.target.value);
              setSaved(false);
              if (wrong) setWrong(checkMrp(rupeesToPaise(e.target.value)));
            }}
            inputMode="decimal"
            maxLength={12}
            placeholder="₹"
            aria-label="MRP in rupees"
            aria-invalid={problem ? true : undefined}
            aria-describedby={problem ? problemId : undefined}
            className={box(problem, "w-28")}
          />
          <button type="submit" disabled={pending || !value.trim()} className="rounded-pill border-2 border-ocean px-5 py-2 text-sm text-ocean hover:bg-ocean hover:text-white disabled:opacity-50">
            {pending ? "Saving…" : mrpPaise != null ? "Change MRP" : "Save MRP"}
          </button>
        </span>
      ) : null}
      {problem ? (
        <span id={problemId} role="alert" className="text-sm text-danger">
          {problem}
        </span>
      ) : saved ? (
        <span role="status" className="text-sm text-leaf-deep">
          Saved
        </span>
      ) : null}
    </form>
  );
}
