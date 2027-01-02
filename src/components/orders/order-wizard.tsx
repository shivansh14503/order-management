"use client";

import { Check, Lock, Minus, Plus, SlidersHorizontal, Trash2, TrendingDown } from "lucide-react";
import { useMemo, useState, useTransition } from "react";
import { placeOrder } from "@/app/portal/orders/actions";
import { ArtworkPicker } from "@/components/orders/artwork-picker";
import type { UploadedFile } from "@/lib/upload-client";
import { ProductCardBody, ProductPhoto, productCardClass } from "@/components/orders/product-photo";
import { DEFAULT_PLACEMENT, PouchBackMockup, PouchMockup, type Placement } from "@/components/orders/pouch-mockup";
import type { Catalog, CatalogOption } from "@/lib/catalog";
import { cn } from "@/lib/cn";
import { formatCount, formatGrams, formatPaise } from "@/lib/format";
import { BillTo, ShipTo, type BillToValue, type ShipToValue } from "@/lib/party";
import { nextVolumeOffer, priceLines, volumeInput, type OrderLine } from "@/lib/line-price";
import { checkFillGrams, checkMrp, checkQuantity, gstEstimate, lineTotal, orderableQty, orderTotals, rupeesToPaise } from "@/lib/pricing";
import { displayName } from "@/lib/sizes";
import { INDIAN_STATES } from "@/lib/states";
import { gramsByProduct, volumeTiers } from "@/lib/volume";

type Line = OrderLine & {
  artwork: UploadedFile | null;
  placement: Placement;
  /** MRP for the back of the pouch, in rupees as typed. Empty = give it later. */
  mrp: string;
};
const mrpOf = (l: Line) => (checkMrp(rupeesToPaise(l.mrp)) ? null : rupeesToPaise(l.mrp));
type SavedAddress = { id: string; label: string; line1: string; line2: string | null; city: string; state: string; pincode: string; phone: string | null };
type Step = "fruit" | "pouch" | "label" | "more" | "party" | "review";

const TRACK: { key: Step; label: string }[] = [
  { key: "fruit", label: "Fruit" },
  { key: "pouch", label: "Pouch & weight" },
  { key: "label", label: "Your label" },
  { key: "party", label: "Billing & shipping" },
  { key: "review", label: "Review" },
];
const trackIndex = (s: Step) => (s === "more" ? 2.5 : TRACK.findIndex((t) => t.key === s));

/**
 * Partner order flow, one fruit at a time:
 * fruit → pouch size, weight and quantity → the partner's label → "add another fruit?"
 * (loops back) → billing and shipping → review all lines → confirm.
 * Prices shown here are a preview; the server prices everything again.
 * With `testCustomerId` the team is placing a test order as that partner.
 */
export function OrderWizard({
  catalog,
  savedAddresses,
  party,
  termName,
  orderTerms,
  lastMrps,
  testCustomerId = null,
}: {
  catalog: Catalog;
  savedAddresses: SavedAddress[];
  party: { billTo: BillToValue; shipTo: ShipToValue; source: "tally" | "profile" };
  termName: string;
  orderTerms: string;
  /** The MRP last used for a fruit, pouch and weight ("product:pouch:grams"), in paise. */
  lastMrps: Record<string, number>;
  testCustomerId?: string | null;
}) {
  const products = catalog.products.filter((p) => p.options.length > 0);
  const [step, setStep] = useState<Step>("fruit");
  const [lines, setLines] = useState<Line[]>([]);
  const [draft, setDraft] = useState<Line | null>(null);
  const [billTo, setBillTo] = useState<BillToValue>(party.billTo);
  const [sameAsBilling, setSameAsBilling] = useState(sameAddress(party.billTo, party.shipTo));
  const [shipTo, setShipTo] = useState<ShipToValue>(party.shipTo);
  const [partyErrors, setPartyErrors] = useState<string[]>([]);
  const [notes, setNotes] = useState("");
  const [accept, setAccept] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const product = (id: string) => catalog.products.find((p) => p.id === id)!;
  const pouch = (id: string) => catalog.pouches.find((p) => p.id === id)!;
  const option = (l: { productId: string; pouchId: string }) => product(l.productId).options.find((o) => o.pouchId === l.pouchId)!;
  const shipping = sameAsBilling ? toShip(billTo) : shipTo;
  // The rate per kg depends on all of a fruit on the order, and shipping on the pouch, the quantity and where it ships to.
  const pricesOf = (ls: OrderLine[]) => priceLines(ls, catalog, shipping.state);

  const priced = useMemo(() => {
    const prices = pricesOf(lines);
    return lines.map((l, i) => ({ ...l, price: prices[i], total: lineTotal(prices[i].unitPricePaise, l.quantity), gstBps: product(l.productId).gstBps }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lines, shipping.state]);
  const totals = orderTotals(priced.map((p) => ({ lineTotalPaise: p.total, gstBps: p.gstBps })));
  const gstTotal = priced.reduce((s, l) => s + gstEstimate(l.total, l.gstBps), 0);

  // The fruit being set up is priced together with the lines already on the order.
  const withDraft = draft ? [...lines, draft] : lines;
  const withDraftPrices = pricesOf(withDraft);
  const draftPrice = draft ? withDraftPrices[lines.length] : null;
  const draftPouch = draft ? pouch(draft.pouchId) : null;
  const qtyError = draft && draftPouch ? checkQuantity(draft.quantity, draftPouch) : null;
  const fillError = draft ? checkFillGrams(draft.fillGrams, option(draft).rule) : null;
  const mrpError = draft?.mrp.trim() ? checkMrp(rupeesToPaise(draft.mrp)) : null;
  // The fruit's rates by weight, what this order saves with them, and what ordering a little more would save.
  const tiers = draft ? volumeTiers(volumeInput(product(draft.productId), option(draft))) : [];
  const draftGrams = draft ? draft.fillGrams * draft.quantity : 0;
  const fruitGrams = draft ? gramsByProduct(withDraft).get(draft.productId)! : 0;
  const offer = draft && !qtyError && !fillError ? nextVolumeOffer(withDraft, catalog, shipping.state) : null;
  const usualRate = draft ? option(draft).price.ratePerKgPaise : 0;
  const saving = withDraft.reduce(
    (sum, l, i) => (l.productId === draft?.productId ? sum + (Math.round((l.fillGrams * usualRate) / 1000) - withDraftPrices[i].fruitPaise) * l.quantity : sum),
    0,
  );

  function startFruit(productId: string) {
    const p = product(productId);
    const o = p.options[0];
    setDraft({ productId, pouchId: o.pouchId, fillGrams: o.fillGrams, quantity: orderableQty(1, pouch(o.pouchId)), artwork: null, placement: DEFAULT_PLACEMENT, mrp: "" });
    setStep("pouch");
  }

  function pickPouch(o: CatalogOption) {
    // Clicking the pouch that is already picked keeps the weight chosen for it.
    setDraft((d) => d && (d.pouchId === o.pouchId ? d : { ...d, pouchId: o.pouchId, fillGrams: o.fillGrams, mrp: "", quantity: orderableQty(d.quantity, pouch(o.pouchId)) }));
  }

  const setQuantity = (quantity: number) => setDraft((d) => d && { ...d, quantity });

  function toLabel() {
    if (!draft) return;
    // Start from the MRP last used for this fruit, pouch and weight, unless one is typed already.
    const last = lastMrps[`${draft.productId}:${draft.pouchId}:${draft.fillGrams}`];
    if (!draft.mrp && last != null) setDraft({ ...draft, mrp: String(last / 100) });
    setStep("label");
  }

  function saveDraft() {
    if (!draft || mrpError) return;
    setLines((ls) => [...ls, draft]);
    setDraft(null);
    setStep("more");
  }

  function toReview() {
    const errs = [
      ...(BillTo.safeParse(billTo).error?.issues.map((i) => `Billing: ${i.message}`) ?? []),
      ...(ShipTo.safeParse(shipping).error?.issues.map((i) => `Shipping: ${i.message}`) ?? []),
    ];
    setPartyErrors(errs);
    if (!errs.length) setStep("review");
  }

  function submit() {
    setError(null);
    startTransition(async () => {
      const res = await placeOrder({
        lines: lines.map((l) => ({
          productId: l.productId,
          pouchId: l.pouchId,
          fillGrams: l.fillGrams,
          quantity: l.quantity,
          artwork: l.artwork,
          placement: l.placement,
          mrpPaise: mrpOf(l),
        })),
        billTo,
        shipTo: shipping,
        notes,
        acceptTerms: accept,
      }, testCustomerId);
      if (res?.error) setError(res.error);
    });
  }

  const at = trackIndex(step);

  return (
    <div className="flex flex-col gap-8">
      <ol className="grid grid-cols-2 gap-2 sm:grid-cols-5" aria-label="Order steps">
        {TRACK.map((t, i) => {
          const done = i < at;
          const current = i === at || (step === "more" && t.key === "label");
          return (
            <li
              key={t.key}
              aria-current={current ? "step" : undefined}
              className={cn(
                "flex items-center gap-2 rounded-pill border px-4 py-2 text-sm",
                current ? "border-leaf bg-leaf text-white" : done ? "border-leaf bg-mint text-leaf-deep" : "border-ink/15 bg-white text-ink/60",
              )}
            >
              <span className={cn("grid size-6 shrink-0 place-items-center rounded-full text-xs", current ? "bg-white text-leaf-deep" : done ? "bg-leaf text-white" : "bg-ink/10")}>
                {done && !current ? <Check className="size-3" /> : i + 1}
              </span>
              {t.label}
            </li>
          );
        })}
      </ol>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="flex min-w-0 flex-col gap-6">
          {step === "fruit" ? (
            <section className="leaf bg-mint-soft p-6">
              <h2 className="text-[27px] text-leaf">{lines.length ? `Pick fruit ${lines.length + 1}` : "1. Pick your fruit"}</h2>
              <p className="text-sm text-ink/70">One fruit at a time. You can add more fruits after setting up this one.</p>
              {products.length === 0 ? (
                <p className="mt-4">No fruits are open for ordering right now. Please contact SnoBite.</p>
              ) : (
                <ul className="mt-5 grid grid-cols-2 gap-4 md:grid-cols-3">
                  {products.map((p) => (
                    <li key={p.id}>
                      <button
                        type="button"
                        onClick={() => startFruit(p.id)}
                        className={productCardClass}
                      >
                        <ProductCardBody src={p.imageUrl} name={p.name}>
                          {p.description ? <span className="text-xs text-ink/80">{p.description}</span> : null}
                          <span className="text-xs">
                            {p.ratePerKgPaise != null ? `${formatPaise(p.ratePerKgPaise)} / kg` : ""}
                            {p.special ? " · your rate" : ""}
                          </span>
                          {volumeTiers(volumeInput(p, p.options[0])).length > 1 ? (
                            <span className="flex items-center gap-1 text-xs text-leaf-deep">
                              <TrendingDown className="size-3" aria-hidden /> Order more, pay less
                            </span>
                          ) : null}
                        </ProductCardBody>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {lines.length ? (
                <button type="button" onClick={() => setStep("more")} className="mt-5 text-sm text-ocean underline">
                  Back to your order
                </button>
              ) : null}
            </section>
          ) : null}

          {step === "pouch" && draft && draftPouch && draftPrice ? (
            <section className="leaf bg-mint-soft p-6">
              <h2 className="text-[27px] text-leaf">2. Pouch size, weight &amp; quantity</h2>
              <p className="mt-1 flex items-center gap-2 text-sm">
                <ProductPhoto src={product(draft.productId).imageUrl} name="" className="size-10" />
                {product(draft.productId).name}.{" "}
                <button type="button" className="text-ocean underline" onClick={() => setStep("fruit")}>
                  Change fruit
                </button>
              </p>
              <ul className="mt-5 grid gap-4 md:grid-cols-3">
                {product(draft.productId).options.map((o) => {
                  const pc = pouch(o.pouchId);
                  const selected = draft.pouchId === o.pouchId;
                  const fillGrams = o.rule.mode === "ADJUSTABLE" ? o.rule.minGrams : o.fillGrams;
                  const piece = pricesOf([...lines, { productId: draft.productId, pouchId: o.pouchId, fillGrams, quantity: orderableQty(draft.quantity, pc) }])[lines.length];
                  return (
                    <li key={o.pouchId}>
                      <button
                        type="button"
                        aria-pressed={selected}
                        onClick={() => pickPouch(o)}
                        className={cn("leaf relative flex w-full flex-col items-start gap-2 bg-mint p-5 text-left", selected && "ring-2 ring-ink")}
                      >
                        {selected ? <span className="absolute -top-2 right-3 rounded-pill bg-ink px-2 text-[10px] tracking-[1px] text-white">SELECTED</span> : null}
                        <span className="font-display text-xl text-ocean">{displayName(pc.code)} pouch</span>
                        <span className="-mt-1 text-xs text-ink/70">
                          {pc.size}
                          {pc.type ? ` · ${pc.type}` : ""}
                        </span>
                        {o.rule.mode === "ADJUSTABLE" ? (
                          <>
                            <span>
                              {o.rule.minGrams}–{o.rule.maxGrams} g
                            </span>
                            <span className="flex items-center gap-1 rounded-pill bg-white/80 px-2 py-0.5 text-xs">
                              <SlidersHorizontal className="size-3" aria-hidden /> You choose the weight
                            </span>
                            <span className="text-sm text-leaf-deep">from {formatPaise(piece.unitPricePaise)} / piece</span>
                          </>
                        ) : (
                          <>
                            <span>{o.fillGrams} g fill</span>
                            <span className="flex items-center gap-1 rounded-pill bg-white/80 px-2 py-0.5 text-xs">
                              <Lock className="size-3" aria-hidden /> Fill set by SnoBite
                            </span>
                            <span className="text-sm text-leaf-deep">{formatPaise(piece.unitPricePaise)} / piece</span>
                          </>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>

              {(() => {
                const rule = option(draft).rule;
                if (rule.mode !== "ADJUSTABLE") return null;
                return (
                  <div className="mt-5 rounded-field border border-ink/10 bg-white px-5 py-4">
                    <label htmlFor="fill-weight" className="flex items-baseline justify-between gap-3">
                      <span className="text-xs uppercase tracking-[1px] text-ink/70">Weight per pouch</span>
                      <span className="font-display text-2xl text-ocean">{draft.fillGrams} g</span>
                    </label>
                    <input
                      id="fill-weight"
                      type="range"
                      min={rule.minGrams}
                      max={rule.maxGrams}
                      step={rule.stepGrams}
                      value={draft.fillGrams}
                      onChange={(e) => setDraft({ ...draft, fillGrams: Number(e.target.value), mrp: "" })}
                      className="mt-2 w-full accent-leaf"
                    />
                    <div className="flex justify-between text-xs text-ink/60">
                      <span>{rule.minGrams} g</span>
                      <span className={cn("text-sm", fillError ? "text-danger" : "text-leaf-deep")}>{fillError ?? `${formatPaise(draftPrice.unitPricePaise)} per piece`}</span>
                      <span>{rule.maxGrams} g</span>
                    </div>
                  </div>
                );
              })()}

              <p className="mt-5 flex items-center justify-between rounded-pill border border-ink/10 bg-white px-5 py-3 text-sm">
                Included label size
                <span className="rounded-pill border border-leaf px-3 py-0.5 text-leaf-deep">{displayName(draftPouch.labelCode)} label included</span>
              </p>
              <div className="mt-5 flex flex-wrap items-center gap-4">
                <div className="flex items-center rounded-stepper border border-ink bg-white">
                  <button
                    type="button"
                    aria-label="Fewer"
                    className="grid size-12 place-items-center"
                    onClick={() => setQuantity(orderableQty(draft.quantity - draftPouch.qtyStep, draftPouch))}
                  >
                    <Minus className="size-4" />
                  </button>
                  <input
                    aria-label="Number of pouches"
                    inputMode="numeric"
                    value={draft.quantity ? String(draft.quantity) : ""}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => setQuantity(Number(e.target.value.replace(/\D/g, "")) || 0)}
                    className="w-28 bg-transparent text-center text-xl outline-none"
                  />
                  <button type="button" aria-label="More" className="grid size-12 place-items-center" onClick={() => setQuantity(orderableQty(draft.quantity + 1, draftPouch))}>
                    <Plus className="size-4" />
                  </button>
                </div>
                <p className={cn("text-sm", qtyError ? "text-danger" : "text-ink/70")} data-testid="order-weight">
                  {qtyError ?? (
                    <>
                      {formatCount(draft.quantity)} × {draft.fillGrams} g = {formatGrams(draftGrams)} of {product(draft.productId).name}
                      {fruitGrams > draftGrams ? ` (${formatGrams(fruitGrams)} with what is already in your order)` : ""}
                      {draftPouch.qtyStep > 1 ? <span className="block">Sold in multiples of {formatCount(draftPouch.qtyStep)}</span> : null}
                    </>
                  )}
                </p>
              </div>
              {tiers.length > 1 ? (
                <div className="mt-5 rounded-field border border-ink/10 bg-white px-5 py-4" data-testid="volume-rates">
                  <h3 className="font-sans text-xs uppercase tracking-[1px] text-ink/70">Order more, pay less per kg</h3>
                  <p className="text-sm text-ink/70">All the {product(draft.productId).name} in your order counts, in any pouch size.</p>
                  <ul className="mt-2 flex flex-wrap gap-2 text-sm">
                    {tiers.map((t, i) => {
                      const next = tiers[i + 1];
                      const current = fruitGrams >= t.fromGrams && (!next || fruitGrams < next.fromGrams);
                      return (
                        <li key={t.fromGrams} aria-current={current || undefined} className={cn("rounded-pill px-4 py-1.5", current ? "bg-leaf text-white" : "bg-mint-soft")}>
                          {t.fromGrams ? `From ${formatGrams(t.fromGrams)}` : `Under ${formatGrams(next.fromGrams)}`}: {formatPaise(t.ratePerKgPaise)}/kg
                        </li>
                      );
                    })}
                  </ul>
                  <div aria-live="polite">
                    {saving > 0 && !qtyError ? (
                      <p className="mt-3 text-sm text-leaf-deep">
                        You&apos;re saving {formatPaise(saving)} on {product(draft.productId).name} at this weight.
                      </p>
                    ) : null}
                    {offer ? (
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-field bg-pineapple px-5 py-3" data-testid="volume-offer">
                        <p className="text-[15px]">
                          Add <b>{formatCount(offer.extra)} more</b> to reach {formatGrams(offer.fromGrams)} of {product(draft.productId).name} and save {formatPaise(offer.savingPaise)}.
                          <span className="block text-sm text-ink/70">
                            {formatPaise(draftPrice.unitPricePaise)} per piece becomes {formatPaise(offer.unitPricePaise)}.
                          </span>
                        </p>
                        <SecondaryButton className="bg-white py-2! text-sm" onClick={() => setQuantity(offer.quantity)}>
                          Make it {formatCount(offer.quantity)}
                        </SecondaryButton>
                      </div>
                    ) : null}
                  </div>
                </div>
              ) : null}
              <PrimaryButton className="mt-6" disabled={!!qtyError || !!fillError} onClick={toLabel}>
                Continue to your label
              </PrimaryButton>
            </section>
          ) : null}

          {step === "label" && draft && draftPouch ? (
            <section className="flex flex-col gap-5">
              <h2 className="text-[27px] text-leaf">3. Your label</h2>
              <div className="leaf border border-mint bg-white p-5">
                <h3 className="mb-1 text-[21px] text-ocean">
                  {product(draft.productId).name} · {displayName(draftPouch.code)} · {draft.fillGrams} g · {formatCount(draft.quantity)} pcs
                </h3>
                <p className="mb-4 text-sm text-ink/70">Upload your label now, or later from the order page. Production starts once every label is approved.</p>
                <ArtworkPicker
                  pouch={draftPouch}
                  back={{ productName: product(draft.productId).name, fillGrams: draft.fillGrams, mrpPaise: mrpOf(draft) }}
                  value={draft.artwork}
                  placement={draft.placement}
                  onChange={(artwork, placement) => setDraft((d) => d && { ...d, artwork, placement })}
                >
                  <label className="flex flex-col gap-1 rounded-field border border-ink/10 bg-white px-5 py-4">
                    <span>MRP to print on the back (₹)</span>
                    <input
                      value={draft.mrp}
                      onChange={(e) => setDraft({ ...draft, mrp: e.target.value })}
                      inputMode="decimal"
                      placeholder="99"
                      aria-invalid={mrpError ? true : undefined}
                      aria-describedby="mrp-note"
                      className="min-h-[45px] rounded-field border border-ink bg-white px-4 text-lg outline-none focus:shadow-focus"
                    />
                    <span id="mrp-note" className={cn("text-sm", mrpError ? "text-danger" : "text-ink/70")}>
                      {mrpError ?? "The price of one pouch to your customers, including taxes. You can also add it later from the order page."}
                    </span>
                  </label>
                </ArtworkPicker>
              </div>
              <div className="flex flex-wrap gap-3">
                <PrimaryButton onClick={saveDraft} disabled={!!mrpError}>
                  {draft.artwork ? "Add this fruit to the order" : "Add to order, I'll upload the label later"}
                </PrimaryButton>
                <SecondaryButton onClick={() => setStep("pouch")}>Back</SecondaryButton>
              </div>
            </section>
          ) : null}

          {step === "more" ? (
            <section className="leaf flex flex-col gap-4 bg-mint-soft p-6">
              <h2 className="text-[27px] text-leaf">Would you like to add another fruit?</h2>
              <p className="text-sm text-ink/70">
                {lines.length} {lines.length === 1 ? "fruit is" : "fruits are"} in your order so far.
              </p>
              <ul className="flex flex-col gap-2">
                {priced.map((l, i) => (
                  <li key={i} className="flex flex-wrap items-center justify-between gap-3 rounded-field bg-white px-4 py-3 text-sm">
                    <span>
                      <b>{product(l.productId).name}</b> · {displayName(pouch(l.pouchId).code)} · {l.fillGrams} g × {formatCount(l.quantity)}
                      <span className="block text-xs text-ink/60">{l.artwork ? `Label: ${l.artwork.name}` : "Label: upload later"} · {mrpText(l)}</span>
                    </span>
                    <span className="flex items-center gap-2">
                      {formatPaise(l.total)}
                      <RemoveButton onClick={() => setLines((ls) => ls.filter((_, j) => j !== i))} />
                    </span>
                  </li>
                ))}
              </ul>
              <div className="flex flex-wrap gap-3">
                <SecondaryButton onClick={() => setStep("fruit")}>
                  <Plus className="size-4" /> Add another fruit
                </SecondaryButton>
                <PrimaryButton disabled={!lines.length} onClick={() => setStep("party")}>
                  No, continue to billing &amp; shipping
                </PrimaryButton>
              </div>
            </section>
          ) : null}

          {step === "party" ? (
            <section className="flex flex-col gap-5">
              <h2 className="text-[27px] text-leaf">4. Billing &amp; shipping</h2>
              <p className="-mt-3 text-sm text-ink/70">
                {party.source === "tally" ? "Filled in from your account in our books." : "Filled in from your SnoBite profile."} Change anything for this order.
              </p>
              <div className="grid gap-5 md:grid-cols-2">
                <fieldset className="leaf flex flex-col gap-3 bg-mint-soft p-5">
                  <legend className="sr-only">Billing details</legend>
                  <h3 className="text-[21px] text-ocean">Billing details</h3>
                  <PartyField label="Company name" value={billTo.name} onChange={(v) => setBillTo({ ...billTo, name: v })} />
                  <div className="grid gap-3 sm:grid-cols-2">
                    <PartyField label="GSTIN" value={billTo.gstin} onChange={(v) => setBillTo({ ...billTo, gstin: v.toUpperCase() })} optional />
                    <PartyField label="Phone" value={billTo.phone} onChange={(v) => setBillTo({ ...billTo, phone: v })} optional />
                  </div>
                  <PartyField label="Billing email" value={billTo.email} onChange={(v) => setBillTo({ ...billTo, email: v })} optional />
                  <AddressFields value={billTo} onChange={(patch) => setBillTo({ ...billTo, ...patch })} prefix="Billing" />
                </fieldset>

                <fieldset className="leaf flex flex-col gap-3 bg-white p-5 ring-1 ring-mint">
                  <legend className="sr-only">Shipping details</legend>
                  <h3 className="text-[21px] text-ocean">Shipping details</h3>
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={sameAsBilling}
                      onChange={(e) => {
                        setSameAsBilling(e.target.checked);
                        if (!e.target.checked) setShipTo(toShip(billTo));
                      }}
                      className="size-4 accent-leaf"
                    />
                    Same as billing details
                  </label>
                  {!sameAsBilling && savedAddresses.length ? (
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="text-ink/70">Use a saved address:</span>
                      {savedAddresses.map((a) => (
                        <button
                          key={a.id}
                          type="button"
                          onClick={() => setShipTo({ ...shipTo, line1: a.line1, line2: a.line2 ?? "", city: a.city, state: a.state, pincode: a.pincode, phone: a.phone ?? shipTo.phone })}
                          className="rounded-pill border border-ocean px-3 py-1 text-ocean hover:bg-ocean hover:text-white"
                        >
                          {a.label}
                        </button>
                      ))}
                    </div>
                  ) : null}
                  <PartyField label="Receiver name" value={shipping.name} onChange={(v) => setShipTo({ ...shipTo, name: v })} disabled={sameAsBilling} />
                  <PartyField label="Receiver phone" value={shipping.phone} onChange={(v) => setShipTo({ ...shipTo, phone: v })} disabled={sameAsBilling} optional />
                  <AddressFields value={shipping} onChange={(patch) => setShipTo({ ...shipTo, ...patch })} disabled={sameAsBilling} prefix="Shipping" />
                </fieldset>
              </div>
              <label className="flex flex-col gap-1">
                <span className="text-xs uppercase tracking-[1px] text-ink/70">Notes for the team (optional)</span>
                <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} className="rounded-field border border-ink bg-white px-5 py-3 outline-none focus:shadow-focus" />
              </label>
              {partyErrors.length ? (
                <ul role="alert" className="rounded-field bg-strawberry/70 px-5 py-3 text-sm">
                  {partyErrors.map((e) => (
                    <li key={e}>{e}</li>
                  ))}
                </ul>
              ) : null}
              <div className="flex flex-wrap gap-3">
                <PrimaryButton onClick={toReview}>Review order</PrimaryButton>
                <SecondaryButton onClick={() => setStep("more")}>Back</SecondaryButton>
              </div>
            </section>
          ) : null}

          {step === "review" ? (
            <section className="flex flex-col gap-5">
              <h2 className="text-[27px] text-leaf">5. Review your order</h2>
              <div className="overflow-x-auto rounded-field border border-ink/10 bg-white">
                <table className="w-full text-left text-sm">
                  <thead className="text-xs uppercase tracking-[1px] text-ink/60">
                    <tr className="border-b border-ink/10">
                      <th className="px-3 py-3 font-normal">Front and back</th>
                      <th className="px-3 py-3 font-normal">Fruit</th>
                      <th className="px-3 py-3 font-normal">Pouch</th>
                      <th className="px-3 py-3 font-normal">Qty</th>
                      <th className="px-3 py-3 font-normal">MRP</th>
                      <th className="px-3 py-3 font-normal">Per piece</th>
                      <th className="px-3 py-3 text-right font-normal">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {priced.map((l, i) => {
                      const p = product(l.productId);
                      const pc = pouch(l.pouchId);
                      return (
                        <tr key={i} className="border-b border-ink/5 align-middle">
                          <td className="flex gap-2 px-3 py-2">
                            <PouchMockup
                              widthIn={pc.widthIn}
                              heightIn={pc.heightIn}
                              zone={pc.zone}
                              pouchImageUrl={pc.imageUrl}
                              imageUrl={l.artwork ? `/api/files/${l.artwork.key}` : null}
                              isPdf={l.artwork?.mime === "application/pdf"}
                              placement={l.placement}
                              small
                              className="w-20 p-1.5!"
                            />
                            <PouchBackMockup
                              widthIn={pc.widthIn}
                              heightIn={pc.heightIn}
                              back={pc.back}
                              details={{ productName: p.name, fillGrams: l.fillGrams, mrpPaise: mrpOf(l) }}
                              className="w-20 p-1.5!"
                            />
                          </td>
                          <td className="px-3 py-2 font-bold">
                            {p.name}
                            <span className="block text-xs font-normal text-ink/60">{l.artwork ? l.artwork.name : "Label: upload later"}</span>
                          </td>
                          <td className="whitespace-nowrap px-3 py-2">
                            {displayName(pc.code)}
                            <span className="block text-xs text-ink/60">{l.fillGrams} g</span>
                          </td>
                          <td className="px-3 py-2">
                            {formatCount(l.quantity)}
                            <span className="block whitespace-nowrap text-xs text-ink/60">{formatGrams(l.fillGrams * l.quantity)}</span>
                          </td>
                          <td className="px-3 py-2">{mrpOf(l) != null ? formatPaise(mrpOf(l)!) : "Later"}</td>
                          <td className="px-3 py-2">{formatPaise(l.price.unitPricePaise)}</td>
                          <td className="px-3 py-2 text-right">{formatPaise(l.total)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr>
                      <td colSpan={6} className="px-3 pt-3 text-right">
                        Subtotal
                      </td>
                      <td className="px-3 pt-3 text-right">{formatPaise(totals.subtotalPaise)}</td>
                    </tr>
                    <tr>
                      <td colSpan={6} className="px-3 text-right text-ink/70">
                        GST (estimate, on invoice)
                      </td>
                      <td className="px-3 text-right text-ink/70">{formatPaise(gstTotal)}</td>
                    </tr>
                    <tr>
                      <td colSpan={6} className="px-3 pb-3 text-right font-display">
                        Estimated total
                      </td>
                      <td className="px-3 pb-3 text-right text-leaf-deep">{formatPaise(totals.totalPaise)}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
              <div className="grid gap-4 md:grid-cols-2">
                <div className="leaf bg-mint-soft p-5 text-sm">
                  <h3 className="mb-1 text-lg text-ocean">Bill to</h3>
                  <PartyBlock value={billTo} />
                  {billTo.gstin ? <p>GSTIN {billTo.gstin}</p> : null}
                  {billTo.email ? <p>{billTo.email}</p> : null}
                </div>
                <div className="leaf bg-mint-soft p-5 text-sm">
                  <h3 className="mb-1 text-lg text-ocean">Ship to</h3>
                  <PartyBlock value={shipping} />
                </div>
              </div>
              <p className="text-sm">
                <b>Payment:</b> {termName}
                {notes ? (
                  <>
                    {" "}
                    · <b>Notes:</b> {notes}
                  </>
                ) : null}
              </p>
              <label className="flex items-start gap-3 text-sm">
                <input type="checkbox" checked={accept} onChange={(e) => setAccept(e.target.checked)} className="mt-1 size-4 accent-leaf" />
                <span>{orderTerms}</span>
              </label>
              {error ? (
                <p role="alert" className="rounded-field bg-strawberry/70 px-5 py-3 text-sm">
                  {error}
                </p>
              ) : null}
              <div className="flex flex-wrap gap-3">
                <PrimaryButton disabled={!accept || pending} onClick={submit}>
                  {pending ? "Placing order…" : `Confirm order · ${formatPaise(totals.totalPaise)}`}
                </PrimaryButton>
                <SecondaryButton onClick={() => setStep("party")}>Back</SecondaryButton>
              </div>
            </section>
          ) : null}
        </div>

        <aside className="h-fit rounded-[30px] border border-ink/10 bg-white p-6 shadow-[0_10px_40px_rgb(0_0_0/0.05)] lg:sticky lg:top-6">
          {(() => {
            const showDraft = !!draft && (step === "pouch" || step === "label");
            return <h2 className="text-[24px] text-leaf md:text-[27px]">{showDraft || !lines.length ? "Price per piece" : "Your order"}</h2>;
          })()}
          {draft && draftPrice && draftPouch && (step === "pouch" || step === "label") ? (
            <div className="mt-3 border-b border-ink/10 pb-4 text-[15px]" aria-live="polite">
              <Row label={`${product(draft.productId).name} ${draft.fillGrams} g × ${formatPaise(draftPrice.ratePerKgPaise)}/kg`} value={formatPaise(draftPrice.fruitPaise)} />
              <Row label={`Pouch ${displayName(draftPouch.code)}`} value={formatPaise(draftPrice.pouchRatePaise)} />
              <Row label={`Your label ${displayName(draftPouch.labelCode)}`} value={formatPaise(draftPrice.labelRatePaise)} />
              <Row
                label={shipping.state.trim() ? `Shipping to ${shipping.state.trim()}` : "Shipping"}
                value={draftPrice.shippingRatePaise === 0 ? "Free" : formatPaise(draftPrice.shippingRatePaise)}
              />
              <div className="mt-2 flex justify-between border-t border-ink/10 pt-2">
                <span className="font-display">Total per piece</span>
                <span className="text-leaf-deep" data-testid="piece-price">
                  {formatPaise(draftPrice.unitPricePaise)}
                </span>
              </div>
              {!qtyError && draft.quantity ? (
                <p className="mt-3 rounded-pill bg-mint-soft px-4 py-2 text-center text-sm">
                  × {formatCount(draft.quantity)} pcs = {formatPaise(lineTotal(draftPrice.unitPricePaise, draft.quantity))}
                </p>
              ) : null}
            </div>
          ) : (
            <p className="mt-2 text-sm text-ink/60">{lines.length ? "" : "Pick a fruit and pouch to see the price."}</p>
          )}
          {lines.length ? (
            <div className="mt-4">
              {draft && (step === "pouch" || step === "label") ? <h3 className="font-sans text-xs uppercase tracking-[1px] text-ink/70">Your order</h3> : null}
              <ul className="mt-2 flex flex-col gap-2 text-sm">
                {priced.map((l, i) => (
                  <li key={i} className="flex items-start justify-between gap-2">
                    <span>
                      {product(l.productId).name} {displayName(pouch(l.pouchId).code)} · {l.fillGrams} g × {formatCount(l.quantity)}
                      <span className="block text-xs text-ink/60">{formatPaise(l.price.unitPricePaise)} each</span>
                    </span>
                    <span>{formatPaise(l.total)}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-3 border-t border-ink/10 pt-3 text-sm">
                <Row label="Subtotal" value={formatPaise(totals.subtotalPaise)} />
                <Row label="GST (estimate, on invoice)" value={formatPaise(gstTotal)} />
                <div className="mt-1 flex justify-between text-base">
                  <span className="font-display">Estimated total</span>
                  <span className="text-leaf-deep">{formatPaise(totals.totalPaise)}</span>
                </div>
              </div>
            </div>
          ) : null}
          <p className="mt-4 text-center text-xs text-ink/60">Payment: {termName}</p>
        </aside>
      </div>
    </div>
  );
}

function mrpText(l: Line) {
  const paise = mrpOf(l);
  return paise != null ? `MRP ${formatPaise(paise)}` : "MRP: add later";
}

function toShip(b: BillToValue): ShipToValue {
  return { name: b.name, line1: b.line1, line2: b.line2, city: b.city, state: b.state, pincode: b.pincode, phone: b.phone };
}

function sameAddress(b: BillToValue, s: ShipToValue) {
  return (["line1", "line2", "city", "state", "pincode"] as const).every((k) => b[k].trim() === s[k].trim());
}

function PartyField({
  label,
  value,
  onChange,
  disabled,
  optional,
  list,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  disabled?: boolean;
  optional?: boolean;
  list?: string;
}) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-xs uppercase tracking-[1px] text-ink/70">
        {label}
        {optional ? <span className="normal-case tracking-normal text-ink/50"> (optional)</span> : null}
      </span>
      <input
        value={value}
        disabled={disabled}
        list={list}
        onChange={(e) => onChange(e.target.value)}
        className="min-h-[45px] rounded-field border border-ink bg-white px-4 outline-none focus:shadow-focus disabled:border-ink/20 disabled:bg-ink/5 disabled:text-ink/70"
      />
    </label>
  );
}

function AddressFields({
  value,
  onChange,
  disabled,
  prefix,
}: {
  value: { line1: string; line2: string; city: string; state: string; pincode: string };
  onChange: (patch: Partial<{ line1: string; line2: string; city: string; state: string; pincode: string }>) => void;
  disabled?: boolean;
  prefix: string;
}) {
  return (
    <div className="flex flex-col gap-3" aria-label={`${prefix} address`} role="group">
      <datalist id="indian-states">
        {INDIAN_STATES.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>
      <PartyField label="Address" value={value.line1} onChange={(v) => onChange({ line1: v })} disabled={disabled} />
      <PartyField label="Address line 2" value={value.line2} onChange={(v) => onChange({ line2: v })} disabled={disabled} optional />
      <div className="grid gap-3 sm:grid-cols-3">
        <PartyField label="City" value={value.city} onChange={(v) => onChange({ city: v })} disabled={disabled} />
        <PartyField label="State" value={value.state} onChange={(v) => onChange({ state: v })} disabled={disabled} list="indian-states" />
        <PartyField label="Pincode" value={value.pincode} onChange={(v) => onChange({ pincode: v.replace(/\D/g, "").slice(0, 6) })} disabled={disabled} />
      </div>
    </div>
  );
}

function PartyBlock({ value }: { value: ShipToValue }) {
  return (
    <address className="not-italic">
      <b>{value.name}</b>
      <br />
      {value.line1}
      {value.line2 ? `, ${value.line2}` : ""}
      <br />
      {value.city}, {value.state} {value.pincode}
      {value.phone ? (
        <>
          <br />
          {value.phone}
        </>
      ) : null}
    </address>
  );
}

function PrimaryButton({ className, ...props }: React.ComponentProps<"button">) {
  return (
    <button
      type="button"
      {...props}
      className={cn("flex w-fit items-center gap-2 rounded-pill border-2 border-leaf bg-leaf px-6 py-2.5 text-white transition-shadow duration-100 hover:shadow-[0_0_0_1px_var(--color-leaf)] disabled:opacity-50", className)}
    />
  );
}

function SecondaryButton({ className, ...props }: React.ComponentProps<"button">) {
  return (
    <button
      type="button"
      {...props}
      className={cn("flex w-fit items-center gap-2 rounded-pill border-2 border-ocean px-6 py-2.5 text-ocean hover:bg-ocean hover:text-white disabled:opacity-50", className)}
    />
  );
}

function RemoveButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" aria-label="Remove line" onClick={onClick} className="grid size-7 place-items-center rounded-full text-ocean hover:bg-mint">
      <Trash2 className="size-4" />
    </button>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3 py-0.5">
      <span className="text-ink/80">{label}</span>
      <span>{value}</span>
    </div>
  );
}
