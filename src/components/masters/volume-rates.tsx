import { deleteVolumeRate, saveVolumeRate } from "@/app/admin/masters/actions";
import { Button } from "@/components/ui/button";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import { Input, Label, Select } from "@/components/ui/inputs";
import { CardTitle, LeafCard } from "@/components/ui/leaf-card";
import { formatPaise } from "@/lib/format";
import { displayName } from "@/lib/sizes";
import { volumeRatePerKg, type VolumeRate } from "@/lib/volume";

type PouchOption = { id: string; code: string };

/** A product's quantity rates: from how many pouches the rate per kg drops, and to what. */
export function VolumeRatesCard({
  product,
  standardPaise,
  rates,
  pouches,
}: {
  product: { id: string; name: string };
  standardPaise: number | null;
  rates: VolumeRate[];
  pouches: PouchOption[];
}) {
  const form = (r?: VolumeRate) => (
    <form action={saveVolumeRate} className="flex flex-wrap items-end gap-3">
      <input type="hidden" name="productId" value={product.id} />
      {r ? <input type="hidden" name="id" value={r.id} /> : null}
      <Label text="From how many pouches">
        <Input name="minQty" inputMode="numeric" pattern="[0-9,]+" defaultValue={r ? String(r.minQty) : ""} placeholder="700" className="w-36" required />
      </Label>
      <Label text="Pouch size">
        <Select name="pouchId" defaultValue={r?.pouchId ?? ""}>
          <option value="">Any pouch</option>
          {pouches.map((p) => (
            <option key={p.id} value={p.id}>
              {displayName(p.code)}
            </option>
          ))}
        </Select>
      </Label>
      <Label text="Make it cheaper by">
        <Select name="kind" defaultValue={r?.kind ?? "RATE"}>
          <option value="RATE">New rate per kg (₹)</option>
          <option value="AMOUNT_OFF">₹ off per kg</option>
          <option value="PERCENT_OFF">% off per kg</option>
        </Select>
      </Label>
      <Label text="Amount or %">
        <Input name="value" inputMode="decimal" defaultValue={r ? String(r.value / 100) : ""} className="w-28" required />
      </Label>
      <Button type="submit" size="sm" variant={r ? "outline" : "primary"}>
        {r ? "Save" : "Add quantity rate"}
      </Button>
    </form>
  );
  const pouchName = (id: string | null) => (id ? `${displayName(pouches.find((p) => p.id === id)?.code ?? "?")} pouches` : "pouches of any size");
  const how = (r: VolumeRate) =>
    r.kind === "RATE" ? "" : r.kind === "AMOUNT_OFF" ? ` (${formatPaise(r.value)} off)` : ` (${r.value / 100}% off)`;

  return (
    <LeafCard tone="white" id="quantity-rates" className="scroll-mt-6">
      <CardTitle>Quantity rates for {product.name}</CardTitle>
      <p className="mt-1 text-sm text-ink/70">
        Lower the rate per kg for bigger orders. Partners see these rates while they choose a quantity, and how much they would save by ordering more. Quantity is the
        number of pouches of this fruit in one pouch size. If more than one rate fits, the lowest is used; the same goes for partners with a special rate.
      </p>
      <p className="mt-2 text-sm">
        Standard rate today: <b>{standardPaise != null ? `${formatPaise(standardPaise)} per kg` : "not set"}</b>
      </p>
      <ul className="mt-3 flex flex-col divide-y divide-ink/5">
        {rates.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center gap-3 py-3" data-testid="volume-rate">
            <p className="min-w-60 flex-1 text-[15px]">
              From <b>{r.minQty.toLocaleString("en-IN")}</b> {pouchName(r.pouchId)}:{" "}
              <b>{r.kind === "RATE" || standardPaise != null ? `${formatPaise(volumeRatePerKg(r, standardPaise ?? 0))} per kg` : "cheaper rate"}</b>
              {how(r)}
              {standardPaise != null && volumeRatePerKg(r, standardPaise) >= standardPaise ? <span className="block text-xs text-danger">Not cheaper than the standard rate, so it has no effect</span> : null}
            </p>
            <details className="w-full sm:w-auto [&[open]]:w-full">
              <summary className="cursor-pointer list-none text-sm text-ocean underline">Edit</summary>
              <div className="mt-3 rounded-field bg-mint-soft p-4">{form(r)}</div>
            </details>
            <form action={deleteVolumeRate}>
              <input type="hidden" name="productId" value={product.id} />
              <input type="hidden" name="id" value={r.id} />
              <ConfirmSubmit confirmLabel="Yes, delete" question="Delete this quantity rate?">
                Delete
              </ConfirmSubmit>
            </form>
          </li>
        ))}
        {rates.length === 0 ? <li className="py-3 text-sm text-ink/60">None yet. Every quantity pays the standard rate.</li> : null}
      </ul>
      <div className="mt-3 rounded-field bg-mint-soft p-4">{form()}</div>
    </LeafCard>
  );
}
