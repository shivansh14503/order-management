"use client";

import { FileText } from "lucide-react";
import { useId } from "react";
import { cn } from "@/lib/cn";

export type Placement = { x: number; y: number; scale: number };
export const DEFAULT_PLACEMENT: Placement = { x: 0.5, y: 0.5, scale: 1 };

/**
 * The pouch (the admin's photo of it, or a stand-up pouch drawn to scale), with the label zone dashed in and the
 * partner's label laid over it. PDFs can't be drawn in the browser, so they
 * show as a file card inside the zone.
 */
export function PouchMockup({
  widthIn,
  heightIn,
  zone,
  imageUrl,
  pouchImageUrl,
  isPdf,
  placement = DEFAULT_PLACEMENT,
  caption,
  className,
}: {
  widthIn: number;
  heightIn: number;
  zone: { x: number; y: number; w: number; h: number };
  imageUrl?: string | null;
  /** Photo of the empty pouch, if the admin uploaded one; otherwise a pouch is drawn. */
  pouchImageUrl?: string | null;
  isPdf?: boolean;
  placement?: Placement;
  caption?: string;
  className?: string;
}) {
  const uid = useId().replace(/:/g, "");
  const W = widthIn * 100;
  const H = heightIn * 100;
  const z = { x: zone.x * W, y: zone.y * H, w: zone.w * W, h: zone.h * H };
  const img = {
    w: z.w * placement.scale,
    h: z.h * placement.scale,
  };
  const imgX = z.x + placement.x * z.w - img.w / 2;
  const imgY = z.y + placement.y * z.h - img.h / 2;
  const seal = H * 0.07;

  return (
    <figure className={cn("leaf flex flex-col items-center gap-2 bg-mint p-6", className)}>
      <svg viewBox={`-20 -20 ${W + 40} ${H + 40}`} className="h-auto max-h-[420px] w-full" role="img" aria-label={caption ?? "Pouch mockup"}>
        <defs>
          <linearGradient id={`foil-${uid}`} x1="0" x2="1">
            <stop offset="0" stopColor="#f4f4f2" />
            <stop offset="0.5" stopColor="#ffffff" />
            <stop offset="1" stopColor="#e9e9e6" />
          </linearGradient>
          <clipPath id={`zone-${uid}`}>
            <rect x={z.x} y={z.y} width={z.w} height={z.h} />
          </clipPath>
        </defs>
        {pouchImageUrl ? (
          // The admin's photo of the real pouch, stretched to the pouch's size so the label area lines up.
          <image href={pouchImageUrl} x={0} y={0} width={W} height={H} preserveAspectRatio="none" />
        ) : (
          <>
            {/* body */}
            <path
              d={`M0 ${seal} H${W} V${H - 30} Q${W} ${H} ${W - 30} ${H} H30 Q0 ${H} 0 ${H - 30} Z`}
              fill={`url(#foil-${uid})`}
              stroke="#0003"
              strokeWidth={3}
            />
            {/* top seal with crimp */}
            <rect x={0} y={0} width={W} height={seal} fill="#e4e4df" stroke="#0003" strokeWidth={3} />
            {Array.from({ length: Math.floor(W / 12) }, (_, i) => (
              <line key={i} x1={i * 12 + 6} x2={i * 12 + 6} y1={seal * 0.2} y2={seal * 0.8} stroke="#0001" strokeWidth={2} />
            ))}
            {/* zip */}
            <line x1={10} x2={W - 10} y1={seal + H * 0.05} y2={seal + H * 0.05} stroke="#0002" strokeWidth={4} strokeDasharray="2 6" />
            {/* tear notches */}
            <path d={`M0 ${seal + 6} l12 6 l-12 6`} fill="#fff" />
            <path d={`M${W} ${seal + 6} l-12 6 l12 6`} fill="#fff" />
          </>
        )}

        {imageUrl && !isPdf ? (
          <image
            href={imageUrl}
            x={imgX}
            y={imgY}
            width={img.w}
            height={img.h}
            preserveAspectRatio="xMidYMid meet"
            clipPath={`url(#zone-${uid})`}
          />
        ) : null}
        <rect
          x={z.x}
          y={z.y}
          width={z.w}
          height={z.h}
          fill={imageUrl ? "none" : "#ffffff80"}
          stroke="#1b75af"
          strokeWidth={4}
          strokeDasharray="14 10"
          rx={8}
        />
        {!imageUrl ? (
          <text x={z.x + z.w / 2} y={z.y + z.h / 2} textAnchor="middle" dominantBaseline="middle" fontSize={Math.max(z.w / 9, 18)} fill="#1b75af">
            Your label here
          </text>
        ) : null}
      </svg>
      {isPdf ? (
        <span className="flex items-center gap-2 rounded-pill bg-white px-3 py-1 text-xs">
          <FileText className="size-4 text-ocean" aria-hidden /> PDF artwork: the team checks it on the print proof
        </span>
      ) : null}
      {caption ? <figcaption className="text-center text-sm text-ink/80">{caption}</figcaption> : null}
    </figure>
  );
}
