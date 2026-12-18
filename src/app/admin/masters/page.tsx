import type { Metadata } from "next";
import { Zap } from "lucide-react";
import { RateEditor } from "@/components/masters/rate-editor";
import { Button } from "@/components/ui/button";
import { Flash } from "@/components/ui/flash";
import { Input, Label, Select, todayIST } from "@/components/ui/inputs";
import { CardTitle, LeafCard } from "@/components/ui/leaf-card";
import { PageHeader } from "@/components/ui/page-header";
import { TabLinks } from "@/components/ui/tabs";
import { Table, Td, Th } from "@/components/ui/table";
import { requirePageRole } from "@/lib/auth";
import { getCatalog } from "@/lib/catalog";
import { db } from "@/lib/db";
import { formatPaise } from "@/lib/format";
import { pastelBg } from "@/lib/pastel";
import { saveFills, savePouch, saveProduct, saveTerm } from "./actions";

export const metadata: Metadata = { title: "Masters" };

const TABS = [
  { key: "products", label: "Products" },
  { key: "packs", label: "Pouches, labels & shipping" },
  { key: "fills", label: "Fill weights" },
  { key: "terms", label: "Payment terms" },
];
const PASTELS = ["pineapple", "mango", "orange", "strawberry", "kiwi", "apple", "banana"];

export default async function MastersPage({ searchParams }: PageProps<"/admin/masters">) {
  await requirePageRole("ADMIN");
  const sp = await searchParams;
  const tab = TABS.some((t) => t.key === sp.tab) ? (sp.tab as string) : "products";

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Masters" subtitle="Rates have start dates. A change never alters orders already placed." />
      <TabLinks tabs={TABS.map((t) => ({ ...t, href: `/admin/masters?tab=${t.key}` }))} active={tab} />
      <Flash ok={sp.ok} error={sp.error} />
      {tab === "products" ? <ProductsTab /> : null}
      {tab === "packs" ? <PacksTab /> : null}
      {tab === "fills" ? <FillsTab /> : null}
      {tab === "terms" ? <TermsTab /> : null}
      <PriceCheck />
    </div>
  );
}

async function ProductsTab() {
  const products = await db.product.findMany({
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    include: { rates: true, bulkRates: true, _count: { select: { fills: true } } },
  });
  return (
    <>
      <LeafCard tone="white">
        <CardTitle>Products and rate per kg</CardTitle>
        <Table className="mt-4">
          <thead>
            <tr>
              <Th>Product</Th>
              <Th>White label rate per kg</Th>
              <Th>Bulk rate per kg</Th>
              <Th>Details</Th>
            </tr>
          </thead>
          <tbody>
            {products.map((p) => (
              <tr key={p.id} className={p.active ? "" : "opacity-60"}>
                <Td className="w-48">
                  <span className="flex items-center gap-2">
                    <span className={`inline-block size-4 rounded-full ${pastelBg(p.pastel)}`} aria-hidden />
                    <span className="font-bold">{p.name}</span>
                  </span>
                  <span className="text-xs text-ink/60">
                    {p._count.fills} pouch size{p._count.fills === 1 ? "" : "s"}
                    {p.active ? "" : " · hidden"}
                  </span>
                </Td>
                <Td className="w-64">
                  <RateEditor
                    kind="product"
                    id={p.id}
                    tab="products"
                    unit=" / kg"
                    label={`${p.name} per kg`}
                    rows={p.rates.map((r) => ({ id: r.id, amount: r.ratePerKgPaise, effectiveFrom: r.effectiveFrom }))}
                  />
                </Td>
                <Td className="w-64">
                  <RateEditor
                    kind="bulk"
                    id={p.id}
                    tab="products"
                    unit=" / kg"
                    label={`${p.name} bulk per kg`}
                    rows={p.bulkRates.map((r) => ({ id: r.id, amount: r.ratePerKgPaise, effectiveFrom: r.effectiveFrom }))}
                  />
                </Td>
                <Td>
                  <form action={saveProduct} className="flex flex-wrap items-end gap-2">
                    <input type="hidden" name="id" value={p.id} />
                    <Label text="Name">
                      <Input name="name" defaultValue={p.name} className="w-32" required />
                    </Label>
                    <Label text="HSN">
                      <Input name="hsnCode" defaultValue={p.hsnCode ?? ""} className="w-28" />
                    </Label>
                    <Label text="GST %">
                      <Input name="gstPct" defaultValue={String(p.gstBps / 100)} className="w-20" required />
                    </Label>
                    <Label text="Colour">
                      <Select name="pastel" defaultValue={p.pastel}>
                        {PASTELS.map((c) => (
                          <option key={c}>{c}</option>
                        ))}
                      </Select>
                    </Label>
                    <Label text="Order">
                      <Input name="sortOrder" defaultValue={String(p.sortOrder)} className="w-16" />
                    </Label>
                    <label className="flex items-center gap-2 pb-2 text-sm">
                      <input type="checkbox" name="active" defaultChecked={p.active} className="size-4 accent-leaf" /> Offered
                    </label>
                    <Button type="submit" size="sm" variant="outline">
                      Save
                    </Button>
                  </form>
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      </LeafCard>

      <LeafCard tone="mint">
        <CardTitle>Add a product</CardTitle>
        <form action={saveProduct} className="mt-4 flex flex-wrap items-end gap-3">
          <Label text="Name">
            <Input name="name" required className="w-40" />
          </Label>
          <Label text="Rate per kg (₹)">
            <Input name="ratePerKg" inputMode="decimal" required className="w-32" />
          </Label>
          <Label text="Rate starts">
            <Input type="date" name="effectiveFrom" defaultValue={todayIST()} required />
          </Label>
          <Label text="HSN">
            <Input name="hsnCode" className="w-28" />
          </Label>
          <Label text="GST %">
            <Input name="gstPct" defaultValue="5" className="w-20" required />
          </Label>
          <Label text="Colour">
            <Select name="pastel" defaultValue="banana">
              {PASTELS.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </Select>
          </Label>
          <input type="hidden" name="active" value="on" />
          <Button type="submit">Add product</Button>
        </form>
      </LeafCard>
    </>
  );
}

async function PacksTab() {
  const pouches = await db.pouch.findMany({
    orderBy: { sortOrder: "asc" },
    include: { rates: true, shippingRates: true, labelSpec: { include: { rates: true } } },
  });
  return (
    <LeafCard tone="white">
      <CardTitle>Pouches, labels and shipping</CardTitle>
      <p className="mt-1 text-sm text-ink/70">
        All rates are per pouch. Each pouch size comes with one label size. With &quot;Partner chooses&quot;, partners pick the fill weight on a slider between
        the minimum and maximum, starting from each fruit&apos;s fill weight, and the price follows the weight.
      </p>
      <Table className="mt-4">
        <thead>
          <tr>
            <Th>Pouch</Th>
            <Th>Pouch rate</Th>
            <Th>White label</Th>
            <Th>Shipping</Th>
            <Th>Ordering and mockup</Th>
          </tr>
        </thead>
        <tbody>
          {pouches.map((p) => (
            <tr key={p.id} className={p.active ? "" : "opacity-60"}>
              <Td>
                <span className="font-display text-lg text-ocean">{p.code.replace("x", " × ")}</span>
                <span className="block text-xs text-ink/60">inches</span>
              </Td>
              <Td>
                <RateEditor kind="pouch" id={p.id} tab="packs" label={`${p.code} pouch`} rows={p.rates.map((r) => ({ id: r.id, amount: r.ratePaise, effectiveFrom: r.effectiveFrom }))} />
              </Td>
              <Td>
                <span className="mb-1 block text-sm">{p.labelSpec.code.replace("x", " × ")} label</span>
                <RateEditor kind="label" id={p.labelSpec.id} tab="packs" label={`${p.labelSpec.code} label`} rows={p.labelSpec.rates.map((r) => ({ id: r.id, amount: r.ratePaise, effectiveFrom: r.effectiveFrom }))} />
              </Td>
              <Td>
                <RateEditor kind="shipping" id={p.id} tab="packs" label={`${p.code} shipping`} rows={p.shippingRates.map((r) => ({ id: r.id, amount: r.ratePaise, effectiveFrom: r.effectiveFrom }))} />
              </Td>
              <Td>
                <form action={savePouch} className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <input type="hidden" name="id" value={p.id} />
                  <Label text="Min qty">
                    <Input name="minQty" defaultValue={String(p.minQty)} className="w-24" />
                  </Label>
                  <Label text="Step">
                    <Input name="qtyStep" defaultValue={String(p.qtyStep)} className="w-20" />
                  </Label>
                  <label className="col-span-2 flex items-center gap-2 self-end pb-2 text-sm">
                    <input type="checkbox" name="active" defaultChecked={p.active} className="size-4 accent-leaf" /> Offered
                  </label>
                  <Label text="Fill weight">
                    <Select name="fillMode" defaultValue={p.fillMode} aria-label={`${p.code} fill weight`}>
                      <option value="FIXED">Fixed by SnoBite</option>
                      <option value="ADJUSTABLE">Partner chooses</option>
                    </Select>
                  </Label>
                  <Label text="Min g">
                    <Input name="minFillGrams" aria-label={`${p.code} minimum grams`} defaultValue={p.minFillGrams != null ? String(p.minFillGrams) : ""} className="w-20" />
                  </Label>
                  <Label text="Max g">
                    <Input name="maxFillGrams" aria-label={`${p.code} maximum grams`} defaultValue={p.maxFillGrams != null ? String(p.maxFillGrams) : ""} className="w-20" />
                  </Label>
                  <Label text="Step g">
                    <Input name="fillStepGrams" aria-label={`${p.code} gram step`} defaultValue={String(p.fillStepGrams)} className="w-20" />
                  </Label>
                  {(["zoneX", "zoneY", "zoneW", "zoneH"] as const).map((k) => (
                    <Label key={k} text={{ zoneX: "Label left %", zoneY: "Label top %", zoneW: "Label width %", zoneH: "Label height %" }[k]}>
                      <Input name={k} defaultValue={String(Math.round(p[k] * 1000) / 10)} className="w-20" />
                    </Label>
                  ))}
                  <Button type="submit" size="sm" variant="outline" className="col-span-2 w-fit">
                    Save
                  </Button>
                </form>
              </Td>
            </tr>
          ))}
        </tbody>
      </Table>
    </LeafCard>
  );
}

async function FillsTab() {
  const [products, pouches, fills] = await Promise.all([
    db.product.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }] }),
    db.pouch.findMany({ orderBy: { sortOrder: "asc" } }),
    db.productPouchFill.findMany(),
  ]);
  const fillOf = (prod: string, pouch: string) => fills.find((f) => f.productId === prod && f.pouchId === pouch)?.fillGrams;
  return (
    <LeafCard tone="mint">
      <CardTitle>Fill weight per pouch</CardTitle>
      <p className="mt-1 text-sm">
        Grams of fruit in each pouch. Partners can&apos;t change it. Leave a cell empty to not offer that pouch for that fruit.
      </p>
      <form action={saveFills} className="mt-4 flex flex-col gap-4">
        <div className="leaf bg-white p-4">
          <Table>
            <thead>
              <tr>
                <Th>Fruit</Th>
                {pouches.map((p) => (
                  <Th key={p.id} className="text-center">
                    Pouch {p.code.replace("x", "×")}
                    {p.fillMode === "ADJUSTABLE" ? (
                      <span className="block normal-case tracking-normal text-ink/60">
                        partner chooses {p.minFillGrams}–{p.maxFillGrams} g; this is the start
                      </span>
                    ) : null}
                  </Th>
                ))}
              </tr>
            </thead>
            <tbody>
              {products.map((prod) => (
                <tr key={prod.id}>
                  <Td className="font-bold">{prod.name}</Td>
                  {pouches.map((pouch) => (
                    <Td key={pouch.id} className="text-center">
                      <span className="inline-flex items-center gap-1">
                        <Input
                          name={`fill:${prod.id}:${pouch.id}`}
                          defaultValue={fillOf(prod.id, pouch.id)?.toString() ?? ""}
                          inputMode="numeric"
                          aria-label={`${prod.name} grams in ${pouch.code}`}
                          className="w-20 text-center"
                        />
                        g
                      </span>
                    </Td>
                  ))}
                </tr>
              ))}
            </tbody>
          </Table>
        </div>
        <Button type="submit" className="w-fit">
          Save fill weights
        </Button>
      </form>
    </LeafCard>
  );
}

async function TermsTab() {
  const terms = await db.paymentTerm.findMany({ orderBy: { name: "asc" }, include: { _count: { select: { customers: true } } } });
  const row = (t?: (typeof terms)[number]) => (
    <form action={saveTerm} className="flex flex-wrap items-end gap-2">
      {t ? <input type="hidden" name="id" value={t.id} /> : null}
      <Label text="Name">
        <Input name="name" defaultValue={t?.name} required className="w-72" />
      </Label>
      <Label text="Type">
        <Select name="type" defaultValue={t?.type ?? "SPLIT"}>
          <option value="ADVANCE">Full advance</option>
          <option value="SPLIT">Part advance</option>
          <option value="CREDIT">Credit</option>
        </Select>
      </Label>
      <Label text="Advance %">
        <Input name="advancePct" defaultValue={String(t?.advancePct ?? 50)} className="w-20" />
      </Label>
      <Label text="Credit days">
        <Input name="creditDays" defaultValue={t?.creditDays?.toString() ?? ""} className="w-20" />
      </Label>
      <label className="flex items-center gap-2 pb-2 text-sm">
        <input type="checkbox" name="isDefault" defaultChecked={t?.isDefault} className="size-4 accent-leaf" /> Default
      </label>
      {t ? (
        <label className="flex items-center gap-2 pb-2 text-sm">
          <input type="checkbox" name="active" defaultChecked={t.active} className="size-4 accent-leaf" /> Active
        </label>
      ) : null}
      <Button type="submit" size="sm" variant={t ? "outline" : "primary"}>
        {t ? "Save" : "Add term"}
      </Button>
      {t ? <span className="pb-2 text-xs text-ink/60">{t._count.customers} customers</span> : null}
    </form>
  );
  return (
    <LeafCard tone="white">
      <CardTitle>Payment terms</CardTitle>
      <p className="mt-1 text-sm text-ink/70">
        Full advance: paid before production. Part advance: the advance before production, the balance before dispatch. Credit: no
        payment gate, within the customer&apos;s credit limit. Ignored fields are fine to leave.
      </p>
      <div className="mt-4 flex flex-col gap-4 divide-y divide-ink/5">
        {terms.map((t) => (
          <div key={t.id} className="pt-4">
            {row(t)}
          </div>
        ))}
        <div className="pt-4">{row()}</div>
      </div>
    </LeafCard>
  );
}

async function PriceCheck() {
  const catalog = await getCatalog();
  const pouchCode = new Map(catalog.pouches.map((p) => [p.id, p.code]));
  return (
    <LeafCard tone="pineapple">
      <h2 className="flex items-center gap-2 text-[21px] text-ink">
        <Zap className="size-5 text-leaf-deep" aria-hidden /> Live price check
      </h2>
      <p className="text-sm text-ink/70">Standard price per piece today, from the rates above.</p>
      <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {catalog.products.flatMap((prod) =>
          prod.options.map((o) => (
            <div key={`${prod.id}-${o.pouchId}`} className="rounded-[18px] bg-white/80 p-4">
              <p className="text-ocean">
                {prod.name} · {pouchCode.get(o.pouchId)}
              </p>
              <p className="text-xs text-ink/70">
                {o.fillGrams} g × {formatPaise(o.price.ratePerKgPaise)}/kg = {formatPaise(o.price.fruitPaise)} + pouch{" "}
                {formatPaise(o.price.pouchRatePaise)} + label {formatPaise(o.price.labelRatePaise)} + shipping{" "}
                {formatPaise(o.price.shippingRatePaise)}
              </p>
              <p className="mt-1 font-bold text-leaf-deep">= {formatPaise(o.price.unitPricePaise)} per piece</p>
            </div>
          )),
        )}
      </div>
    </LeafCard>
  );
}
