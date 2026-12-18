import { cn } from "@/lib/cn";

/** The snowflake motif used for bullets, empty states and loaders. */
export function Snowflake({ className, title }: { className?: string; title?: string }) {
  const arm = "M12 2v20M12 5l-2.5-2M12 5l2.5-2M12 19l-2.5 2M12 19l2.5 2";
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      className={cn("size-6 text-leaf", className)}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
    >
      {title ? <title>{title}</title> : null}
      <path d={arm} />
      <path d={arm} transform="rotate(60 12 12)" />
      <path d={arm} transform="rotate(120 12 12)" />
    </svg>
  );
}
