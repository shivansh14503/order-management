import "server-only";
import { redirect } from "next/navigation";
import type { FieldErrors } from "@/lib/form-checks";
import { cleanText } from "@/lib/validate";

/**
 * Hidden fields, ids and switches of a form. What someone types is checked by
 * the form's own rules in lib/form-checks.
 */
export const str = (fd: FormData, key: string): string => cleanText(fd.get(key));

export const optStr = (fd: FormData, key: string): string | null => str(fd, key) || null;

/**
 * What an action returns to a SaveForm, which keeps what was typed: `errors` go
 * under their fields, `error` by the button. `ok` is the toast; leave it empty
 * when the page shows the result itself.
 */
export type SaveResult = { ok: string } | { error: string } | { errors: FieldErrors };

/**
 * Runs a save. What only the database knows becomes a message instead of an
 * error page. `taken` is for a name, a size or an email that is used already.
 */
export async function saving<R extends SaveResult>(save: () => Promise<R>, taken: SaveResult = { error: "That already exists" }): Promise<R | SaveResult> {
  try {
    return await save();
  } catch (e) {
    const code = (e as { code?: string }).code;
    if (code === "P2002") return taken;
    // Deleted in another tab, or by someone else, while the form was open.
    if (code === "P2003" || code === "P2025") return { error: "Something you chose was deleted in the meantime. Reload the page and try again." };
    throw e;
  }
}

/** Redirect (which scrolls to the top) back to `path` with a message the page shows as a banner. */
export function back(path: string, msg: { ok?: string; error?: string }): never {
  const url = new URL(path, "http://x");
  if (msg.ok) url.searchParams.set("ok", msg.ok);
  if (msg.error) url.searchParams.set("error", msg.error);
  redirect(url.pathname + url.search);
}
