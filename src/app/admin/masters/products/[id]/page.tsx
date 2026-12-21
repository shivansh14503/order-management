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
import { pastelColor, pastelStyle } from "@/lib/pastel";
import { BUNDLED_PRODUCT_IMAGES } from "@/lib/product-images";
import { displayName, sizeText } from "@/lib/sizes";
import { deleteProduct, saveProduct, saveProductFills } from "../../actions";

export const metadata: Metadata = { title: "Product" };

export default async function ProductPage({ params }: PageProps<"/admin/masters/products/[id]">) {
  await requirePageRole("ADMIN");
  const { id } = await params;
  const [p, pouches, used] = await Promise.all([
    db.product.findUnique({ where: { id }, include: { fills: true } }),
    db.pouch.findMany({ orderBy: [{ sortOrder: "asc" }, { code: "asc" }] }),
    db.orderItem.count({ where: { productId: id } }),
  ]);
  if (!p) notFound();
  const bundled = BUNDLED_PRODUCT_IMAGES.some((i) => i.url === p.imageUrl);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={p.name} />
      <Link href="/admin/masters?tab=products" className="-mt-4 w-fit text-sm text-ocean">
        ← All products
      </Link>

      <LeafCard tone="white">
        <CardTitle>Details</CardTitle>
        <form action={saveProduct} className="mt-4 flex flex-col gap-3">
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
            <Label text="Tile colour">
              <input type="color" name="pastel" defaultValue={pastelColor(p.pastel)} className="h-10 w-16 cursor-pointer rounded-field border border-ink bg-white p-1" />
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
            <div className="grid size-24 shrink-0 place-items-center overflow-hidden rounded-field border border-ink/10" style={pastelStyle(p.pastel)}>
              {p.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={p.imageUrl} alt={`${p.name} photo`} className="size-full object-cover" />
              ) : (
                <span className="text-xs text-ink/60">No photo</span>
              )}
            </div>
            <Label text="Photo partners see">
              <Select name="imageUrl" defaultValue={bundled ? p.imageUrl! : ""} className="w-56">
                <option value="">{p.imageUrl && !bundled ? "Own link (below)" : "No photo"}</option>
                {BUNDLED_PRODUCT_IMAGES.map((i) => (
                  <option key={i.url} value={i.url}>
                    {i.label}
                  </option>
                ))}
              </Select>
            </Label>
            <Label text="Or a link to another image (https)">
              <Input name="imageLink" type="url" defaultValue={p.imageUrl && !bundled ? p.imageUrl : ""} placeholder="https://" className="w-72" />
            </Label>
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

      <LeafCard tone="mint">
        <CardTitle>Pouch sizes for {p.name}</CardTitle>
        <p className="mt-1 text-sm">
          Enter the grams of {p.name} in each pouch it is sold in. Leave the weight empty to not sell it in that pouch. The weight rule normally comes from the pouch;
          choose another here only if {p.name} should differ.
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
                  const pouchRule = pouch.fillMode === "ADJUSTABLE" ? `partner chooses ${pouch.minFillGrams}–${pouch.maxFillGrams} g` : "fixed";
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
                        <Select name={`mode:${pouch.id}`} defaultValue={f?.fillMode ?? ""} aria-label={`Weight rule in ${pouch.code}`}>
                          <option value="">Same as the pouch ({pouchRule})</option>
                          <option value="FIXED">Fixed by SnoBite</option>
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
