import type { ReactNode } from "react";
import { LeafCard } from "@/components/ui/leaf-card";

export function KpiTile({
  label,
  value,
  note,
  icon,
  tone,
}: {
  label: string;
  value: ReactNode;
  note?: ReactNode;
  icon?: ReactNode;
  tone: "pineapple" | "orange" | "strawberry" | "kiwi" | "mint";
}) {
  return (
    <LeafCard tone={tone} className="flex min-h-[150px] flex-col gap-3">
      <div className="flex items-start justify-between gap-3">
        <span className="text-xs uppercase tracking-[1.3px] text-ink/80">{label}</span>
        {icon ? <span className="text-leaf-deep">{icon}</span> : null}
      </div>
      <span className="font-display text-[34px] font-bold leading-none text-ink">{value}</span>
      {note ? <span className="text-sm text-ink/70">{note}</span> : null}
    </LeafCard>
  );
}
