"use client";

import { LogOut } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { logout } from "@/app/(auth)/login/actions";
import { saveDraft } from "@/app/onboarding/actions";

type Flush = () => Promise<void>;
const AutosaveContext = createContext<(flush: Flush | null) => void>(() => {});

/** Lets "Save and log out" in the header save what is still being typed in the form below it. */
export function AutosaveProvider({ header, children }: { header: ReactNode; children: ReactNode }) {
  const flush = useRef<Flush | null>(null);
  const [leaving, setLeaving] = useState(false);
  const register = useCallback((f: Flush | null) => {
    flush.current = f;
  }, []);

  return (
    <AutosaveContext value={register}>
      <header className="bg-mint">
        <div className="mx-auto flex min-h-[80px] max-w-[1200px] items-center justify-between gap-4 px-[15px] md:px-[50px]">
          {header}
          <button
            type="button"
            disabled={leaving}
            onClick={async () => {
              setLeaving(true);
              try {
                await flush.current?.();
              } finally {
                await logout();
              }
            }}
            className="inline-flex min-h-11 items-center gap-2 whitespace-nowrap text-[15px] text-ocean underline-offset-[3px] hover:underline disabled:opacity-60"
          >
            <LogOut className="size-[18px]" aria-hidden />
            {leaving ? (
              "Saving…"
            ) : (
              <span>
                <span className="max-sm:sr-only">Save and log out</span>
                <span aria-hidden className="sm:hidden">
                  Log out
                </span>
              </span>
            )}
          </button>
        </div>
      </header>
      {children}
    </AutosaveContext>
  );
}

/**
 * Saves a step's answers as they are typed. Returns `settle`, to call when the
 * step is saved for real, so an older draft can't land after it.
 */
export function useAutosave(step: "company" | "fssai", values: Record<string, string>) {
  const register = useContext(AutosaveContext);
  const latest = useRef(values);
  const saved = useRef(JSON.stringify(values));
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const flush = useCallback(async () => {
    clearTimeout(timer.current);
    const now = JSON.stringify(latest.current);
    if (now === saved.current) return;
    saved.current = now;
    try {
      await saveDraft(step, latest.current);
    } catch {
      saved.current = ""; // try again with the next change
    }
  }, [step]);

  useEffect(() => {
    latest.current = values;
    if (JSON.stringify(values) === saved.current) return;
    clearTimeout(timer.current);
    timer.current = setTimeout(flush, 800);
  }, [values, flush]);

  useEffect(() => {
    register(flush);
    const onHide = () => {
      if (document.visibilityState === "hidden") void flush();
    };
    document.addEventListener("visibilitychange", onHide);
    return () => {
      register(null);
      document.removeEventListener("visibilitychange", onHide);
      void flush();
    };
  }, [flush, register]);

  return useCallback(() => {
    clearTimeout(timer.current);
    saved.current = JSON.stringify(latest.current);
  }, []);
}
