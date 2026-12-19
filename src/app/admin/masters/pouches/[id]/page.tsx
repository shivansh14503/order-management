import type { Metadata } from "next";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PouchShapeFields } from "@/components/masters/pouch-form";
import { Button, ButtonLink } from "@/components/ui/button";
import { DateInput } from "@/components/ui/date-input";
import { Input, Label, Select, todayIST } from "@/components/ui/inputs";
import { CardTitle, LeafCard } from "@/components/ui/leaf-card";
import { PageHeader } from "@/components/ui/page-header";
import { requirePageRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { displayName, sizeText } from "@/lib/sizes";
import { deletePouch, savePouch } from "../../actions";

export const metadata: Metadata = { title: "Pouch" };

export default async function PouchPage({ params }: PageProps<"/admin/masters/pouches/[id]">) {
  await requirePageRole("ADMIN");
  const { id } = await params;
  const isNew = id === "new";
  const [pouch, labels, used] = await Promise.all([
    isNew ? null : db.pouch.findUnique({ where: { id } }),
    db.labelSpec.findMany({ orderBy: { code: "asc" } }),
    isNew ? 0 : db.orderItem.count({ where: { pouchId: id } }),
  ]);
  if (!isNew && !pouch) notFound();

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={pouch ? `Pouch ${displayName(pouch.code)}` : "Add a pouch"} subtitle={pouch ? undefined : "Any size. It appears for partners once it has fill weights."} />
      <Link href="/admin/masters?tab=pouches" className="-mt-4 w-fit text-sm text-ocean">
        ← All pouches
      </Link>
      {labels.length === 0 ? (
        <LeafCard tone="orange">
          Every pouch needs a label size.{" "}
          <Link href="/admin/masters?tab=labels" className="text-ocean underline">
            Add a label size first
          </Link>
          .
        </LeafCard>
      ) : null}

      <form action={savePouch} className="flex flex-col gap-6">
        {pouch ? <input type="hidden" name="id" value={pouch.id} /> : null}
        <LeafCard tone="white">
          <CardTitle>Size and label</CardTitle>
          <div className="mt-4">
            <PouchShapeFields
              value={{
                code: pouch?.code ?? "",
                type: pouch?.type ?? "",
                unit: pouch?.unit ?? "IN",
                widthIn: pouch?.widthIn ?? null,
                heightIn: pouch?.heightIn ?? null,
                labelSpecId: pouch?.labelSpecId ?? "",
                zone: pouch ? { x: pouch.zoneX, y: pouch.zoneY, w: pouch.zoneW, h: pouch.zoneH } : null,
              }}
              labels={labels.map((l) => ({ id: l.id, code: l.code, widthIn: l.widthIn, heightIn: l.heightIn, size: sizeText(l.widthIn, l.heightIn, l.unit) }))}
            />
          </div>
        </LeafCard>

        {!pouch ? (
          <LeafCard tone="white">
            <CardTitle>Rates</CardTitle>
            <p className="mt-1 text-sm text-ink/70">Per pouch. You can change them later with a start date.</p>
            <div className="mt-4 flex flex-wrap items-end gap-3">
              <Label text="Pouch rate (₹)">
                <Input name="pouchRate" inputMode="decimal" className="w-32" required />
              </Label>
              <Label text="Shipping per pouch (₹)">
                <Input name="shippingRate" inputMode="decimal" className="w-32" required />
              </Label>
              <Label text="Rates start">
                <DateInput name="effectiveFrom" defaultValue={todayIST()} required />
              </Label>
            </div>
          </LeafCard>
        ) : null}

        <LeafCard tone="mint">
          <CardTitle>Ordering</CardTitle>
          <div className="mt-4 flex flex-wrap items-end gap-3">
            <Label text="Minimum quantity">
              <Input name="minQty" inputMode="numeric" defaultValue={String(pouch?.minQty ?? 500)} className="w-28" required />
            </Label>
            <Label text="In steps of">
              <Input name="qtyStep" inputMode="numeric" defaultValue={String(pouch?.qtyStep ?? 100)} className="w-28" required />
            </Label>
            {/* Order in lists is changed with the arrows on the Pouches tab; a new pouch goes last. */}
            <input type="hidden" name="sortOrder" value={pouch ? String(pouch.sortOrder) : ""} />
            <label className="flex items-center gap-2 pb-2 text-sm">
              <input type="checkbox" name="active" defaultChecked={pouch?.active ?? true} className="size-4 accent-leaf" /> Offered to partners
            </label>
          </div>
          <CardTitle className="mt-6">Fill weight</CardTitle>
          <p className="mt-1 text-sm">
            Fixed: each fruit&apos;s weight is set by you. Partner chooses: partners pick a weight on a slider between the minimum and maximum and the price follows.
            One fruit can have its own rule, set on the fruit.
          </p>
          <div className="mt-3 flex flex-wrap items-end gap-3">
            <Label text="Weight is">
              <Select name="fillMode" defaultValue={pouch?.fillMode ?? "FIXED"}>
                <option value="FIXED">Fixed by SnoBite</option>
                <option value="ADJUSTABLE">Partner chooses</option>
              </Select>
            </Label>
            <Label text="Minimum g">
              <Input name="minFillGrams" inputMode="numeric" defaultValue={pouch?.minFillGrams?.toString() ?? ""} className="w-24" />
            </Label>
            <Label text="Maximum g">
              <Input name="maxFillGrams" inputMode="numeric" defaultValue={pouch?.maxFillGrams?.toString() ?? ""} className="w-24" />
            </Label>
            <Label text="Step g">
              <Input name="fillStepGrams" inputMode="numeric" defaultValue={String(pouch?.fillStepGrams ?? 5)} className="w-24" />
            </Label>
          </div>
        </LeafCard>

        <div className="flex flex-wrap gap-3">
          <Button type="submit">{pouch ? "Save pouch" : "Add pouch"}</Button>
          <ButtonLink href="/admin/masters?tab=pouches" variant="outline">
            Cancel
          </ButtonLink>
        </div>
      </form>

      {pouch ? (
        <LeafCard tone="white">
          <CardTitle>Delete this pouch</CardTitle>
          {used > 0 ? (
            <p className="mt-1 text-sm">
              It is on {used} order line{used === 1 ? "" : "s"}, so it can&apos;t be deleted. Untick &quot;Offered to partners&quot; above to hide it.
            </p>
          ) : (
            <form action={deletePouch} className="mt-2 flex flex-wrap items-center gap-3">
              <input type="hidden" name="id" value={pouch.id} />
              <p className="text-sm">No order uses it. Deleting also removes its rates and fill weights.</p>
              <ConfirmSubmit variant="outline" className="border-danger! hover:bg-danger! hover:text-white!" confirmLabel="Yes, delete pouch" question="This can't be undone.">
              Delete pouch
            </ConfirmSubmit>
            </form>
          )}
        </LeafCard>
      ) : null}
    </div>
  );
}
