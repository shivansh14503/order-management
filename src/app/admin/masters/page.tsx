import type { Metadata } from "next";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import Link from "next/link";
import { AlertTriangle, Pencil, Plus, Zap } from "lucide-react";
import { RateEditor } from "@/components/masters/rate-editor";
import { Button, ButtonLink } from "@/components/ui/button";
import { DateInput } from "@/components/ui/date-input";
import { Input, Label, Select, todayIST } from "@/components/ui/inputs";
import { CardTitle, LeafCard } from "@/components/ui/leaf-card";
import { PageHeader } from "@/components/ui/page-header";
import { TabLinks } from "@/components/ui/tabs";
import { Table, Td, Th } from "@/components/ui/table";
import { requirePageRole } from "@/lib/auth";
import { getCatalog, getCatalogGaps } from "@/lib/catalog";
import { db } from "@/lib/db";
import { formatPaise } from "@/lib/format";
import { DEFAULT_TILE_COLOR, pastelStyle } from "@/lib/pastel";
import { displayName, fromInches, sizeText } from "@/lib/sizes";
import { StatePicker } from "@/components/masters/state-picker";
import { MoveButtons, ShownSwitch } from "@/components/masters/list-controls";
import {
  deleteLabel,
  deleteShippingRule,
  deleteTerm,
  deleteZone,
  saveFills,
  saveLabel,
  saveProduct,
  saveShippingRule,
  saveTerm,
  saveZone,
} from "./actions";

export const metadata: Metadata = { title: "Masters" };

const TABS = [
  { key: "products", label: "Products" },
  { key: "pouches", label: "Pouches" },
  { key: "labels", label: "Labels" },
  { key: "shipping", label: "Shipping" },
  { key: "fills", label: "Fill weights" },
  { key: "terms", label: "Payment terms" },
  { key: "price", label: "Price check" },
];

/** The main "add" action for each tab, shown at the top right of the page. */
const ADD_ACTION: Record<string, { label: string; href: string }> = {
  products: { label: "Add a product", href: "/admin/masters?tab=products#add" },
  pouches: { label: "Add a pouch", href: "/admin/masters/pouches/new" },
  labels: { label: "Add a label size", href: "/admin/masters?tab=labels#add" },
  shipping: { label: "Add a rule", href: "/admin/masters?tab=shipping#add" },
  terms: { label: "Add a payment term", href: "/admin/masters?tab=terms#add" },
};

export default async function MastersPage({ searchParams }: PageProps<"/admin/masters">) {
  await requirePageRole("ADMIN");
  const sp = await searchParams;
  const tab = TABS.some((t) => t.key === sp.tab) ? (sp.tab as string) : sp.tab === "packs" ? "pouches" : "products";

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Masters"
        subtitle="Everything partners can order, and what it costs. Rates have start dates. A change never alters orders already placed."
        actions={
          ADD_ACTION[tab] ? (
            <ButtonLink href={ADD_ACTION[tab].href}>
              <Plus className="size-4" aria-hidden /> {ADD_ACTION[tab].label}
            </ButtonLink>
          ) : null
        }
      />
      <TabLinks tabs={TABS.map((t) => ({ ...t, href: `/admin/masters?tab=${t.key}` }))} active={tab} />
      <Gaps />
      {tab === "products" ? <ProductsTab /> : null}
      {tab === "pouches" ? <PouchesTab /> : null}
      {tab === "labels" ? <LabelsTab /> : null}
      {tab === "shipping" ? <ShippingTab /> : null}
      {tab === "fills" ? <FillsTab /> : null}
      {tab === "terms" ? <TermsTab /> : null}
      {tab === "price" ? <PriceCheck /> : null}
    </div>
  );
}

/** Anything set up here that partners can't order right now, with the reason. */
async function Gaps() {
  const gaps = await getCatalogGaps();
  if (!gaps.length) return null;
  return (
    <LeafCard tone="orange" data-testid="gaps">
      <h2 className="flex items-center gap-2 text-[21px] text-ink">
        <AlertTriangle className="size-5" aria-hidden /> Not on sale yet
      </h2>
      <p className="text-sm text-ink/80">Partners can&apos;t order these until the missing part is filled in.</p>
      <ul className="mt-3 flex flex-col gap-1 text-sm">
        {gaps.map((g, i) => (
          <li key={i}>
            <b>{g.what}:</b> {g.why}.{" "}
            <Link href={`/admin/masters?tab=${g.tab}`} className="text-ocean underline">
              Fix
            </Link>
          </li>
        ))}
      </ul>
    </LeafCard>
  );
}

function DeleteButton({ action, id, label }: { action: (fd: FormData) => Promise<void>; id: string; label: string }) {
  return (
    <form action={action}>
      <input type="hidden" name="id" value={id} />
      <ConfirmSubmit confirmLabel="Yes, delete" question={`${label}?`} aria-label={label}>
        Delete
      </ConfirmSubmit>
    </form>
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
              <Th className="w-10">
                <span className="sr-only">Order</span>
              </Th>
              <Th>Product</Th>
              <Th>Rate per kg in pouches</Th>
              <Th>Bulk rate per kg</Th>
              <Th>Pouch sizes</Th>
              <Th>Partners</Th>
              <Th />
            </tr>
          </thead>
          <tbody>
            {products.map((p, i) => (
              <tr key={p.id}>
                <Td className="px-0">
                  <MoveButtons kind="product" id={p.id} first={i === 0} last={i === products.length - 1} label={p.name} />
                </Td>
                <Td className={p.active ? "w-56" : "w-56 opacity-60"}>
                  <span className="flex items-center gap-2">
                    {p.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={p.imageUrl} alt="" className="size-9 rounded-full border border-ink/10 object-cover" style={pastelStyle(p.pastel)} />
                    ) : (
                      <span className="inline-block size-4 rounded-full border border-ink/10" style={pastelStyle(p.pastel)} aria-hidden />
                    )}
                    <span className="font-bold">{p.name}</span>
                  </span>
                  <span className="text-xs text-ink/60">
                    GST {p.gstBps / 100}%{p.hsnCode ? ` · HSN ${p.hsnCode}` : ""}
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
                <Td>{p._count.fills ? `${p._count.fills} pouch size${p._count.fills === 1 ? "" : "s"}` : <span className="text-danger">None yet</span>}</Td>
                <Td>
                  <ShownSwitch kind="product" id={p.id} on={p.active} label={p.name} />
                </Td>
                <Td>
                  <ButtonLink href={`/admin/masters/products/${p.id}`} size="sm" variant="outline" aria-label={`Edit ${p.name}`}>
                    <Pencil className="size-3" aria-hidden /> Edit
                  </ButtonLink>
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      </LeafCard>

      <LeafCard tone="mint" id="add" className="scroll-mt-6">
        <CardTitle>Add a product</CardTitle>
        <form action={saveProduct} className="mt-4 flex flex-wrap items-end gap-3">
          <Label text="Name">
            <Input name="name" required className="w-40" />
          </Label>
          <Label text="Rate per kg (₹)">
            <Input name="ratePerKg" inputMode="decimal" required className="w-32" />
          </Label>
          <Label text="Rate starts">
            <DateInput name="effectiveFrom" defaultValue={todayIST()} required />
          </Label>
          <Label text="HSN">
            <Input name="hsnCode" className="w-28" />
          </Label>
          <Label text="GST %">
            <Input name="gstPct" defaultValue="5" className="w-20" required />
          </Label>
          <Label text="Colour">
            <input type="color" name="pastel" defaultValue={DEFAULT_TILE_COLOR} className="h-10 w-16 cursor-pointer rounded-field border border-ink bg-white p-1" />
          </Label>
          <input type="hidden" name="active" value="on" />
          <Button type="submit">Add product</Button>
        </form>
        <p className="mt-2 text-sm text-ink/70">Next you choose which pouches it is sold in and how many grams go in each.</p>
      </LeafCard>
    </>
  );
}

async function PouchesTab() {
  const pouches = await db.pouch.findMany({
    orderBy: [{ sortOrder: "asc" }, { code: "asc" }],
    include: { rates: true, shippingRates: true, labelSpec: true, _count: { select: { fills: true } } },
  });
  return (
    <LeafCard tone="white">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <CardTitle>Pouches</CardTitle>
          <p className="mt-1 text-sm text-ink/70">Any size you sell. Each pouch has one label size, chosen by you. All rates are per pouch.</p>
        </div>
      </div>
      <Table className="mt-4">
        <thead>
          <tr>
            <Th className="w-10">
              <span className="sr-only">Order</span>
            </Th>
            <Th>Pouch</Th>
            <Th>Pouch rate</Th>
            <Th>Label</Th>
            <Th>Ordering</Th>
            <Th>Fill weight</Th>
            <Th>Partners</Th>
            <Th />
          </tr>
        </thead>
        <tbody>
          {pouches.map((p, i) => (
            <tr key={p.id}>
              <Td className="px-0">
                <MoveButtons kind="pouch" id={p.id} first={i === 0} last={i === pouches.length - 1} label={`pouch ${p.code}`} />
              </Td>
              <Td className={p.active ? "" : "opacity-60"}>
                <span className="font-display text-lg text-ocean">{displayName(p.code)}</span>
                <span className="block text-xs text-ink/60">
                  {sizeText(p.widthIn, p.heightIn, p.unit)}
                  {p.type ? ` · ${p.type}` : ""}
                </span>
              </Td>
              <Td>
                <RateEditor kind="pouch" id={p.id} tab="pouches" label={`${p.code} pouch`} rows={p.rates.map((r) => ({ id: r.id, amount: r.ratePaise, effectiveFrom: r.effectiveFrom }))} />
              </Td>
              <Td>
                {displayName(p.labelSpec.code)}
                <span className="block text-xs text-ink/60">{sizeText(p.labelSpec.widthIn, p.labelSpec.heightIn, p.labelSpec.unit)}</span>
              </Td>
              <Td>
                Min {p.minQty.toLocaleString("en-IN")}
                <span className="block text-xs text-ink/60">in steps of {p.qtyStep.toLocaleString("en-IN")}</span>
              </Td>
              <Td>
                {p.fillMode === "ADJUSTABLE" ? `Partner chooses ${p.minFillGrams}–${p.maxFillGrams} g` : "Fixed by SnoBite"}
                <span className="block text-xs text-ink/60">
                  {p._count.fills} fruit{p._count.fills === 1 ? "" : "s"}
                </span>
              </Td>
              <Td>
                <ShownSwitch kind="pouch" id={p.id} on={p.active} label={`Pouch ${p.code}`} />
              </Td>
              <Td>
                <ButtonLink href={`/admin/masters/pouches/${p.id}`} size="sm" variant="outline" aria-label={`Edit pouch ${p.code}`}>
                  <Pencil className="size-3" aria-hidden /> Edit
                </ButtonLink>
              </Td>
            </tr>
          ))}
        </tbody>
      </Table>
      {pouches.length === 0 ? <p className="mt-4 text-sm">No pouches yet. Add a label size first, then your first pouch.</p> : null}
    </LeafCard>
  );
}

async function LabelsTab() {
  const labels = await db.labelSpec.findMany({ orderBy: { code: "asc" }, include: { rates: true, pouches: { select: { code: true } } } });
  return (
    <>
      <LeafCard tone="white">
        <CardTitle>Label sizes</CardTitle>
        <p className="mt-1 text-sm text-ink/70">
          The printed label that carries the partner&apos;s brand. The rate is per label. Which label goes on which pouch is set on the pouch.
        </p>
        <Table className="mt-4">
          <thead>
            <tr>
              <Th>Label</Th>
              <Th>Rate per label</Th>
              <Th>Used on</Th>
              <Th>Details</Th>
            </tr>
          </thead>
          <tbody>
            {labels.map((l) => (
              <tr key={l.id}>
                <Td>
                  <span className="font-display text-lg text-ocean">{displayName(l.code)}</span>
                  <span className="block text-xs text-ink/60">{sizeText(l.widthIn, l.heightIn, l.unit)}</span>
                </Td>
                <Td>
                  <RateEditor kind="label" id={l.id} tab="labels" label={`${l.code} label`} rows={l.rates.map((r) => ({ id: r.id, amount: r.ratePaise, effectiveFrom: r.effectiveFrom }))} />
                </Td>
                <Td>{l.pouches.length ? l.pouches.map((p) => `Pouch ${displayName(p.code)}`).join(", ") : <span className="text-ink/60">No pouch yet</span>}</Td>
                <Td>
                  <div className="flex flex-wrap items-end gap-2">
                    <form action={saveLabel} className="flex flex-wrap items-end gap-2">
                      <input type="hidden" name="id" value={l.id} />
                      <Label text="Name">
                        <Input name="code" defaultValue={l.code} className="w-28" aria-label={`${l.code} name`} />
                      </Label>
                      <Label text="Width">
                        <Input name="width" defaultValue={String(fromInches(l.widthIn, l.unit))} className="w-20" aria-label={`${l.code} width`} required />
                      </Label>
                      <Label text="Height">
                        <Input name="height" defaultValue={String(fromInches(l.heightIn, l.unit))} className="w-20" aria-label={`${l.code} height`} required />
                      </Label>
                      <Label text="In">
                        <Select name="unit" defaultValue={l.unit} aria-label={`${l.code} unit`}>
                          <option value="IN">in</option>
                          <option value="CM">cm</option>
                        </Select>
                      </Label>
                      <Button type="submit" size="sm" variant="outline">
                        Save
                      </Button>
                    </form>
                    <DeleteButton action={deleteLabel} id={l.id} label={`Delete label ${l.code}`} />
                  </div>
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      </LeafCard>

      <LeafCard tone="mint" id="add" className="scroll-mt-6">
        <CardTitle>Add a label size</CardTitle>
        <form action={saveLabel} className="mt-4 flex flex-wrap items-end gap-3">
          <Label text="Width">
            <Input name="width" inputMode="decimal" className="w-24" required />
          </Label>
          <Label text="Height">
            <Input name="height" inputMode="decimal" className="w-24" required />
          </Label>
          <Label text="Measured in">
            <Select name="unit" defaultValue="IN">
              <option value="IN">Inches</option>
              <option value="CM">Centimetres</option>
            </Select>
          </Label>
          <Label text="Name (optional)">
            <Input name="code" className="w-32" placeholder="uses the size" />
          </Label>
          <Label text="Rate per label (₹)">
            <Input name="rate" inputMode="decimal" className="w-28" required />
          </Label>
          <Label text="Rate starts">
            <DateInput name="effectiveFrom" defaultValue={todayIST()} required />
          </Label>
          <Button type="submit">Add label</Button>
        </form>
      </LeafCard>
    </>
  );
}

async function ShippingTab() {
  const [pouches, zones, rules] = await Promise.all([
    db.pouch.findMany({ orderBy: [{ sortOrder: "asc" }, { code: "asc" }], include: { shippingRates: true } }),
    db.shippingZone.findMany({ orderBy: { name: "asc" }, include: { _count: { select: { rules: true } } } }),
    db.shippingRule.findMany({ orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] }),
  ]);

  const ruleForm = (r?: (typeof rules)[number]) => (
    <form action={saveShippingRule} className="flex flex-wrap items-end gap-2">
      {r ? <input type="hidden" name="id" value={r.id} /> : null}
      {r ? <input type="hidden" name="sortOrder" value={String(r.sortOrder)} /> : null}
      <Label text="Pouch">
        <Select name="pouchId" defaultValue={r?.pouchId ?? ""}>
          <option value="">Any pouch</option>
          {pouches.map((p) => (
            <option key={p.id} value={p.id}>
              {displayName(p.code)}
            </option>
          ))}
        </Select>
      </Label>
      <Label text="Shipping to">
        <Select name="zoneId" defaultValue={r?.zoneId ?? ""}>
          <option value="">Anywhere</option>
          {zones.map((z) => (
            <option key={z.id} value={z.id}>
              {z.name}
            </option>
          ))}
        </Select>
      </Label>
      <Label text="Quantity at least">
        <Input name="minQty" inputMode="numeric" defaultValue={String(r?.minQty ?? 1)} className="w-28" />
      </Label>
      <Label text="Shipping per pouch (₹)">
        <Input name="rate" inputMode="decimal" defaultValue={r ? String(r.ratePaise / 100) : ""} placeholder="0 = free" className="w-32" required />
      </Label>
      {r ? (
        <label className="flex items-center gap-2 pb-2 text-sm">
          <input type="checkbox" name="active" defaultChecked={r.active} className="size-4 accent-leaf" /> On
        </label>
      ) : null}
      <Button type="submit" size="sm" variant={r ? "outline" : "primary"}>
        {r ? "Save" : "Add rule"}
      </Button>
    </form>
  );

  const zoneName = new Map(zones.map((z) => [z.id, z.name]));
  const pouchName = new Map(pouches.map((p) => [p.id, displayName(p.code)]));
  const ruleSentence = (r: (typeof rules)[number]) => {
    const what = r.pouchId ? `Pouch ${pouchName.get(r.pouchId) ?? "?"}` : "Any pouch";
    const where = r.zoneId ? `to ${zoneName.get(r.zoneId) ?? "?"}` : "to anywhere";
    const qty = r.minQty > 1 ? `, ${r.minQty.toLocaleString("en-IN")}+ pouches` : "";
    return (
      <>
        {what} {where}
        {qty}: <b>{r.ratePaise === 0 ? "free shipping" : `${formatPaise(r.ratePaise)} per pouch`}</b>
      </>
    );
  };

  const zoneForm = (z?: (typeof zones)[number]) => (
    <form action={saveZone} className="flex flex-col gap-3">
      {z ? <input type="hidden" name="id" value={z.id} /> : null}
      <Label text="Group name" className="max-w-xs">
        <Input name="name" defaultValue={z?.name} placeholder="North East, Metro cities…" required />
      </Label>
      <StatePicker selected={z?.states} />
      <Button type="submit" size="sm" variant={z ? "outline" : "primary"} className="w-fit">
        {z ? "Save group" : "Add group"}
      </Button>
    </form>
  );

  return (
    <>
      <LeafCard tone="white">
        <CardTitle>1. Standard shipping per pouch</CardTitle>
        <p className="mt-1 text-sm text-ink/70">Charged on every pouch unless one of your rules below applies. Use ₹0 for free shipping.</p>
        <Table className="mt-4">
          <thead>
            <tr>
              <Th>Pouch</Th>
              <Th>Shipping per pouch</Th>
            </tr>
          </thead>
          <tbody>
            {pouches.map((p) => (
              <tr key={p.id} className={p.active ? "" : "opacity-60"}>
                <Td className="w-48">
                  <span className="font-display text-lg text-ocean">{displayName(p.code)}</span>
                </Td>
                <Td>
                  <RateEditor kind="shipping" id={p.id} tab="shipping" label={`${p.code} shipping`} rows={p.shippingRates.map((r) => ({ id: r.id, amount: r.ratePaise, effectiveFrom: r.effectiveFrom }))} />
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      </LeafCard>

      <LeafCard tone="white">
        <CardTitle>2. Shipping rules (optional)</CardTitle>
        <p className="mt-1 text-sm text-ink/70">
          Use rules to charge a different rate for a pouch, a destination, a large quantity, or any mix of the three. Rules are checked from the top and the first one
          that fits is used. If none fits, the standard rate applies. Quantity is the number of pouches of one fruit and pouch size on the order.
        </p>
        <div className="mt-4 flex flex-col divide-y divide-ink/5">
          {rules.map((r, i) => (
            <div key={r.id} className={`flex flex-wrap items-center gap-3 py-3 ${r.active ? "" : "opacity-70"}`} data-testid="shipping-rule">
              <MoveButtons kind="rule" id={r.id} first={i === 0} last={i === rules.length - 1} label="rule" />
              <span className="grid size-7 place-items-center rounded-full bg-mint text-xs font-bold" aria-label={`Rule ${i + 1}`}>
                {i + 1}
              </span>
              <p className="min-w-60 flex-1 text-[15px]">{ruleSentence(r)}</p>
              <ShownSwitch kind="rule" id={r.id} on={r.active} label={`Rule ${i + 1}`} onText="On" offText="Off" />
              <details className="w-full sm:w-auto [&[open]]:w-full">
                <summary className="cursor-pointer list-none text-sm text-ocean underline">Edit</summary>
                <div className="mt-3 rounded-field bg-mint-soft p-4">{ruleForm(r)}</div>
              </details>
              <DeleteButton action={deleteShippingRule} id={r.id} label="Delete this shipping rule" />
            </div>
          ))}
          {rules.length === 0 ? <p className="py-3 text-sm text-ink/60">No rules yet. Every order uses the standard rate.</p> : null}
        </div>
        <div id="add" className="mt-4 scroll-mt-6 rounded-field bg-mint-soft p-4">
          <p className="mb-2 text-sm font-bold">Add a rule</p>
          {ruleForm()}
        </div>
      </LeafCard>

      <LeafCard tone="mint">
        <CardTitle>3. Destination groups</CardTitle>
        <p className="mt-1 text-sm">Group states that share a shipping rate, then use the group in a rule. The state comes from the order&apos;s shipping address.</p>
        <div className="mt-4 flex flex-col gap-3">
          {zones.map((z) => (
            <details key={z.id} className="rounded-field bg-white p-4">
              <summary className="cursor-pointer">
                <b>{z.name}</b> <span className="text-sm text-ink/70">· {z.states.join(", ")}</span>
              </summary>
              <div className="mt-3 flex flex-col gap-2">
                {zoneForm(z)}
                <DeleteButton action={deleteZone} id={z.id} label={`Delete ${z.name}`} />
              </div>
            </details>
          ))}
          <details className="rounded-field bg-white p-4" open={zones.length === 0}>
            <summary className="cursor-pointer text-ocean">Add a destination group</summary>
            <div className="mt-3">{zoneForm()}</div>
          </details>
        </div>
      </LeafCard>
    </>
  );
}

async function FillsTab() {
  const [products, pouches, fills] = await Promise.all([
    db.product.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }] }),
    db.pouch.findMany({ orderBy: [{ sortOrder: "asc" }, { code: "asc" }] }),
    db.productPouchFill.findMany(),
  ]);
  const fillOf = (prod: string, pouch: string) => fills.find((f) => f.productId === prod && f.pouchId === pouch);
  return (
    <LeafCard tone="mint">
      <CardTitle>Fill weight per pouch</CardTitle>
      <p className="mt-1 text-sm">
        Grams of fruit in each pouch, for every fruit at once. Leave a cell empty to not sell that fruit in that pouch. To let partners choose the weight for one fruit
        only, open the fruit under Products.
      </p>
      <form action={saveFills} className="mt-4 flex flex-col gap-4">
        <div className="leaf bg-white p-4">
          <Table>
            <thead>
              <tr>
                <Th>Fruit</Th>
                {pouches.map((p) => (
                  <Th key={p.id} className="text-center">
                    Pouch {displayName(p.code)}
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
                  <Td className="font-bold">
                    <Link href={`/admin/masters/products/${prod.id}`} className="text-ink">
                      {prod.name}
                    </Link>
                  </Td>
                  {pouches.map((pouch) => {
                    const f = fillOf(prod.id, pouch.id);
                    return (
                      <Td key={pouch.id} className="text-center">
                        <span className="inline-flex items-center gap-1">
                          <Input
                            name={`fill:${prod.id}:${pouch.id}`}
                            defaultValue={f?.fillGrams.toString() ?? ""}
                            inputMode="numeric"
                            aria-label={`${prod.name} grams in ${pouch.code}`}
                            className="w-20 text-center"
                          />
                          g
                        </span>
                        {f?.fillMode ? (
                          <span className="block text-xs text-ink/60">{f.fillMode === "ADJUSTABLE" ? `own rule: ${f.minFillGrams}–${f.maxFillGrams} g` : "own rule: fixed"}</span>
                        ) : null}
                      </Td>
                    );
                  })}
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
          <div key={t.id} className="flex flex-wrap items-end gap-2 pt-4">
            {row(t)}
            {t._count.customers === 0 ? <DeleteButton action={deleteTerm} id={t.id} label={`Delete ${t.name}`} /> : null}
          </div>
        ))}
        <div id="add" className="scroll-mt-6 pt-4">
          <p className="mb-2 text-sm font-bold">Add a payment term</p>
          {row()}
        </div>
      </div>
    </LeafCard>
  );
}

async function PriceCheck() {
  const catalog = await getCatalog();
  const pouches = catalog.pouches.filter((pouch) => catalog.products.some((prod) => prod.options.some((o) => o.pouchId === pouch.id)));
  if (!catalog.products.length || !pouches.length) {
    return (
      <LeafCard tone="white">
        <p className="text-sm text-ink/70">Nothing is on sale yet, so there are no prices to show.</p>
      </LeafCard>
    );
  }
  return (
    <LeafCard tone="pineapple">
      <h2 className="flex items-center gap-2 text-[21px] text-ink">
        <Zap className="size-5 text-leaf-deep" aria-hidden /> Price per piece today
      </h2>
      <p className="text-sm text-ink/70">
        Standard price from today&apos;s rates, before GST. Click a price to see how it is made up
        {catalog.shipping.rules.length ? ". Shipping rules can change the shipping part for some orders" : ""}.
      </p>
      <div className="leaf mt-4 overflow-x-auto bg-white p-4">
        <Table>
          <thead>
            <tr>
              <Th>Fruit</Th>
              {pouches.map((p) => (
                <Th key={p.id} className="text-center">
                  Pouch {displayName(p.code)}
                </Th>
              ))}
            </tr>
          </thead>
          <tbody>
            {catalog.products.map((prod) => (
              <tr key={prod.id}>
                <Td className="font-bold">{prod.name}</Td>
                {pouches.map((pouch) => {
                  const o = prod.options.find((x) => x.pouchId === pouch.id);
                  return (
                    <Td key={pouch.id} className="text-center align-top">
                      {o ? (
                        <details className="group inline-block text-left">
                          <summary className="cursor-pointer list-none rounded-pill bg-mint px-3 py-1 text-center font-bold text-leaf-deep hover:bg-mint-strong/40">
                            {formatPaise(o.price.unitPricePaise)}
                          </summary>
                          <dl className="mt-2 grid grid-cols-[auto_auto] gap-x-3 text-xs text-ink/80">
                            <dt>Fruit {o.fillGrams} g</dt>
                            <dd className="text-right">{formatPaise(o.price.fruitPaise)}</dd>
                            <dt>Pouch</dt>
                            <dd className="text-right">{formatPaise(o.price.pouchRatePaise)}</dd>
                            <dt>Label</dt>
                            <dd className="text-right">{formatPaise(o.price.labelRatePaise)}</dd>
                            <dt>Shipping</dt>
                            <dd className="text-right">{formatPaise(o.price.shippingRatePaise)}</dd>
                            <dt className="col-span-2 mt-1 text-ink/60">at {formatPaise(o.price.ratePerKgPaise)}/kg</dt>
                          </dl>
                        </details>
                      ) : (
                        <span className="text-ink/40" title="Not sold in this pouch">
                          –
                        </span>
                      )}
                    </Td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </Table>
      </div>
    </LeafCard>
  );
}
