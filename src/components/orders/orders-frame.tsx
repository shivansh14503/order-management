"use client";

import Link from "next/link";
import { Bookmark, Columns3, X } from "lucide-react";
import { useMemo, useState, useSyncExternalStore, type ReactNode } from "react";

export const OPTIONAL_COLUMNS = [
  { key: "brand", label: "Brand" },
  { key: "items", label: "Items" },
  { key: "value", label: "Value" },
  { key: "due", label: "Due" },
  { key: "placed", label: "Placed" },
] as const;
type ColumnKey = (typeof OPTIONAL_COLUMNS)[number]["key"];
type SavedView = { name: string; href: string };

const COLS_KEY = "snobite.admin.orders.hiddenColumns";
const VIEWS_KEY = "snobite.admin.orders.savedViews";

const CHANGED = "snobite-local-change";
const subscribe = (cb: () => void) => {
  window.addEventListener("storage", cb);
  window.addEventListener(CHANGED, cb);
  return () => {
    window.removeEventListener("storage", cb);
    window.removeEventListener(CHANGED, cb);
  };
};
/** A JSON list kept in localStorage, read the same way on server and first client render. */
function useStoredList<T>(key: string): [T[], (next: T[]) => void] {
  const raw = useSyncExternalStore(
    subscribe,
    () => window.localStorage.getItem(key) ?? "[]",
    () => "[]",
  );
  const list = useMemo(() => {
    try {
      const v = JSON.parse(raw);
      return Array.isArray(v) ? (v as T[]) : [];
    } catch {
      return [];
    }
  }, [raw]);
  const save = (next: T[]) => {
    window.localStorage.setItem(key, JSON.stringify(next));
    window.dispatchEvent(new Event(CHANGED));
  };
  return [list, save];
}

/**
 * Column picker and saved views for the orders table. Both are kept in this
 * browser only (localStorage), so nothing changes for other team members.
 * Cells hide themselves with `group-data-[hide-<key>]/cols:hidden`.
 */
export function OrdersFrame({ children }: { children: ReactNode }) {
  const [hidden, setHidden] = useStoredList<ColumnKey>(COLS_KEY);
  const [views, saveViews] = useStoredList<SavedView>(VIEWS_KEY);
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState("");

  const toggle = (k: ColumnKey) => {
    setHidden(hidden.includes(k) ? hidden.filter((h) => h !== k) : [...hidden, k]);
  };
  const saveCurrent = () => {
    const n = name.trim();
    if (!n) return;
    const href = `/admin/orders${window.location.search.replace(/([?&])(ok|error)=[^&]*/g, "$1").replace(/[?&]$/, "")}`;
    saveViews([...views.filter((v) => v.name !== n), { name: n, href }]);
    setName("");
    setNaming(false);
  };

  const dataAttrs = Object.fromEntries(hidden.map((k) => [`data-hide-${k}`, ""]));

  return (
    <div className="group/cols flex flex-col gap-3" {...dataAttrs}>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Bookmark className="size-4 text-ocean" aria-hidden />
        {views.map((v) => (
          <span key={v.name} className="flex items-center gap-1 rounded-pill border border-ocean bg-white py-0.5 pl-3 pr-1">
            <Link href={v.href} className="text-ocean no-underline">
              {v.name}
            </Link>
            <button type="button" onClick={() => saveViews(views.filter((x) => x.name !== v.name))} aria-label={`Remove saved view ${v.name}`} className="grid size-5 place-items-center rounded-full hover:bg-mint">
              <X className="size-3" aria-hidden />
            </button>
          </span>
        ))}
        {naming ? (
          <span className="flex items-center gap-2">
            <input
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") saveCurrent();
                if (e.key === "Escape") setNaming(false);
              }}
              placeholder="Name this view"
              aria-label="Name for this view"
              maxLength={30}
              className="min-h-[34px] rounded-field border border-ink bg-white px-3 outline-none focus:shadow-focus"
            />
            <button type="button" onClick={saveCurrent} className="rounded-pill bg-leaf px-3 py-1 text-white">
              Save
            </button>
            <button type="button" onClick={() => setNaming(false)} className="text-ocean">
              Cancel
            </button>
          </span>
        ) : (
          <button type="button" onClick={() => setNaming(true)} className="text-ocean underline">
            {views.length ? "Save this view" : "Save this filter as a view"}
          </button>
        )}
        <details className="relative ml-auto">
          <summary className="flex cursor-pointer list-none items-center gap-1 rounded-pill bg-mint px-3 py-1">
            <Columns3 className="size-4" aria-hidden /> Columns
          </summary>
          <div className="absolute right-0 z-20 mt-2 flex w-48 flex-col gap-1 rounded-field bg-white p-3 shadow-lg ring-1 ring-ink/10">
            {OPTIONAL_COLUMNS.map((c) => (
              <label key={c.key} className="flex items-center gap-2">
                <input type="checkbox" checked={!hidden.includes(c.key)} onChange={() => toggle(c.key)} className="size-4 accent-leaf" /> {c.label}
              </label>
            ))}
          </div>
        </details>
      </div>
      {children}
    </div>
  );
}
