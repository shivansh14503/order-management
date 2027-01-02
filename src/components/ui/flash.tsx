"use client";

import { CheckCircle2, CircleAlert } from "lucide-react";
import { useSearchParams } from "next/navigation";

/** Shows the ?ok= / ?error= message a page was opened with, or that a save put there without leaving the page (showToast). */
export function Flash() {
  const params = useSearchParams();
  const error = params.get("error");
  const message = error ?? params.get("ok");
  if (!message) return null;
  return (
    <p role={error ? "alert" : "status"} className={`flex items-center gap-3 rounded-field px-5 py-3 text-[15px] ${error ? "bg-strawberry/70" : "bg-mint"}`}>
      {error ? <CircleAlert className="size-5 shrink-0 text-danger" aria-hidden /> : <CheckCircle2 className="size-5 shrink-0 text-leaf-deep" aria-hidden />}
      {message}
    </p>
  );
}
