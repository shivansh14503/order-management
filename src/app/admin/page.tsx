import type { Metadata } from "next";
import { Palette, ShoppingCart, Truck, Wallet } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { KpiTile } from "@/components/ui/kpi-tile";
import { CardTitle, LeafCard } from "@/components/ui/leaf-card";
import { PageHeader } from "@/components/ui/page-header";
import { getCurrentUser } from "@/lib/auth";
import { formatDay, greetingFor } from "@/lib/dates";
import { db } from "@/lib/db";
import { formatPaise } from "@/lib/format";
import { ORDER_STAGES } from "@/lib/order-stages";

export const metadata: Metadata = { title: "Dashboard" };

export default async function AdminDashboard() {
  const user = (await getCurrentUser())!; // the layout has already required it
  const now = new Date();
  const [partners, partnerLogins] = await Promise.all([
    db.customer.count({ where: { active: true } }),
    db.user.count({ where: { role: "CUSTOMER", active: true } }),
  ]);
  const firstName = user.name.split(" ")[0];

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title={`${greetingFor(now)}, ${firstName}`}
        subtitle={formatDay(now)}
        actions={
          <ButtonLink href="/admin/customers" variant="outline">
            {partners} active partner{partners === 1 ? "" : "s"}
          </ButtonLink>
        }
      />

      <section aria-label="Key numbers" className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
        <KpiTile tone="pineapple" label="Orders this month" value={0} note="No orders yet" icon={<ShoppingCart />} />
        <KpiTile tone="orange" label="Artwork waiting for review" value={0} note="Nothing waiting" icon={<Palette />} />
        <KpiTile tone="strawberry" label="Overdue payments" value={formatPaise(0)} note="All clear" icon={<Wallet />} />
        <KpiTile tone="kiwi" label="Pouches shipped" value={0} note="This month" icon={<Truck />} />
      </section>

      <div className="grid gap-6 xl:grid-cols-[2fr_1fr]">
        <div className="flex flex-col gap-6">
          <LeafCard tone="white">
            <CardTitle>Orders by stage</CardTitle>
            <ul className="mt-4 flex flex-wrap gap-3">
              {ORDER_STAGES.map((s) => (
                <li key={s.key} className={`flex items-center gap-3 rounded-pill px-4 py-2 text-sm ${s.tone}`}>
                  {s.label}
                  <span className="grid size-6 place-items-center rounded-full bg-white text-xs font-bold">0</span>
                </li>
              ))}
            </ul>
          </LeafCard>
          <LeafCard tone="white">
            <CardTitle>Recent orders</CardTitle>
            <EmptyState title="No orders yet">
              Partner orders will show up here once ordering opens.
            </EmptyState>
          </LeafCard>
        </div>
        <div className="flex flex-col gap-6">
          <LeafCard tone="white">
            <CardTitle>Needs your action</CardTitle>
            <EmptyState title="All caught up" />
          </LeafCard>
          <LeafCard tone="mint">
            <CardTitle>Partner accounts</CardTitle>
            <p className="mt-3 text-[15px]">
              {partners} active partner{partners === 1 ? "" : "s"} with {partnerLogins} login
              {partnerLogins === 1 ? "" : "s"}.
            </p>
          </LeafCard>
        </div>
      </div>
    </div>
  );
}
