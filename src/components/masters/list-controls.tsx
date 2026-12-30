import { ArrowDown, ArrowUp } from "lucide-react";
import { moveItem, setShown } from "@/app/admin/masters/actions";
import { InPlaceForm } from "@/components/admin/in-place-form";
import { cn } from "@/lib/cn";

type Kind = "product" | "pouch" | "rule";

/** Up and down arrows that move a row one place in its list. */
export function MoveButtons({ kind, id, first, last, label }: { kind: Kind; id: string; first: boolean; last: boolean; label: string }) {
  const btn = "grid size-7 place-items-center rounded-full text-ocean hover:bg-mint disabled:opacity-25 disabled:hover:bg-transparent";
  return (
    <span className="inline-flex flex-col">
      <InPlaceForm action={moveItem}>
        <input type="hidden" name="kind" value={kind} />
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="dir" value="up" />
        <button type="submit" disabled={first} aria-label={`Move ${label} up`} title="Move up" className={btn}>
          <ArrowUp className="size-4" aria-hidden />
        </button>
      </InPlaceForm>
      <InPlaceForm action={moveItem}>
        <input type="hidden" name="kind" value={kind} />
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="dir" value="down" />
        <button type="submit" disabled={last} aria-label={`Move ${label} down`} title="Move down" className={btn}>
          <ArrowDown className="size-4" aria-hidden />
        </button>
      </InPlaceForm>
    </span>
  );
}

/** A switch that shows or hides a row (submits straight away). */
export function ShownSwitch({ kind, id, on, label, onText = "Shown to partners", offText = "Hidden" }: { kind: Kind; id: string; on: boolean; label: string; onText?: string; offText?: string }) {
  return (
    <InPlaceForm action={setShown}>
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="active" value={String(!on)} />
      <button type="submit" role="switch" aria-checked={on} aria-label={`${label}: ${on ? onText : offText}`} className="inline-flex items-center gap-2 whitespace-nowrap text-sm">
        <span className={cn("relative inline-block h-6 w-11 rounded-full transition-colors", on ? "bg-leaf" : "bg-ink/20")}>
          <span className={cn("absolute top-0.5 size-5 rounded-full bg-white shadow transition-all", on ? "left-[22px]" : "left-0.5")} />
        </span>
        {on ? onText : offText}
      </button>
    </InPlaceForm>
  );
}
