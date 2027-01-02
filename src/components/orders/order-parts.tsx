import { Check } from "lucide-react";
import { PouchBackMockup, PouchMockup, type BackDetails } from "@/components/orders/pouch-mockup";
import { Table, Td, Th } from "@/components/ui/table";
import { cn } from "@/lib/cn";
import { formatDay } from "@/lib/dates";
import { formatCount, formatGrams, formatPaise } from "@/lib/format";
import { displayName } from "@/lib/sizes";
import { formatPhone } from "@/lib/validate";
import { STATUS_LABEL, type Status } from "@/lib/workflow";

const TRACK: Status[] = ["PLACED", "ARTWORK_REVIEW", "APPROVED", "IN_PRODUCTION", "PACKED", "DISPATCHED", "DELIVERED"];
/** Bulk orders have no artwork, so they start at Approved (shown as "Confirmed"). */
const BULK_TRACK: Status[] = TRACK.slice(2);

/** Stage tracker. Changes requested sits at the artwork review step. */
export function StageTracker({ status, bulk = false }: { status: Status; bulk?: boolean }) {
  if (status === "CANCELLED") {
    return <p className="rounded-pill bg-ink/10 px-5 py-2 text-center">This order was cancelled.</p>;
  }
  const track = bulk ? BULK_TRACK : TRACK;
  const at = track.indexOf(status === "CHANGES_REQUESTED" ? "ARTWORK_REVIEW" : status);
  return (
    <ol className="flex flex-wrap gap-2" aria-label="Order progress">
      {track.map((s, i) => (
        <li
          key={s}
          aria-current={i === at ? "step" : undefined}
          className={cn(
            "flex items-center gap-2 rounded-pill px-3 py-1.5 text-sm",
            i < at ? "bg-mint text-leaf-deep" : i === at ? "bg-leaf text-white" : "bg-white text-ink/50 ring-1 ring-ink/10",
          )}
        >
          {i < at ? <Check className="size-3" aria-hidden /> : null}
          {i === at && status === "CHANGES_REQUESTED" ? "Changes requested" : bulk && s === "APPROVED" ? "Confirmed" : STATUS_LABEL[s]}
        </li>
      ))}
    </ol>
  );
}

type Item = {
  id: string;
  unit: string;
  productName: string;
  pouchCode: string;
  labelCode: string | null;
  fillGrams: number;
  ratePerKgPaise: number;
  baseRatePerKgPaise: number | null;
  mrpPaise: number | null;
  pouchRatePaise: number;
  labelRatePaise: number;
  shippingRatePaise: number;
  unitPricePaise: number;
  quantity: number;
  lineTotalPaise: number;
  gstBps: number;
};

/** The rate snapshot of every line, exactly as priced when the order was placed. */
export function ItemsTable({ items, subtotal, gst, total }: { items: Item[]; subtotal: number; gst: number; total: number }) {
  if (items.length && items.every((i) => i.unit === "kg")) return <BulkItemsTable items={items} subtotal={subtotal} gst={gst} total={total} />;
  return (
    <Table>
      <thead>
        <tr>
          <Th>Line</Th>
          <Th>Fruit</Th>
          <Th>Pouch</Th>
          <Th>Label</Th>
          <Th>Shipping</Th>
          <Th>Per piece</Th>
          <Th>Qty</Th>
          <Th className="text-right">Total</Th>
        </tr>
      </thead>
      <tbody>
        {items.map((i) =>
          i.unit === "kg" ? (
            <tr key={i.id}>
              <Td>
                <b>{i.productName}</b> · bulk
                <span className="block text-xs text-ink/60">GST {i.gstBps / 100}%</span>
              </Td>
              <Td colSpan={4} className="text-ink/70">
                Bulk rate {formatPaise(i.ratePerKgPaise)} per kg
              </Td>
              <Td>{formatPaise(i.unitPricePaise)}/kg</Td>
              <Td>{formatCount(i.quantity)} kg</Td>
              <Td className="text-right">{formatPaise(i.lineTotalPaise)}</Td>
            </tr>
          ) : (
          <tr key={i.id}>
            <Td>
              <b>{i.productName}</b> · {i.pouchCode}
              <span className="block text-xs text-ink/60">
                {i.fillGrams} g · GST {i.gstBps / 100}%
                {i.mrpPaise != null ? ` · MRP ${formatPaise(i.mrpPaise)}` : ""}
              </span>
            </Td>
            <Td>
              {formatPaise(Math.round((i.fillGrams * i.ratePerKgPaise) / 1000))}
              <span className="block text-xs text-ink/60">@ {formatPaise(i.ratePerKgPaise)}/kg</span>
              {i.baseRatePerKgPaise != null ? <span className="block text-xs text-leaf-deep">lower rate for a bigger order, normally {formatPaise(i.baseRatePerKgPaise)}/kg</span> : null}
            </Td>
            <Td>{formatPaise(i.pouchRatePaise)}</Td>
            <Td>
              {formatPaise(i.labelRatePaise)}
              <span className="block text-xs text-ink/60">{i.labelCode}</span>
            </Td>
            <Td>{formatPaise(i.shippingRatePaise)}</Td>
            <Td>{formatPaise(i.unitPricePaise)}</Td>
            <Td>
              {formatCount(i.quantity)}
              <span className="block whitespace-nowrap text-xs text-ink/60">{formatGrams(i.fillGrams * i.quantity)}</span>
            </Td>
            <Td className="text-right">{formatPaise(i.lineTotalPaise)}</Td>
          </tr>
          ),
        )}
      </tbody>
      <TotalsFoot span={7} subtotal={subtotal} gst={gst} total={total} />
    </Table>
  );
}

function TotalsFoot({ span, subtotal, gst, total }: { span: number; subtotal: number; gst: number; total: number }) {
  return (
    <tfoot>
      <tr>
        <Td colSpan={span} className="text-right">
          Subtotal
        </Td>
        <Td className="text-right">{formatPaise(subtotal)}</Td>
      </tr>
      <tr>
        <Td colSpan={span} className="text-right text-ink/70">
          GST (estimate, on invoice)
        </Td>
        <Td className="text-right text-ink/70">{formatPaise(gst)}</Td>
      </tr>
      <tr>
        <Td colSpan={span} className="text-right font-display">
          Estimated total
        </Td>
        <Td className="text-right text-leaf-deep">{formatPaise(total)}</Td>
      </tr>
    </tfoot>
  );
}

/** Bulk orders: loose fruit by the kilo, so no pouch, label or shipping columns. */
function BulkItemsTable({ items, subtotal, gst, total }: { items: Item[]; subtotal: number; gst: number; total: number }) {
  return (
    <Table>
      <thead>
        <tr>
          <Th>Fruit</Th>
          <Th>GST</Th>
          <Th>Rate</Th>
          <Th>Qty</Th>
          <Th className="text-right">Total</Th>
        </tr>
      </thead>
      <tbody>
        {items.map((i) => (
          <tr key={i.id}>
            <Td className="font-bold">{i.productName}</Td>
            <Td>{i.gstBps / 100}%</Td>
            <Td>{formatPaise(i.unitPricePaise)} / kg</Td>
            <Td>{formatCount(i.quantity)} kg</Td>
            <Td className="text-right">{formatPaise(i.lineTotalPaise)}</Td>
          </tr>
        ))}
      </tbody>
      <TotalsFoot span={4} subtotal={subtotal} gst={gst} total={total} />
    </Table>
  );
}

type ArtworkRow = {
  id: string;
  version: number;
  fileKey: string;
  fileName: string;
  mimeType: string;
  placeX: number;
  placeY: number;
  scale: number;
  status: "PENDING" | "APPROVED" | "CHANGES_REQUESTED";
  createdAt: Date;
  reviews: { id: string; decision: string; comment: string | null; reviewerName: string | null; createdAt: Date }[];
};

const ART_LABEL = { PENDING: "Waiting for review", APPROVED: "Approved", CHANGES_REQUESTED: "Changes requested" };
const ART_TONE = { PENDING: "bg-orange", APPROVED: "bg-mint text-leaf-deep", CHANGES_REQUESTED: "bg-strawberry" };

export function ArtworkBadge({ status }: { status: ArtworkRow["status"] }) {
  return <span className={cn("rounded-pill px-3 py-0.5 text-xs", ART_TONE[status])}>{ART_LABEL[status]}</span>;
}

/** Both sides of the pouch: the latest label on the front, the product details and MRP on the back. */
export function LatestArtwork({
  art,
  pouch,
  back,
  caption,
}: {
  art: ArtworkRow | undefined;
  pouch: { widthIn: number; heightIn: number; labelCode: string; zone: { x: number; y: number; w: number; h: number }; imageUrl?: string | null; back: { zone: { x: number; y: number; w: number; h: number }; imageUrl: string | null } };
  back: BackDetails;
  caption: string;
}) {
  return (
    <div className="grid gap-5 sm:grid-cols-2">
      <PouchMockup
        widthIn={pouch.widthIn}
        heightIn={pouch.heightIn}
        zone={pouch.zone}
        pouchImageUrl={pouch.imageUrl}
        imageUrl={art ? `/api/files/${art.fileKey}` : null}
        isPdf={art?.mimeType === "application/pdf"}
        placement={art ? { x: art.placeX, y: art.placeY, scale: art.scale } : undefined}
        caption={`Front (${displayName(pouch.labelCode)} label) · ${caption}`}
      />
      <PouchBackMockup widthIn={pouch.widthIn} heightIn={pouch.heightIn} back={pouch.back} details={back} caption="Back" />
    </div>
  );
}

export function ArtworkHistory({ artworks }: { artworks: ArtworkRow[] }) {
  if (!artworks.length) return <p className="text-sm text-ink/70">No artwork uploaded yet.</p>;
  return (
    <ol className="flex flex-col gap-3">
      {artworks.map((a) => (
        <li key={a.id} className="rounded-field bg-mint-soft p-3 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>
              <b>Version {a.version}</b> ·{" "}
              <a href={`/api/files/${a.fileKey}`} target="_blank" rel="noreferrer" className="text-ocean underline">
                {a.fileName}
              </a>
            </span>
            <ArtworkBadge status={a.status} />
          </div>
          <span className="text-xs text-ink/60">Uploaded {formatDay(a.createdAt)}</span>
          {a.reviews.map((r) => (
            <p key={r.id} className="mt-1 border-l-2 border-ocean/40 pl-3">
              <span className="text-xs text-ink/60">
                {r.reviewerName ?? "SnoBite"} · {formatDay(r.createdAt)}:
              </span>{" "}
              {r.comment || (r.decision === "APPROVED" ? "Approved" : "")}
            </p>
          ))}
        </li>
      ))}
    </ol>
  );
}

export function Timeline({ events }: { events: { id: string; toStatus: Status; byName: string | null; note: string | null; createdAt: Date }[] }) {
  return (
    <ol className="flex flex-col gap-3 border-l-2 border-mint pl-5">
      {events.map((e) => (
        <li key={e.id} className="relative text-sm">
          <span className="absolute -left-[27px] top-1 size-3 rounded-full bg-leaf" aria-hidden />
          <b>{STATUS_LABEL[e.toStatus]}</b>
          {e.note ? ` · ${e.note}` : ""}
          <span className="block text-xs text-ink/60">
            {new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }).format(e.createdAt)}
            {e.byName ? ` · ${e.byName}` : ""}
          </span>
        </li>
      ))}
    </ol>
  );
}

export function ShipTo({ value }: { value: unknown }) {
  const a = (value ?? {}) as Record<string, string | null>;
  return (
    <address className="not-italic [overflow-wrap:anywhere]">
      <b>{a.name || a.label}</b>
      <br />
      {a.line1}
      {a.line2 ? `, ${a.line2}` : ""}
      <br />
      {a.city}, {a.state} {a.pincode}
      {a.phone ? (
        <>
          <br />
          {formatPhone(a.phone)}
        </>
      ) : null}
    </address>
  );
}

/** Billing party saved at checkout (orders placed before it existed have none). */
export function BillTo({ value }: { value: unknown }) {
  if (!value) return null;
  const a = value as Record<string, string | null>;
  return (
    <div>
      <ShipTo value={a} />
      {a.gstin ? <p>GSTIN {a.gstin}</p> : null}
      {a.email ? <p>{a.email}</p> : null}
    </div>
  );
}
