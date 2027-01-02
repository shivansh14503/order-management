"use client";

import { CheckCircle2, CircleAlert, X } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useEffect } from "react";

/** Puts a message in the toast without leaving the page, or takes the current one away. */
export function showToast(msg: { ok?: string; error?: string } = {}) {
  const url = new URL(window.location.href);
  url.searchParams.delete("ok");
  url.searchParams.delete("error");
  if (msg.ok) url.searchParams.set("ok", msg.ok);
  if (msg.error) url.searchParams.set("error", msg.error);
  if (url.href !== window.location.href) window.history.replaceState(null, "", url.pathname + url.search + url.hash);
}

/**
 * Shows the ?ok= / ?error= message that admin actions redirect with, as a toast
 * pinned to the bottom of the screen, so it is seen without scrolling up.
 */
export function AdminToast() {
  const sp = useSearchParams();
  const ok = sp.get("ok");
  const error = sp.get("error");
  const message = error ?? ok;

  useEffect(() => {
    if (!ok || error) return;
    const t = setTimeout(showToast, 6000);
    return () => clearTimeout(t);
  }, [ok, error]);

  if (!message) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-6 z-50 flex justify-center px-4">
      <p
        role={error ? "alert" : "status"}
        className={`pointer-events-auto flex max-w-xl items-center gap-3 rounded-field px-5 py-3 text-[15px] shadow-lg ring-1 ring-ink/10 ${error ? "bg-strawberry" : "bg-mint"}`}
      >
        {error ? <CircleAlert className="size-5 shrink-0 text-danger" aria-hidden /> : <CheckCircle2 className="size-5 shrink-0 text-leaf-deep" aria-hidden />}
        <span>{message}</span>
        <button type="button" onClick={() => showToast()} aria-label="Close message" className="grid size-7 shrink-0 place-items-center rounded-full hover:bg-white/60">
          <X className="size-4" aria-hidden />
        </button>
      </p>
    </div>
  );
}
