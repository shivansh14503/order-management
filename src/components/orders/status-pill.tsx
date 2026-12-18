import { cn } from "@/lib/cn";
import { STATUS_LABEL, type Status } from "@/lib/workflow";

const TONE: Record<Status, string> = {
  PLACED: "bg-pineapple text-ink",
  ARTWORK_REVIEW: "bg-orange text-ink",
  CHANGES_REQUESTED: "bg-strawberry text-ink",
  APPROVED: "bg-mint text-leaf-deep",
  IN_PRODUCTION: "bg-ocean text-white",
  PACKED: "bg-[#dbeaf5] text-ocean-deep",
  DISPATCHED: "border border-ocean bg-white text-ocean",
  DELIVERED: "bg-leaf-deep text-white",
  CANCELLED: "bg-ink/10 text-ink/70",
};

export function StatusPill({ status, className }: { status: Status; className?: string }) {
  return <span className={cn("inline-block whitespace-nowrap rounded-pill px-3 py-1 text-xs", TONE[status], className)}>{STATUS_LABEL[status]}</span>;
}
