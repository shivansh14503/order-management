"use client";

import { CheckCircle2, CircleAlert, X } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

/**
 * Shows the ?ok= / ?error= message that admin actions redirect with, as a toast
 * pinned to the bottom of the screen, so it is seen without scrolling up.
 */
export function AdminToast() {
  const sp = useSearchParams();
  const ok = sp.get("ok");
  const error = sp.get("error");
  const message = error ?? ok;
  const [hidden, setHidden] = useState<string | null>(null);

  const dismiss = () => {
    setHidden(message);
    const url = new URL(window.location.href);
    url.searchParams.delete("ok");
    url.searchParams.delete("error");
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
  };

  useEffect(() => {
    if (!ok || error) return;
    const t = setTimeout(dismiss, 6000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ok, error]);

  if (!message || hidden === message) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-6 z-50 flex justify-center px-4">
      <p
        role={error ? "alert" : "status"}
        className={`pointer-events-auto flex max-w-xl items-center gap-3 rounded-field px-5 py-3 text-[15px] shadow-lg ring-1 ring-ink/10 ${error ? "bg-strawberry" : "bg-mint"}`}
      >
        {error ? <CircleAlert className="size-5 shrink-0 text-danger" aria-hidden /> : <CheckCircle2 className="size-5 shrink-0 text-leaf-deep" aria-hidden />}
        <span>{message}</span>
        <button type="button" onClick={dismiss} aria-label="Close message" className="grid size-7 shrink-0 place-items-center rounded-full hover:bg-white/60">
          <X className="size-4" aria-hidden />
        </button>
      </p>
    </div>
  );
}
