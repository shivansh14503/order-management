"use client";

import { Check, Lock, Minus, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { placeOrder } from "@/app/portal/orders/actions";
import { ArtworkPicker, type UploadedFile } from "@/components/orders/artwork-picker";
import { DEFAULT_PLACEMENT, PouchMockup, type Placement } from "@/components/orders/pouch-mockup";
import { Snowflake } from "@/components/brand/snowflake";
import type { Catalog } from "@/lib/catalog";
import { cn } from "@/lib/cn";
import { formatCount, formatPaise } from "@/lib/format";
import { pastelBg } from "@/lib/pastel";
import { checkQuantity, gstEstimate, lineTotal, orderTotals } from "@/lib/pricing";

type Line = { productId: string; pouchId: string; quantity: number; artwork: UploadedFile | null; placement: Placement };
type Address = { id: string; label: string; line1: string; city: string; state: string; pincode: string; isDefault: boolean };

const STEPS = ["Fruit", "Pouch & qty", "Your label", "Delivery", "Review"];

export function OrderWizard({
  catalog,
  brands,
  addresses,
  termName,
  orderTerms,
}: {
  catalog: Catalog;
  brands: string[];
  addresses: Address[];
  termName: string;
  orderTerms: string;
}) {
  const products = catalog.products.filter((p) => p.options.length > 0);
  const [step, setStep] = useState(0);
  const [lines, setLines] = useState<Line[]>([]);
  // The line being configured in steps 1 and 2.
  const [draft, setDraft] = useState<{ productId: string | null; pouchId: string | null; quantity: number }>({
    productId: null,
    pouchId: null,
    quantity: 0,
  });
  const [brandName, setBrandName] = useState(brands[0] ?? "");
  const [addressId, setAddressId] = useState(addresses.find((a) => a.isDefault)?.id ?? addresses[0]?.id ?? "");
  const [notes, setNotes] = useState("");
  const [accept, setAccept] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const product = (id: string | null) => catalog.products.find((p) => p.id === id);
  const pouch = (id: string | null) => catalog.pouches.find((p) => p.id === id);
  const option = (productId: string | null, pouchId: string | null) => product(productId)?.options.find((o) => o.pouchId === pouchId);

  const draftOption = option(draft.productId, draft.pouchId);
  const draftPouch = pouch(draft.pouchId);
  const qtyError = draftPouch ? checkQuantity(draft.quantity, draftPouch) : null;

  const priced = useMemo(
    () =>
      lines.map((l) => {
        const o = option(l.productId, l.pouchId)!;
        const total = lineTotal(o.price.unitPricePaise, l.quantity);
        return { ...l, o, total, gstBps: product(l.productId)!.gstBps };
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lines],
  );
  const totals = orderTotals(priced.map((p) => ({ lineTotalPaise: p.total, gstBps: p.gstBps })));

  function pickProduct(id: string) {
    const p = product(id)!;
    const keepPouch = p.options.some((o) => o.pouchId === draft.pouchId) ? draft.pouchId : p.options[0].pouchId;
    const pc = pouch(keepPouch)!;
    setDraft({ productId: id, pouchId: keepPouch, quantity: Math.max(draft.quantity, pc.minQty) });
    setStep(1);
  }

  function pickPouch(id: string) {
    const pc = pouch(id)!;
    setDraft((d) => ({ ...d, pouchId: id, quantity: Math.max(d.quantity, pc.minQty) }));
  }

  function addLine(next: number) {
    if (!draft.productId || !draft.pouchId || qtyError) return;
    setLines((ls) => [
      ...ls,
      { productId: draft.productId!, pouchId: draft.pouchId!, quantity: draft.quantity, artwork: null, placement: DEFAULT_PLACEMENT },
    ]);
    setDraft({ productId: null, pouchId: null, quantity: 0 });
    setStep(next);
  }

  function updateLine(i: number, patch: Partial<Line>) {
    setLines((ls) => ls.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  }

  function submit() {
    setError(null);
    startTransition(async () => {
      const res = await placeOrder({
        lines: lines.map(({ productId, pouchId, quantity, artwork, placement }) => ({ productId, pouchId, quantity, artwork, placement })),
        brandName,
        addressId,
        notes,
        acceptTerms: accept,
      });
      if (res?.error) setError(res.error);
    });
  }

  const canReview = lines.length > 0 && brandName.trim() && addressId;

  return (
    <div className="flex flex-col gap-8">
      <ol className="grid grid-cols-2 gap-2 sm:grid-cols-5" aria-label="Order steps">
        {STEPS.map((s, i) => {
          const done = i < step;
          const reachable = i <= step || (i <= 2 && lines.length > 0) || (i === 3 && lines.length > 0) || (i === 4 && canReview);
          return (
            <li key={s}>
              <button
                type="button"
                disabled={!reachable}
                onClick={() => setStep(i)}
                aria-current={i === step ? "step" : undefined}
                className={cn(
                  "flex w-full items-center gap-2 rounded-pill border px-4 py-2 text-left text-sm",
                  i === step ? "border-leaf bg-leaf text-white" : done ? "border-leaf bg-mint text-leaf-deep" : "border-ink/15 bg-white text-ink/60",
                  !reachable && "cursor-not-allowed opacity-60",
                )}
              >
                <span className={cn("grid size-6 shrink-0 place-items-center rounded-full text-xs", i === step ? "bg-white text-leaf-deep" : done ? "bg-leaf text-white" : "bg-ink/10")}>
                  {done ? <Check className="size-3" /> : i + 1}
                </span>
                {s}
              </button>
            </li>
          );
        })}
      </ol>

      <div className="grid gap-8 lg:grid-cols-[1fr_360px]">
        <div className="flex flex-col gap-6">
          {step === 0 ? (
            <section className="leaf bg-mint-soft p-6">
              <h2 className="text-[27px] text-leaf">1. Pick your fruit</h2>
              {products.length === 0 ? (
                <p className="mt-4">No fruits are open for ordering right now. Please contact SnoBite.</p>
              ) : (
                <ul className="mt-5 grid grid-cols-2 gap-4 md:grid-cols-3">
                  {products.map((p) => {
                    const selected = draft.productId === p.id;
                    return (
                      <li key={p.id}>
                        <button
                          type="button"
                          onClick={() => pickProduct(p.id)}
                          aria-pressed={selected}
                          className={cn(
                            "leaf relative flex aspect-square w-full flex-col items-center justify-end gap-2 p-4 transition-transform hover:-translate-y-0.5",
                            pastelBg(p.pastel),
                            selected && "ring-2 ring-leaf",
                          )}
                        >
                          <Snowflake className="mb-auto mt-6 size-14 text-leaf-deep/70" />
                          <span className="font-display text-xl text-ocean">{p.name}</span>
                          <span className="text-xs">
                            {p.ratePerKgPaise != null ? `${formatPaise(p.ratePerKgPaise)} / kg` : ""}
                            {p.special ? " · your rate" : ""}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          ) : null}

          {step === 1 && draft.productId ? (
            <section className="leaf bg-mint-soft p-6">
              <h2 className="text-[27px] text-leaf">2. Pouch &amp; quantity</h2>
              <p className="mt-1 text-sm">
                {product(draft.productId)!.name}.{" "}
                <button type="button" className="text-ocean underline" onClick={() => setStep(0)}>
                  Change fruit
                </button>
              </p>
              <ul className="mt-5 grid gap-4 md:grid-cols-3">
                {product(draft.productId)!.options.map((o) => {
                  const pc = pouch(o.pouchId)!;
                  const selected = draft.pouchId === o.pouchId;
                  return (
                    <li key={o.pouchId}>
                      <button
                        type="button"
                        aria-pressed={selected}
                        onClick={() => pickPouch(o.pouchId)}
                        className={cn("leaf relative flex w-full flex-col items-start gap-2 bg-mint p-5 text-left", selected && "ring-2 ring-ink")}
                      >
                        {selected ? <span className="absolute -top-2 right-3 rounded-pill bg-ink px-2 text-[10px] tracking-[1px] text-white">SELECTED</span> : null}
                        <span className="font-display text-xl text-ocean">{pc.code.replace("x", "×")} pouch</span>
                        <span>{o.fillGrams} g fill</span>
                        <span className="flex items-center gap-1 rounded-pill bg-white/80 px-2 py-0.5 text-xs">
                          <Lock className="size-3" aria-hidden /> Fill set by SnoBite
                        </span>
                        <span className="text-sm font-bold text-leaf-deep">{formatPaise(o.price.unitPricePaise)} / piece</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              {draftPouch ? (
                <>
                  <p className="mt-5 flex items-center justify-between rounded-pill border border-ink/10 bg-white px-5 py-3 text-sm">
                    Included label size
                    <span className="rounded-pill border border-leaf px-3 py-0.5 text-leaf-deep">
                      White label {draftPouch.labelCode.replace("x", "×")} included
                    </span>
                  </p>
                  <div className="mt-5 flex flex-wrap items-center gap-4">
                    <div className="flex items-center rounded-pill border-2 border-ink bg-white">
                      <button type="button" aria-label="Fewer" className="grid size-12 place-items-center" onClick={() => setDraft((d) => ({ ...d, quantity: Math.max(draftPouch.minQty, d.quantity - draftPouch.qtyStep) }))}>
                        <Minus className="size-4" />
                      </button>
                      <input
                        aria-label="Number of pouches"
                        inputMode="numeric"
                        value={draft.quantity ? String(draft.quantity) : ""}
                        onChange={(e) => setDraft((d) => ({ ...d, quantity: Number(e.target.value.replace(/\D/g, "")) || 0 }))}
                        className="w-28 bg-transparent text-center text-xl outline-none"
                      />
                      <button type="button" aria-label="More" className="grid size-12 place-items-center" onClick={() => setDraft((d) => ({ ...d, quantity: d.quantity + draftPouch.qtyStep }))}>
                        <Plus className="size-4" />
                      </button>
                    </div>
                    <span className={cn("text-sm", qtyError ? "text-danger" : "text-ink/70")}>
                      {qtyError ?? `Minimum ${formatCount(draftPouch.minQty)} pouches, in multiples of ${draftPouch.qtyStep}`}
                    </span>
                  </div>
                  <div className="mt-6 flex flex-wrap gap-3">
                    <button type="button" disabled={!!qtyError} onClick={() => addLine(2)} className="rounded-pill border-2 border-leaf bg-leaf px-6 py-2.5 text-white hover:border-ocean hover:bg-ocean disabled:opacity-50">
                      Continue to your label
                    </button>
                    <button type="button" disabled={!!qtyError} onClick={() => addLine(0)} className="rounded-pill border-2 border-ocean px-6 py-2.5 text-ocean hover:bg-ocean hover:text-white disabled:opacity-50">
                      Add and pick another fruit
                    </button>
                  </div>
                </>
              ) : null}
            </section>
          ) : null}

          {step === 2 ? (
            <section className="flex flex-col gap-6">
              <h2 className="text-[27px] text-leaf">3. Your label</h2>
              <p className="-mt-4 text-sm text-ink/70">Upload a label for each line now, or later from the order page. Production starts once every label is approved.</p>
              {lines.map((l, i) => {
                const p = product(l.productId)!;
                const pc = pouch(l.pouchId)!;
                return (
                  <div key={i} className="leaf border border-mint bg-white p-5">
                    <h3 className="mb-4 text-[21px] text-ocean">
                      {p.name} · {pc.code.replace("x", "×")} · {formatCount(l.quantity)} pcs
                    </h3>
                    <ArtworkPicker
                      pouch={pc}
                      pastel={p.pastel}
                      caption={`${p.name} ${pc.code} with your ${pc.labelCode} label`}
                      value={l.artwork}
                      placement={l.placement}
                      onChange={(artwork, placement) => updateLine(i, { artwork, placement })}
                    />
                  </div>
                );
              })}
              <button type="button" onClick={() => setStep(3)} className="w-fit rounded-pill border-2 border-leaf bg-leaf px-6 py-2.5 text-white hover:border-ocean hover:bg-ocean">
                {lines.every((l) => l.artwork) ? "Continue to delivery" : "Continue, I'll upload later"}
              </button>
            </section>
          ) : null}

          {step === 3 ? (
            <section className="leaf flex flex-col gap-5 bg-mint-soft p-6">
              <h2 className="text-[27px] text-leaf">4. Delivery</h2>
              <label className="flex flex-col gap-1">
                <span className="text-xs uppercase tracking-[1px] text-ink/70">Brand on the label</span>
                <input list="brands" value={brandName} onChange={(e) => setBrandName(e.target.value)} className="min-h-[45px] rounded-field border-[1.5px] border-ink bg-white px-5 outline-none focus:shadow-focus" />
                <datalist id="brands">
                  {brands.map((b) => (
                    <option key={b} value={b} />
                  ))}
                </datalist>
              </label>
              <fieldset className="flex flex-col gap-2">
                <legend className="mb-1 text-xs uppercase tracking-[1px] text-ink/70">Deliver to</legend>
                {addresses.length === 0 ? (
                  <p className="text-sm">
                    You have no saved address.{" "}
                    <Link href="/portal/profile" className="text-ocean underline">
                      Add one in your profile
                    </Link>{" "}
                    and come back.
                  </p>
                ) : (
                  addresses.map((a) => (
                    <label key={a.id} className={cn("flex cursor-pointer items-start gap-3 rounded-[18px] border bg-white p-4", addressId === a.id ? "border-leaf ring-1 ring-leaf" : "border-ink/10")}>
                      <input type="radio" name="address" checked={addressId === a.id} onChange={() => setAddressId(a.id)} className="mt-1 accent-leaf" />
                      <span className="text-sm">
                        <span className="font-bold">{a.label}</span>
                        <span className="block">
                          {a.line1}, {a.city}, {a.state} {a.pincode}
                        </span>
                      </span>
                    </label>
                  ))
                )}
              </fieldset>
              <label className="flex flex-col gap-1">
                <span className="text-xs uppercase tracking-[1px] text-ink/70">Notes for the team (optional)</span>
                <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} className="rounded-[20px] border-[1.5px] border-ink bg-white px-5 py-3 outline-none focus:shadow-focus" />
              </label>
              <button type="button" disabled={!canReview} onClick={() => setStep(4)} className="w-fit rounded-pill border-2 border-leaf bg-leaf px-6 py-2.5 text-white hover:border-ocean hover:bg-ocean disabled:opacity-50">
                Review order
              </button>
            </section>
          ) : null}

          {step === 4 ? (
            <section className="flex flex-col gap-5">
              <h2 className="text-[27px] text-leaf">5. Review and confirm</h2>
              <div className="grid gap-4 md:grid-cols-2">
                {priced.map((l, i) => {
                  const p = product(l.productId)!;
                  const pc = pouch(l.pouchId)!;
                  return (
                    <div key={i} className="leaf flex flex-col gap-3 border border-mint bg-white p-4">
                      <PouchMockup
                        widthIn={pc.widthIn}
                        heightIn={pc.heightIn}
                        zone={pc.zone}
                        pastel={p.pastel}
                        imageUrl={l.artwork ? `/api/files/${l.artwork.key}` : null}
                        isPdf={l.artwork?.mime === "application/pdf"}
                        placement={l.placement}
                        className="p-3"
                      />
                      <p className="font-display text-lg text-ocean">
                        {p.name} · {pc.code.replace("x", "×")} · {l.o.fillGrams} g
                      </p>
                      <p className="text-sm">
                        {formatCount(l.quantity)} × {formatPaise(l.o.price.unitPricePaise)} = <b>{formatPaise(l.total)}</b>
                      </p>
                      <p className="text-xs text-ink/70">{l.artwork ? `Label: ${l.artwork.name}` : "Label: upload after ordering"}</p>
                    </div>
                  );
                })}
              </div>
              <div className="leaf bg-mint-soft p-5 text-sm">
                <p>
                  <b>Brand:</b> {brandName}
                </p>
                <p>
                  <b>Deliver to:</b> {(() => { const a = addresses.find((x) => x.id === addressId); return a ? `${a.label}, ${a.line1}, ${a.city}, ${a.state} ${a.pincode}` : ""; })()}
                </p>
                <p>
                  <b>Payment:</b> {termName}
                </p>
                {notes ? (
                  <p>
                    <b>Notes:</b> {notes}
                  </p>
                ) : null}
              </div>
              <label className="flex items-start gap-3 text-sm">
                <input type="checkbox" checked={accept} onChange={(e) => setAccept(e.target.checked)} className="mt-1 size-4 accent-leaf" />
                <span>{orderTerms}</span>
              </label>
              {error ? (
                <p role="alert" className="rounded-field bg-strawberry/70 px-5 py-3 text-sm">
                  {error}
                </p>
              ) : null}
              <button type="button" disabled={!accept || pending} onClick={submit} className="w-fit rounded-pill border-2 border-leaf bg-leaf px-8 py-3 text-white hover:border-ocean hover:bg-ocean disabled:opacity-50">
                {pending ? "Placing order…" : `Confirm order · ${formatPaise(totals.totalPaise)}`}
              </button>
            </section>
          ) : null}
        </div>

        <aside className="h-fit rounded-[30px] border border-ink/10 bg-white p-6 shadow-[0_10px_40px_rgb(0_0_0/0.05)] lg:sticky lg:top-6">
          <h2 className="text-[24px] text-leaf">Price per piece</h2>
          {draftOption && step <= 1 ? (
            <div className="mt-3 border-b border-ink/10 pb-4 text-[15px]">
              <Row label={`${product(draft.productId)!.name} ${draftOption.fillGrams} g × ${formatPaise(draftOption.price.ratePerKgPaise)}/kg`} value={formatPaise(draftOption.price.fruitPaise)} />
              <Row label={`Pouch ${draftPouch!.code}`} value={formatPaise(draftOption.price.pouchRatePaise)} />
              <Row label={`White label ${draftPouch!.labelCode}`} value={formatPaise(draftOption.price.labelRatePaise)} />
              <Row label="Shipping" value={formatPaise(draftOption.price.shippingRatePaise)} />
              <div className="mt-2 flex justify-between border-t border-ink/10 pt-2 font-bold">
                <span>Total per piece</span>
                <span className="text-leaf-deep">{formatPaise(draftOption.price.unitPricePaise)}</span>
              </div>
              {!qtyError && draft.quantity ? (
                <p className="mt-3 rounded-pill bg-mint-soft px-4 py-2 text-center text-sm">
                  × {formatCount(draft.quantity)} pcs = <b>{formatPaise(lineTotal(draftOption.price.unitPricePaise, draft.quantity))}</b>
                </p>
              ) : null}
            </div>
          ) : (
            <p className="mt-2 text-sm text-ink/60">{lines.length ? "" : "Pick a fruit and pouch to see the price."}</p>
          )}
          {lines.length ? (
            <div className="mt-4">
              <h3 className="text-xs uppercase tracking-[1px] text-ink/70">Your order</h3>
              <ul className="mt-2 flex flex-col gap-2 text-sm">
                {priced.map((l, i) => (
                  <li key={i} className="flex items-start justify-between gap-2">
                    <span>
                      {product(l.productId)!.name} {pouch(l.pouchId)!.code} × {formatCount(l.quantity)}
                      <span className="block text-xs text-ink/60">{formatPaise(l.o.price.unitPricePaise)} each</span>
                    </span>
                    <span className="flex items-center gap-1">
                      {formatPaise(l.total)}
                      {step < 4 ? (
                        <button type="button" aria-label="Remove line" onClick={() => setLines((ls) => ls.filter((_, j) => j !== i))} className="grid size-7 place-items-center rounded-full text-ocean hover:bg-mint">
                          <Trash2 className="size-4" />
                        </button>
                      ) : null}
                    </span>
                  </li>
                ))}
              </ul>
              <div className="mt-3 border-t border-ink/10 pt-3 text-sm">
                <Row label="Subtotal" value={formatPaise(totals.subtotalPaise)} />
                <Row label="GST (estimate, on invoice)" value={formatPaise(priced.reduce((s, l) => s + gstEstimate(l.total, l.gstBps), 0))} />
                <div className="mt-1 flex justify-between text-base font-bold">
                  <span>Estimated total</span>
                  <span className="text-leaf-deep">{formatPaise(totals.totalPaise)}</span>
                </div>
              </div>
              {step < 2 ? (
                <button type="button" onClick={() => setStep(0)} className="mt-3 text-sm text-ocean underline">
                  Add another fruit or pouch
                </button>
              ) : null}
            </div>
          ) : null}
          <p className="mt-4 text-center text-xs italic text-ink/60">Payment: {termName}</p>
        </aside>
      </div>
    </div>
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
