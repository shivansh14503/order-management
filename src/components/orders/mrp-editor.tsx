"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { setItemMrp } from "@/app/portal/orders/actions";
import { formatPaise } from "@/lib/format";

/** The MRP of one order line, with a small form to set or change it while that is still possible. */
export function MrpEditor({ orderItemId, mrpPaise, canEdit }: { orderItemId: string; mrpPaise: number | null; canEdit: boolean }) {
  const [value, setValue] = useState(mrpPaise != null ? String(mrpPaise / 100) : "");
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();
  const router = useRouter();

  return (
    <form
      className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-field bg-mint-soft px-5 py-3 text-[15px]"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          setError(null);
          setSaved(false);
          const res = await setItemMrp(orderItemId, value);
          if (res?.error) return setError(res.error);
          setSaved(true);
          router.refresh();
        });
      }}
    >
      <span>
        MRP on the back: <b>{mrpPaise != null ? formatPaise(mrpPaise) : "not set yet"}</b>
      </span>
      {canEdit ? (
        <span className="flex items-center gap-2">
          <input
            value={value}
            onChange={(e) => {
              setValue(e.target.value);
              setSaved(false);
            }}
            inputMode="decimal"
            placeholder="₹"
            aria-label="MRP in rupees"
            className="min-h-[45px] w-28 rounded-field border border-ink bg-white px-4 outline-none focus:shadow-focus"
          />
          <button type="submit" disabled={pending || !value.trim()} className="rounded-pill border-2 border-ocean px-5 py-2 text-sm text-ocean hover:bg-ocean hover:text-white disabled:opacity-50">
            {pending ? "Saving…" : mrpPaise != null ? "Change MRP" : "Save MRP"}
          </button>
        </span>
      ) : null}
      {error ? (
        <span role="alert" className="text-sm text-danger">
          {error}
        </span>
      ) : saved ? (
        <span role="status" className="text-sm text-leaf-deep">
          Saved
        </span>
      ) : null}
    </form>
  );
}
