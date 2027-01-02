"use client";

import { useState } from "react";
import { saveProductFills } from "@/app/admin/masters/actions";
import { SaveError, useSave } from "@/components/admin/save-form";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/inputs";
import { cn } from "@/lib/cn";
import { fillForm, readFill, type Fill, type FillForm } from "@/lib/pricing";

type Pouch = { id: string; name: string; size: string; active: boolean };
type Rows = Record<string, FillForm>;

/** The pouches one fruit is sold in: at a fixed weight, or at a weight the partner chooses. */
export function PouchSizesForm({ productId, pouches, fills }: { productId: string; pouches: Pouch[]; fills: Record<string, Fill> }) {
  const [saved, setSaved] = useState<Rows>(() => Object.fromEntries(pouches.map((p) => [p.id, fillForm(fills[p.id])])));
  const [rows, setRows] = useState(saved);
  const [checked, setChecked] = useState(false);
  const { save, error, pending } = useSave();

  const list = pouches.map((pouch) => {
    const row = rows[pouch.id] ?? fillForm(fills[pouch.id]);
    return { pouch, row, result: readFill(row) };
  });
  const wrong = list.some((r) => "error" in r.result);
  const changed = JSON.stringify(rows) !== JSON.stringify(saved);

  function submit() {
    setChecked(true);
    if (wrong) return;
    save(
      () => saveProductFills(productId, Object.fromEntries(list.map((r) => [r.pouch.id, r.row]))),
      {
        saved: () => {
          // Show what was saved: steps and a starting weight that were left empty are filled in.
          const now = Object.fromEntries(list.map((r) => [r.pouch.id, fillForm("fill" in r.result ? r.result.fill : null)]));
          setSaved(now);
          setRows(now);
          setChecked(false);
        },
      },
    );
  }

  return (
    <form
      noValidate
      aria-busy={pending}
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      className="mt-4 flex flex-col gap-4"
    >
      <ul className="leaf divide-y divide-ink/5 bg-white px-4">
        {list.map(({ pouch, row, result }) => {
          const change = (patch: Partial<FillForm>) => setRows((was) => ({ ...was, [pouch.id]: { ...row, ...patch } }));
          const grams = (key: "grams" | "min" | "max" | "step", text: string, name: string) => (
            <Label text={text}>
              <Input value={row[key]} onChange={(e) => change({ [key]: e.target.value })} inputMode="numeric" aria-label={`${name} in ${pouch.name}`} className="w-24 text-center" />
            </Label>
          );
          return (
            <li key={pouch.id} className="flex flex-wrap items-end gap-x-4 gap-y-3 py-4" data-testid="pouch-size">
              <p className={cn("w-28 self-center", !pouch.active && "opacity-60")}>
                <b>{pouch.name}</b>
                <span className="block text-xs text-ink/60">
                  {pouch.size}
                  {pouch.active ? "" : " · hidden"}
                </span>
              </p>
              <Label text="How it is sold">
                <Select value={row.mode} onChange={(e) => change({ mode: e.target.value as FillForm["mode"] })} aria-label={`How it is sold in ${pouch.name}`}>
                  <option value="NONE">Not sold in this pouch</option>
                  <option value="FIXED">Fixed weight</option>
                  <option value="ADJUSTABLE">Partner chooses</option>
                </Select>
              </Label>
              {row.mode === "FIXED" ? grams("grams", "Weight (g)", "Grams") : null}
              {row.mode === "ADJUSTABLE" ? (
                <>
                  {grams("min", "Lightest (g)", "Lightest grams")}
                  {grams("max", "Heaviest (g)", "Heaviest grams")}
                  {grams("step", "Steps of (g)", "Steps in grams")}
                  {grams("grams", "Starts at (g)", "Starting grams")}
                </>
              ) : null}
              {"error" in result ? (
                checked && <SaveError>{result.error}</SaveError>
              ) : result.fill?.fillMode === "ADJUSTABLE" ? (
                <p className="w-full text-sm text-ink/70">
                  Partners choose from {result.fill.minFillGrams} g to {result.fill.maxFillGrams} g in steps of {result.fill.fillStepGrams} g, starting at {result.fill.fillGrams} g.
                </p>
              ) : null}
            </li>
          );
        })}
        {pouches.length === 0 ? <li className="py-4 text-sm">No pouches yet. Add one under Pouches.</li> : null}
      </ul>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button type="submit">Save pouch sizes</Button>
        {checked && wrong ? (
          <p className="text-sm text-danger">Nothing is saved yet. Fix the pouch marked in red first.</p>
        ) : changed ? (
          <p className="text-sm">Your changes aren&apos;t saved yet.</p>
        ) : null}
        {error ? <SaveError>{error}</SaveError> : null}
      </div>
    </form>
  );
}
