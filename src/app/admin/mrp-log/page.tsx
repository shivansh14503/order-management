import type { Metadata } from "next";
import Link from "next/link";
import { ArrowDown, ArrowUp, Download, X } from "lucide-react";
import { AutoSubmitSelect } from "@/components/ui/auto-submit-select";
import { EmptyState } from "@/components/ui/empty-state";
import { LeafCard } from "@/components/ui/leaf-card";
import { PageHeader } from "@/components/ui/page-header";
import { Table, Td, Th } from "@/components/ui/table";
import { TabLinks } from "@/components/ui/tabs";
import { requirePageRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatPaise } from "@/lib/format";
import { mrpLogFilters, mrpLogWhere } from "@/lib/mrp-log";
import { displayName } from "@/lib/sizes";

export const metadata: Metadata = { title: "MRP log" };

const LIMIT = 300;
const when = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });

/** Every MRP partners have asked for and how it changed, newest first. Entries can't be edited. */
export default async function MrpLogPage({ searchParams }: PageProps<"/admin/mrp-log">) {
  await requirePageRole("ADMIN", "STAFF");
  const filters = mrpLogFilters(await searchParams);
  const [rows, products, customers] = await Promise.all([
    db.mrpChange.findMany({
      where: mrpLogWhere(filters),
      orderBy: { createdAt: "desc" },
      take: LIMIT,
      include: { customer: { select: { companyName: true } }, order: { select: { number: true } } },
    }),
    db.product.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
    db.customer.findMany({ where: { portalOpen: true }, orderBy: { companyName: "asc" }, select: { id: true, companyName: true } }),
  ]);
  const { product, customer, test } = filters;
  const query = new URLSearchParams(Object.entries({ product, customer, test: test ? "1" : "" }).filter(([, v]) => v)).toString();

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="MRP log"
        subtitle="Each time a partner's MRP for a fruit is first set or changed."
        actions={
          <TabLinks
            active={test ? "test" : "real"}
            tabs={[
              { key: "real", label: "Partner orders", href: "/admin/mrp-log" },
              { key: "test", label: "Test orders", href: "/admin/mrp-log?test=1" },
            ]}
          />
        }
      />
      <form className="flex flex-wrap items-center gap-2" action="/admin/mrp-log">
        {test ? <input type="hidden" name="test" value="1" /> : null}
        <AutoSubmitSelect name="product" defaultValue={product} aria-label="Fruit">
          <option value="">All fruits</option>
          {products.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </AutoSubmitSelect>
        <AutoSubmitSelect name="customer" defaultValue={customer} aria-label="Partner">
          <option value="">All partners</option>
          {customers.map((c) => (
            <option key={c.id} value={c.id}>
              {c.companyName}
            </option>
          ))}
        </AutoSubmitSelect>
        {product || customer ? (
          <Link href={test ? "/admin/mrp-log?test=1" : "/admin/mrp-log"} className="flex items-center gap-1 text-sm text-ocean">
            <X className="size-4" aria-hidden /> Clear
          </Link>
        ) : null}
      </form>
      <LeafCard tone="white">
        {rows.length === 0 ? (
          <EmptyState title="No MRP changes here yet">They show up when an order is placed with an MRP, or when an MRP is changed on an order.</EmptyState>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>When</Th>
                <Th>Partner</Th>
                <Th>Fruit</Th>
                <Th>Pouch</Th>
                <Th className="text-right">From</Th>
                <Th className="text-right">To</Th>
                <Th>Changed by</Th>
                <Th>Order</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <Td className="whitespace-nowrap text-sm">{when.format(r.createdAt)}</Td>
                  <Td>
                    <Link href={`/admin/customers/${r.customerId}`} className="text-ink">
                      {r.customer.companyName}
                    </Link>
                  </Td>
                  <Td className="font-bold">{r.productName}</Td>
                  <Td className="whitespace-nowrap">
                    {displayName(r.pouchCode)} · {r.fillGrams} g
                  </Td>
                  <Td className="whitespace-nowrap text-right">{r.oldPaise != null ? formatPaise(r.oldPaise) : <span className="text-ink/60">First MRP</span>}</Td>
                  <Td className="whitespace-nowrap text-right">
                    <span className="inline-flex items-center gap-1 font-bold">
                      {r.oldPaise == null ? null : r.newPaise > r.oldPaise ? <ArrowUp className="size-4 text-ocean" aria-label="Up" /> : <ArrowDown className="size-4 text-ocean" aria-label="Down" />}
                      {formatPaise(r.newPaise)}
                    </span>
                  </Td>
                  <Td>{r.byName ?? "–"}</Td>
                  <Td className="whitespace-nowrap">
                    <Link href={`/admin/orders/${r.orderId}`} className="text-ocean">
                      {r.order.number}
                    </Link>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </LeafCard>
      <p className="flex flex-wrap items-center gap-3 text-sm text-ink/70">
        {rows.length === LIMIT ? `Showing the latest ${LIMIT}. Filter to narrow it down.` : `${rows.length} change${rows.length === 1 ? "" : "s"}`}
        <a href={`/api/admin/export/mrp-log${query ? `?${query}` : ""}`} className="inline-flex items-center gap-1 text-ocean">
          <Download className="size-4" aria-hidden /> Download CSV
        </a>
      </p>
    </div>
  );
}
