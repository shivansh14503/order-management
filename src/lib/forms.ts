import "server-only";
import { redirect } from "next/navigation";
import { rupeesToPaise } from "@/lib/pricing";

export function str(fd: FormData, key: string): string {
  const v = fd.get(key);
  return typeof v === "string" ? v.trim() : "";
}

export function optStr(fd: FormData, key: string): string | null {
  return str(fd, key) || null;
}

export function int(fd: FormData, key: string): number | null {
  const s = str(fd, key).replace(/,/g, "");
  if (!/^\d+$/.test(s)) return null;
  return Number(s);
}

export function paise(fd: FormData, key: string): number | null {
  return rupeesToPaise(str(fd, key));
}

/** "2026-12-18" as midnight India time. */
export function dateIST(fd: FormData, key: string): Date | null {
  const s = str(fd, key);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const d = new Date(`${s}T00:00:00+05:30`);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** What an action returns to a SaveForm, which keeps what was typed when something is wrong. */
export type SaveResult = { ok: string } | { error: string };

/** Redirect (which scrolls to the top) back to `path` with a message the page shows as a banner. */
export function back(path: string, msg: { ok?: string; error?: string }): never {
  const url = new URL(path, "http://x");
  if (msg.ok) url.searchParams.set("ok", msg.ok);
  if (msg.error) url.searchParams.set("error", msg.error);
  redirect(url.pathname + url.search);
}
