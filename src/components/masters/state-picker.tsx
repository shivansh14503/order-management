"use client";

import { useState } from "react";
import { ErrorFor } from "@/components/ui/form-errors";
import { STATE_REGIONS } from "@/lib/states";

/** State ticks grouped by region, with "all" and "none" per region. Posts each ticked state as `states`. */
export function StatePicker({ selected = [] }: { selected?: string[] }) {
  const [picked, setPicked] = useState(() => new Set(selected));
  const set = (states: string[], on: boolean) =>
    setPicked((prev) => {
      const next = new Set(prev);
      for (const s of states) {
        if (on) next.add(s);
        else next.delete(s);
      }
      return next;
    });

  return (
    <div className="flex flex-col gap-2">
      <ErrorFor name="states" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {STATE_REGIONS.map((r) => {
          const all = r.states.every((s) => picked.has(s));
          return (
            <fieldset key={r.name} className="rounded-field border border-mint p-4">
              <legend className="flex items-center gap-3 px-2">
                <span className="font-display text-lg text-ocean">{r.name}</span>
                <button type="button" onClick={() => set(r.states, !all)} className="text-xs text-ocean underline">
                  {all ? "Clear" : "Select all"}
                </button>
              </legend>
              <div className="flex flex-col gap-1 text-sm">
                {r.states.map((s) => (
                  <label key={s} className="flex items-center gap-2">
                    <input type="checkbox" name="states" value={s} checked={picked.has(s)} onChange={(e) => set([s], e.target.checked)} className="size-4 accent-leaf" /> {s}
                  </label>
                ))}
              </div>
            </fieldset>
          );
        })}
      </div>
    </div>
  );
}
