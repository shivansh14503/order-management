import { History } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, todayIST } from "@/components/ui/inputs";
import { addRate } from "@/app/admin/masters/actions";
import { formatDay } from "@/lib/dates";
import { formatPaise } from "@/lib/format";

type RateRow = { id: string; amount: number; effectiveFrom: Date };

/**
 * Shows the rate in effect now, any scheduled one, the history, and a small
 * form to add a new dated rate.
 */
export function RateEditor({
  kind,
  id,
  tab,
  rows,
  unit = "",
  label,
}: {
  kind: "product" | "bulk" | "pouch" | "label" | "shipping";
  id: string;
  tab: string;
  rows: RateRow[];
  unit?: string;
  label: string;
}) {
  const now = new Date();
  const sorted = [...rows].sort((a, b) => b.effectiveFrom.getTime() - a.effectiveFrom.getTime());
  const current = sorted.find((r) => r.effectiveFrom <= now);
  const upcoming = sorted.filter((r) => r.effectiveFrom > now);

  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-baseline gap-x-2">
        <span className="rounded-pill bg-mint px-3 py-1 font-bold">
          {current ? formatPaise(current.amount) : "Not set"}
          {unit}
        </span>
        {current ? <span className="text-xs text-ink/60">since {formatDay(current.effectiveFrom)}</span> : null}
      </div>
      {upcoming.map((u) => (
        <span key={u.id} className="text-xs text-ocean">
          {formatPaise(u.amount)}
          {unit} from {formatDay(u.effectiveFrom)}
        </span>
      ))}
      <details className="group text-sm">
        <summary className="cursor-pointer list-none text-ocean hover:underline">Change rate</summary>
        <form action={addRate} className="mt-2 flex flex-wrap items-end gap-2">
          <input type="hidden" name="kind" value={kind} />
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="tab" value={tab} />
          <Input name="amount" inputMode="decimal" placeholder="₹" aria-label={`New ${label} rate in rupees`} className="w-24" required />
          <Input type="date" name="effectiveFrom" defaultValue={todayIST()} aria-label="Starts on" className="w-40" required />
          <Button type="submit" size="sm">
            Save
          </Button>
        </form>
        {sorted.length > 1 ? (
          <div className="mt-2">
            <span className="flex items-center gap-1 text-xs uppercase tracking-[1px] text-ink/60">
              <History className="size-3" aria-hidden /> History
            </span>
            <ul className="text-xs text-ink/70">
              {sorted.slice(0, 8).map((r) => (
                <li key={r.id}>
                  {formatPaise(r.amount)}
                  {unit} from {formatDay(r.effectiveFrom)}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </details>
    </div>
  );
}
