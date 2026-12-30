"use client";

import type { ReactNode } from "react";

/**
 * A form for switches and arrows inside a list. The action saves, refreshes the data and
 * returns its message, which goes to the toast through ?ok=. Actions that redirect make
 * Next scroll to the top of the page; this keeps the row where it is.
 */
export function InPlaceForm({ action, children }: { action: (fd: FormData) => Promise<string>; children: ReactNode }) {
  return (
    <form
      action={async (fd) => {
        const from = window.location.pathname;
        const ok = await action(fd);
        if (window.location.pathname !== from) return;
        const url = new URL(window.location.href);
        url.searchParams.delete("error");
        url.searchParams.set("ok", ok);
        window.history.replaceState(null, "", url.pathname + url.search + url.hash);
      }}
    >
      {children}
    </form>
  );
}
