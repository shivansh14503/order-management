import type { Metadata } from "next";
import { SaveForm } from "@/components/admin/save-form";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Beside, Input, Label } from "@/components/ui/inputs";
import { CardTitle, LeafCard } from "@/components/ui/leaf-card";
import { CodeInput } from "@/components/ui/limited-input";
import { PageHeader } from "@/components/ui/page-header";
import { requirePageRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { rateAt } from "@/lib/catalog";
import { PouchSizesForm } from "@/components/masters/pouch-sizes";
import { VolumeRatesCard } from "@/components/masters/volume-rates";
import { PhotoInput } from "@/components/masters/photo-input";
import { ProductPhoto } from "@/components/orders/product-photo";
import { MAX_TEXT } from "@/lib/limits";
import { productImageSrc } from "@/lib/product-image";
import { displayName, sizeText } from "@/lib/sizes";
import { deleteProduct, saveProduct } from "../../actions";

export const metadata: Metadata = { title: "Product" };

export default async function ProductPage({ params }: PageProps<"/admin/masters/products/[id]">) {
  await requirePageRole("ADMIN");
  const { id } = await params;
  const [p, pouches, used] = await Promise.all([
    db.product.findUnique({ where: { id }, include: { fills: true, rates: true, volumeRates: { orderBy: { minGrams: "asc" } } } }),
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
        <SaveForm check="product" action={saveProduct} className="mt-4 flex flex-col gap-3">
          <input type="hidden" name="id" value={p.id} />
          <div className="flex flex-wrap items-start gap-3">
            <Label text="Name">
              <Input name="name" defaultValue={p.name} maxLength={MAX_TEXT.name} className="w-48" />
            </Label>
            <Label text="HSN">
              <CodeInput kind="hsn" name="hsnCode" defaultValue={p.hsnCode ?? ""} className="w-28" />
            </Label>
            <Label text="GST %">
              <Input name="gstPct" inputMode="decimal" defaultValue={String(p.gstBps / 100)} className="w-20" />
            </Label>
            <Beside>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="active" defaultChecked={p.active} className="size-4 accent-leaf" /> Offered to partners
              </label>
            </Beside>
          </div>
          <Label text="Short description partners see (optional)" className="max-w-xl">
            <Input name="description" defaultValue={p.description ?? ""} maxLength={MAX_TEXT.blurb} placeholder="Sweet, crunchy slices" />
          </Label>
          <div className="flex flex-wrap items-end gap-4">
            <ProductPhoto src={productImageSrc(p)} name={`${p.name} photo`} className="size-28" />
            <PhotoInput key={p.imageUpdatedAt?.getTime()} label={p.imageUpdatedAt ? "Replace photo (optional)" : "Upload a photo"} />
          </div>
          <Button type="submit" className="w-fit">
            Save details
          </Button>
        </SaveForm>
        <p className="mt-3 text-sm text-ink/70">
          Rates per kg are changed on the{" "}
          <Link href="/admin/masters?tab=products" className="text-ocean underline">
            products list
          </Link>
          .
        </p>
      </LeafCard>

      <VolumeRatesCard product={p} standardPaise={rateAt(p.rates, new Date())?.ratePerKgPaise ?? null} rates={p.volumeRates} />

      <LeafCard tone="mint" id="pouch-sizes" className="scroll-mt-6">
        <CardTitle>Pouch sizes for {p.name}</CardTitle>
        <p className="mt-1 text-sm">
          Choose how {p.name} is sold in each pouch. Fixed weight: every pouch gets the same grams. Partner chooses: partners pick a weight between the lightest and the
          heaviest you allow; the steps and the starting weight can be left empty.
        </p>
        <PouchSizesForm
          productId={p.id}
          pouches={pouches.map((pouch) => ({ id: pouch.id, name: displayName(pouch.code), size: sizeText(pouch.widthIn, pouch.heightIn, pouch.unit), active: pouch.active }))}
          fills={Object.fromEntries(p.fills.map(({ pouchId, fillGrams, fillMode, minFillGrams, maxFillGrams, fillStepGrams }) => [pouchId, { fillGrams, fillMode, minFillGrams, maxFillGrams, fillStepGrams }]))}
        />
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
