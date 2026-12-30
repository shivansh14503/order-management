import type { Metadata } from "next";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/inputs";
import { CardTitle, LeafCard } from "@/components/ui/leaf-card";
import { PageHeader } from "@/components/ui/page-header";
import { Table, Td, Th } from "@/components/ui/table";
import { requirePageRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { rateAt } from "@/lib/catalog";
import { VolumeRatesCard } from "@/components/masters/volume-rates";
import { PhotoInput } from "@/components/masters/photo-input";
import { ProductPhoto } from "@/components/orders/product-photo";
import { productImageSrc } from "@/lib/product-image";
import { displayName, sizeText } from "@/lib/sizes";
import { deleteProduct, saveProduct, saveProductFills } from "../../actions";

export const metadata: Metadata = { title: "Product" };

export default async function ProductPage({ params }: PageProps<"/admin/masters/products/[id]">) {
  await requirePageRole("ADMIN");
  const { id } = await params;
  const [p, pouches, used] = await Promise.all([
    db.product.findUnique({ where: { id }, include: { fills: true, rates: true, volumeRates: { orderBy: [{ minQty: "asc" }, { createdAt: "asc" }] } } }),
    db.pouch.findMany({ orderBy: [{ sortOrder: "asc" }, { code: "asc" }] }),
    db.orderItem.count({ where: { productId: id, order: { isTest: false } } }),
  ]);
  if (!p) notFound();

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={p.name} />
      <Link href="/admin/masters?tab=products" className="-mt-4 w-fit text-sm text-ocean">
        ← All products
      </Link>

      <LeafCard tone="white">
        <CardTitle>Details</CardTitle>
        <form action={saveProduct} encType="multipart/form-data" className="mt-4 flex flex-col gap-3">
          <input type="hidden" name="id" value={p.id} />
          <div className="flex flex-wrap items-end gap-3">
            <Label text="Name">
              <Input name="name" defaultValue={p.name} className="w-48" required />
            </Label>
            <Label text="HSN">
              <Input name="hsnCode" defaultValue={p.hsnCode ?? ""} className="w-28" />
            </Label>
            <Label text="GST %">
              <Input name="gstPct" defaultValue={String(p.gstBps / 100)} className="w-20" required />
            </Label>
            {/* Order in lists is changed with the arrows on the Products tab. */}
            <input type="hidden" name="sortOrder" value={String(p.sortOrder)} />
            <label className="flex items-center gap-2 pb-2 text-sm">
              <input type="checkbox" name="active" defaultChecked={p.active} className="size-4 accent-leaf" /> Offered to partners
            </label>
          </div>
          <Label text="Short description partners see (optional)" className="max-w-xl">
            <Input name="description" defaultValue={p.description ?? ""} maxLength={120} placeholder="Sweet, crunchy slices" />
          </Label>
          <div className="flex flex-wrap items-end gap-4">
            <ProductPhoto src={productImageSrc(p)} name={`${p.name} photo`} className="size-28" />
            <PhotoInput label={p.imageUpdatedAt ? "Replace photo (optional)" : "Upload a photo"} />
          </div>
          <Button type="submit" className="w-fit">
            Save details
          </Button>
        </form>
        <p className="mt-3 text-sm text-ink/70">
          Rates per kg are changed on the{" "}
          <Link href="/admin/masters?tab=products" className="text-ocean underline">
            products list
          </Link>
          .
        </p>
      </LeafCard>

      <VolumeRatesCard product={p} standardPaise={rateAt(p.rates, new Date())?.ratePerKgPaise ?? null} rates={p.volumeRates} pouches={pouches} />

      <LeafCard tone="mint">
        <CardTitle>Pouch sizes for {p.name}</CardTitle>
        <p className="mt-1 text-sm">
          Enter the grams of {p.name} in each pouch it is sold in. Leave the weight empty to not sell it in that pouch. Fixed: partners always get that weight.
          Partner chooses: partners pick a weight between the minimum and maximum, and the weight you enter is where the slider starts.
        </p>
        <form action={saveProductFills} className="mt-4 flex flex-col gap-4">
          <input type="hidden" name="productId" value={p.id} />
          <div className="leaf bg-white p-4">
            <Table>
              <thead>
                <tr>
                  <Th>Pouch</Th>
                  <Th>Fill weight</Th>
                  <Th>Weight rule</Th>
                  <Th>If the partner chooses: min, max, step (g)</Th>
                </tr>
              </thead>
              <tbody>
                {pouches.map((pouch) => {
                  const f = p.fills.find((x) => x.pouchId === pouch.id);
                  return (
                    <tr key={pouch.id} className={pouch.active ? "" : "opacity-60"}>
                      <Td>
                        <b>{displayName(pouch.code)}</b>
                        <span className="block text-xs text-ink/60">
                          {sizeText(pouch.widthIn, pouch.heightIn, pouch.unit)}
                          {pouch.active ? "" : " · hidden"}
                        </span>
                      </Td>
                      <Td>
                        <span className="inline-flex items-center gap-1">
                          <Input name={`grams:${pouch.id}`} inputMode="numeric" defaultValue={f?.fillGrams.toString() ?? ""} aria-label={`Grams in ${pouch.code}`} className="w-24 text-center" /> g
                        </span>
                      </Td>
                      <Td>
                        <Select name={`mode:${pouch.id}`} defaultValue={f?.fillMode ?? "FIXED"} aria-label={`Weight rule in ${pouch.code}`}>
                          <option value="FIXED">Fixed</option>
                          <option value="ADJUSTABLE">Partner chooses</option>
                        </Select>
                      </Td>
                      <Td>
                        <span className="flex gap-2">
                          <Input name={`min:${pouch.id}`} inputMode="numeric" defaultValue={f?.minFillGrams?.toString() ?? ""} aria-label={`Minimum grams in ${pouch.code}`} placeholder="min" className="w-20" />
                          <Input name={`max:${pouch.id}`} inputMode="numeric" defaultValue={f?.maxFillGrams?.toString() ?? ""} aria-label={`Maximum grams in ${pouch.code}`} placeholder="max" className="w-20" />
                          <Input name={`step:${pouch.id}`} inputMode="numeric" defaultValue={f?.fillStepGrams?.toString() ?? ""} aria-label={`Gram step in ${pouch.code}`} placeholder="step" className="w-20" />
                        </span>
                      </Td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
            {pouches.length === 0 ? <p className="text-sm">No pouches yet. Add one under Pouches.</p> : null}
          </div>
          <Button type="submit" className="w-fit">
            Save pouch sizes
          </Button>
        </form>
      </LeafCard>

      <LeafCard tone="white">
        <CardTitle>Delete this product</CardTitle>
        {used > 0 ? (
          <p className="mt-1 text-sm">
            It is on {used} order line{used === 1 ? "" : "s"}, so it can&apos;t be deleted. Untick &quot;Offered to partners&quot; above to hide it.
          </p>
        ) : (
          <form action={deleteProduct} className="mt-2 flex flex-wrap items-center gap-3">
            <input type="hidden" name="id" value={p.id} />
            <p className="text-sm">No order uses it. Deleting also removes its rates, fill weights and customer special rates.</p>
            <ConfirmSubmit variant="outline" className="border-danger! hover:bg-danger! hover:text-white!" confirmLabel="Yes, delete product" question="This can't be undone.">
              Delete product
            </ConfirmSubmit>
          </form>
        )}
      </LeafCard>
    </div>
  );
}
