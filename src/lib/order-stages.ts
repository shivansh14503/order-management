// Order stages shown on dashboards. The full workflow (and its rules) lands
// with ordering in phase 2; this list keeps the UI and the plan in step.
export const ORDER_STAGES = [
  { key: "PLACED", label: "Placed", tone: "bg-mint" },
  { key: "ARTWORK_REVIEW", label: "Artwork review", tone: "bg-orange" },
  { key: "APPROVED", label: "Approved", tone: "bg-mint" },
  { key: "IN_PRODUCTION", label: "In production", tone: "bg-[#dbeaf5]" },
  { key: "PACKED", label: "Packed", tone: "bg-mint" },
  { key: "DISPATCHED", label: "Dispatched", tone: "bg-pineapple" },
  { key: "DELIVERED", label: "Delivered", tone: "bg-mint" },
] as const;
