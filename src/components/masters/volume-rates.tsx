import { deleteVolumeRate, saveVolumeRate } from "@/app/admin/masters/actions";
import { InPlaceForm } from "@/components/admin/in-place-form";
import { SaveForm } from "@/components/admin/save-form";
import { Button } from "@/components/ui/button";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import { Beside, Input, Label, Select } from "@/components/ui/inputs";
import { CardTitle, LeafCard } from "@/components/ui/leaf-card";
import { formatGrams, formatPaise } from "@/lib/format";
import { volumeRatePerKg, type VolumeRate } from "@/lib/volume";

/** A product's special rates by weight: from how many kg on one order the rate per kg drops, and to what. */
export function VolumeRatesCard({ product, standardPaise, rates }: { product: { id: string; name: string }; standardPaise: number | null; rates: VolumeRate[] }) {
  const form = (r?: VolumeRate) => (
    <SaveForm check="volumeRate" action={saveVolumeRate} clear={!r} className="flex flex-wrap items-start gap-3">
      <input type="hidden" name="productId" value={product.id} />
      {r ? <input type="hidden" name="id" value={r.id} /> : null}
      <Label text="From how many kg">
        <Input name="kg" inputMode="decimal" defaultValue={r ? String(r.minGrams / 1000) : ""} placeholder="10" className="w-36" />
      </Label>
      <Label text="Make it cheaper by">
        <Select name="kind" defaultValue={r?.kind ?? "RATE"}>
          <option value="RATE">New rate per kg (₹)</option>
          <option value="AMOUNT_OFF">₹ off per kg</option>
          <option value="PERCENT_OFF">% off per kg</option>
        </Select>
      </Label>
      <Label text="Amount or %">
        <Input name="value" inputMode="decimal" defaultValue={r ? String(r.value / 100) : ""} className="w-28" />
      </Label>
      <Beside>
        <Button type="submit" size="sm" variant={r ? "outline" : "primary"}>
          {r ? "Save" : "Add special rate"}
        </Button>
      </Beside>
    </SaveForm>
  );
  const how = (r: VolumeRate) =>
    r.kind === "RATE" ? "" : r.kind === "AMOUNT_OFF" ? ` (${formatPaise(r.value)} off)` : ` (${r.value / 100}% off)`;

  return (
    <LeafCard tone="white" id="special-rates" className="scroll-mt-6">
      <CardTitle>Special rates by weight for {product.name}</CardTitle>
      <p className="mt-1 text-sm text-ink/70">
        Lower the rate per kg for bigger orders. The weight is all the {product.name} on one order, added up over every pouch size. Partners see these rates while they
        choose a quantity, and how much they would save by ordering more. If more than one rate fits, the lowest is used, also for a partner with their own special rate.
      </p>
      <p className="mt-2 text-sm">
        Standard rate today: {standardPaise != null ? `${formatPaise(standardPaise)} per kg` : "not set"}
      </p>
      <ul className="mt-3 flex flex-col divide-y divide-ink/5">
        {rates.map((r) => (
          // Keyed by its values, so that the edit form closes once a change is saved.
          <li key={`${r.id}:${r.minGrams}:${r.kind}:${r.value}`} className="flex flex-wrap items-center gap-3 py-3" data-testid="volume-rate">
            <p className="min-w-60 flex-1 text-[15px]">
              From {formatGrams(r.minGrams)}:{" "}
              {r.kind === "RATE" || standardPaise != null ? `${formatPaise(volumeRatePerKg(r, standardPaise ?? 0))} per kg` : "cheaper rate"}
              {how(r)}
              {standardPaise != null && volumeRatePerKg(r, standardPaise) >= standardPaise ? <span className="block text-xs text-danger">Not cheaper than the standard rate, so it has no effect</span> : null}
            </p>
            <details className="w-full sm:w-auto [&[open]]:w-full">
              <summary className="cursor-pointer list-none text-sm text-ocean underline">Edit</summary>
              <div className="mt-3 rounded-field bg-mint-soft p-4">{form(r)}</div>
            </details>
            <InPlaceForm action={deleteVolumeRate}>
              <input type="hidden" name="productId" value={product.id} />
              <input type="hidden" name="id" value={r.id} />
              <ConfirmSubmit confirmLabel="Yes, delete" question="Delete this special rate?">
                Delete
              </ConfirmSubmit>
            </InPlaceForm>
          </li>
        ))}
        {rates.length === 0 ? <li className="py-3 text-sm text-ink/60">None yet. Every order pays the standard rate.</li> : null}
      </ul>
      <div className="mt-3 rounded-field bg-mint-soft p-4">{form()}</div>
    </LeafCard>
  );
}
