"use client";

import { Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { placeBulkOrder } from "@/app/portal/orders/actions";
import { useSave } from "@/components/admin/save-form";
import { AcceptTerms } from "@/components/orders/accept-terms";
import { Textarea } from "@/components/ui/inputs";
import { FORMS } from "@/lib/form-checks";
import { wrong } from "@/lib/field-checks";
import { cn } from "@/lib/cn";
import { formatCount, formatPaise } from "@/lib/format";
import { MAX_BULK_KG, MAX_LINES } from "@/lib/limits";
import { ProductCardBody, productCardClass } from "@/components/orders/product-photo";
import { checkBulkKg, checkTotal, gstEstimate, lineTotal, orderableQty, orderTotals } from "@/lib/pricing";
import { typedCount } from "@/lib/validate";

type Product = { id: string; name: string; imageUrl: string | null; gstBps: number; bulkRatePerKgPaise: number };
type Address = { id: string; label: string; line1: string; city: string; state: string; pincode: string; isDefault: boolean };

/** Per-kg ordering for bulk customers: no pouch, no label, no artwork step. */
export function BulkOrderForm({
  products,
  addresses,
  rule,
  termName,
  orderTerms,
  testCustomerId = null,
}: {
  products: Product[];
  addresses: Address[];
  rule: { minKg: number; stepKg: number };
  termName: string;
  orderTerms: string;
  /** Set when the team is placing a test order as this partner. */
  testCustomerId?: string | null;
}) {
  const [lines, setLines] = useState<{ productId: string; kg: number }[]>([]);
  const [addressId, setAddressId] = useState(addresses.find((a) => a.isDefault)?.id ?? addresses[0]?.id ?? "");
  const [notes, setNotes] = useState("");
  const [accept, setAccept] = useState(false);
  /** Someone pressed Confirm, so what is missing shows from now on. */
  const [tried, setTried] = useState(false);
  const { save, error, pending } = useSave();

  // With a minimum of 10 kg in steps of 4, the least anyone can order is 12.
  const leastKg = orderableQty(rule.minKg, { qtyStep: rule.stepKg });
  const product = (id: string) => products.find((p) => p.id === id)!;
  const priced = lines.map((l) => {
    const p = product(l.productId);
    return { ...l, p, err: checkBulkKg(l.kg, rule), total: lineTotal(p.bulkRatePerKgPaise, Number.isInteger(l.kg) && l.kg > 0 ? l.kg : 0) };
  });
  const totals = orderTotals(priced.map((x) => ({ lineTotalPaise: x.total, gstBps: x.p.gstBps })));
  const notesError = wrong(FORMS.orderNotes({ notes })).notes;
  /** The first thing that stops the order, apart from the terms: those have their own message. */
  const problem = !priced.length
    ? "Pick at least one fruit first"
    : priced.some((x) => x.err)
      ? "Put the weights marked in red right first"
      : !addressId
        ? "Choose a delivery address first"
        : checkTotal(totals.totalPaise);

  function add(id: string) {
    if (lines.length >= MAX_LINES || lines.some((l) => l.productId === id)) return;
    setLines((ls) => [...ls, { productId: id, kg: leastKg }]);
  }

  function submit() {
    setTried(true);
    if (problem || notesError || !accept) return;
    // When it works, the page moves on to the order by itself.
    save(() => placeBulkOrder({ lines, addressId, notes, acceptTerms: accept }, testCustomerId));
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
      <div className="flex flex-col gap-6">
        <section className="leaf bg-mint-soft p-6">
          <h2 className="text-[27px] text-leaf">1. Pick your fruits</h2>
          <p className="text-sm text-ink/70">
            Sold loose by the kilo. Minimum {formatCount(leastKg)} kg per fruit{rule.stepKg > 1 ? `, in steps of ${formatCount(rule.stepKg)} kg` : ""}.
          </p>
          {products.length === 0 ? (
            <p className="mt-4">No fruits are open for bulk ordering right now. Please contact SnoBite.</p>
          ) : (
            <ul className="mt-5 grid grid-cols-2 gap-4 md:grid-cols-3">
              {products.map((p) => {
                const added = lines.some((l) => l.productId === p.id);
                return (
                  <li key={p.id}>
                    <button
                      type="button"
                      onClick={() => add(p.id)}
                      aria-pressed={added}
                      className={cn(productCardClass, added && "ring-2 ring-leaf")}
                    >
                      <ProductCardBody src={p.imageUrl} name={p.name} />
                      <span className="text-xs">{formatPaise(p.bulkRatePerKgPaise)} / kg</span>
                      <span className="flex items-center gap-1 text-xs text-ocean">
                        {added ? "Added" : (
                          <>
                            <Plus className="size-3" /> Add
                          </>
                        )}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {priced.length ? (
          <section className="leaf border border-mint bg-white p-6">
            <h2 className="text-[27px] text-leaf">2. How much?</h2>
            <ul className="mt-4 flex flex-col gap-3">
              {priced.map((l, i) => (
                <li key={l.productId} className="flex flex-wrap items-center gap-3">
                  <span className="w-32 font-bold">{l.p.name}</span>
                  <label className="flex items-center gap-2">
                    <input
                      aria-label={`${l.p.name} kilograms`}
                      inputMode="numeric"
                      value={l.kg ? String(l.kg) : ""}
                      onChange={(e) => setLines((ls) => ls.map((x, j) => (j === i ? { ...x, kg: typedCount(x.kg, e.target.value, MAX_BULK_KG) } : x)))}
                      aria-invalid={l.err ? true : undefined}
                      aria-describedby={`kg-note-${l.productId}`}
                      className={cn("min-h-[45px] w-28 rounded-field border px-4 text-center text-lg outline-none focus:shadow-focus", l.err ? "border-danger" : "border-ink")}
                    />
                    kg
                  </label>
                  <span id={`kg-note-${l.productId}`} className={cn("text-sm", l.err ? "text-danger" : "text-ink/70")}>
                    {l.err ?? formatPaise(l.total)}
                  </span>
                  <button type="button" aria-label={`Remove ${l.p.name}`} onClick={() => setLines((ls) => ls.filter((_, j) => j !== i))} className="ml-auto grid size-8 place-items-center rounded-full text-ocean hover:bg-mint">
                    <Trash2 className="size-4" />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <section className="leaf flex flex-col gap-4 bg-mint-soft p-6">
          <h2 className="text-[27px] text-leaf">3. Delivery and confirm</h2>
          {addresses.length === 0 ? (
            <p className="text-sm">
              {testCustomerId ? "This partner has no saved address." : "You have no saved address."}{" "}
              <Link href={testCustomerId ? `/admin/customers/${testCustomerId}?tab=addresses` : "/portal/profile"} className="text-ocean underline">
                {testCustomerId ? "Add one on their page" : "Add one in your profile"}
              </Link>
              .
            </p>
          ) : (
            addresses.map((a) => (
              <label key={a.id} className={cn("flex cursor-pointer items-start gap-3 rounded-field border bg-white p-4", addressId === a.id ? "border-leaf ring-1 ring-leaf" : "border-ink/10")}>
                <input type="radio" name="address" checked={addressId === a.id} onChange={() => setAddressId(a.id)} className="mt-1 accent-leaf" />
                <span className="text-sm">
                  <b>{a.label}</b>
                  <span className="block">
                    {a.line1}, {a.city}, {a.state} {a.pincode}
                  </span>
                </span>
              </label>
            ))
          )}
          <label className="flex flex-col gap-1">
            <span className="text-xs uppercase tracking-[1px] text-ink/70">Notes for the team (optional)</span>
            <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} error={notesError} />
          </label>
          <AcceptTerms terms={orderTerms} accepted={accept} missing={tried} onChange={setAccept} />
          {(tried && problem) || error ? (
            <p role="alert" className="rounded-field bg-strawberry/70 px-5 py-3 text-sm">
              {(tried && problem) || error}
            </p>
          ) : null}
          <button
            type="button"
            disabled={pending}
            onClick={submit}
            className="w-fit rounded-pill border-2 border-leaf bg-leaf px-8 py-3 text-white transition-shadow duration-100 hover:shadow-[0_0_0_1px_var(--color-leaf)] disabled:opacity-50"
          >
            {pending ? "Placing order…" : `Confirm bulk order · ${formatPaise(totals.totalPaise)}`}
          </button>
        </section>
      </div>

      <aside className="h-fit rounded-[30px] border border-ink/10 bg-white p-6 shadow-[0_10px_40px_rgb(0_0_0/0.05)] lg:sticky lg:top-6">
        <h2 className="text-[24px] text-leaf md:text-[27px]">Your bulk order</h2>
        {priced.length ? (
          <>
            <ul className="mt-3 flex flex-col gap-2 text-sm">
              {priced.map((l) => (
                <li key={l.productId} className="flex justify-between gap-2">
                  <span>
                    {l.p.name} × {formatCount(l.kg)} kg
                    <span className="block text-xs text-ink/60">{formatPaise(l.p.bulkRatePerKgPaise)} / kg</span>
                  </span>
                  <span>{formatPaise(l.total)}</span>
                </li>
              ))}
            </ul>
            <div className="mt-3 border-t border-ink/10 pt-3 text-sm">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span>{formatPaise(totals.subtotalPaise)}</span>
              </div>
              <div className="flex justify-between text-ink/70">
                <span>GST (estimate, on invoice)</span>
                <span>{formatPaise(priced.reduce((s, l) => s + gstEstimate(l.total, l.p.gstBps), 0))}</span>
              </div>
              <div className="mt-1 flex justify-between text-base">
                <span className="font-display">Estimated total</span>
                <span className="text-leaf-deep">{formatPaise(totals.totalPaise)}</span>
              </div>
            </div>
          </>
        ) : (
          <p className="mt-2 text-sm text-ink/60">Add a fruit to see the price.</p>
        )}
        <p className="mt-4 text-center text-xs text-ink/60">Payment: {termName}</p>
      </aside>
    </div>
  );
}
