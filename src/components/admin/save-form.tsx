"use client";

import { useState, useTransition, type FormEvent, type ReactNode } from "react";
import { showToast } from "@/components/admin/toast";
import type { SaveResult } from "@/lib/forms";

/** Saves without leaving the page: a save shows the toast, a problem is returned to show by the fields. */
export function useSave() {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  function save(action: () => Promise<SaveResult>, onSaved?: () => void) {
    if (pending) return;
    const from = window.location.pathname;
    // The last message goes first, so that saving twice shows the toast twice.
    showToast();
    start(async () => {
      const res = await action();
      if ("error" in res) return setError(res.error);
      setError(null);
      onSaved?.();
      if (window.location.pathname === from) showToast(res);
    });
  }
  return { save, error, pending };
}

export function SaveError({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="w-full text-sm text-danger">
      {children}
    </p>
  );
}

/**
 * A form that keeps what was typed when something is wrong, and says what under the fields.
 * (React empties a form after its action runs, and a redirect loads the saved values again.)
 * With `clear` the form empties after a save, to add another.
 */
export function SaveForm({ action, clear = false, className, children }: { action: (fd: FormData) => Promise<SaveResult>; clear?: boolean; className?: string; children: ReactNode }) {
  const { save, error, pending } = useSave();
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    save(
      () => action(data),
      () => clear && form.reset(),
    );
  }
  return (
    <form onSubmit={submit} aria-busy={pending} className={className}>
      {children}
      {error ? <SaveError>{error}</SaveError> : null}
    </form>
  );
}
