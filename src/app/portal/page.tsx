import type { Metadata } from "next";
import { Snowflake } from "@/components/brand/snowflake";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { LeafCard } from "@/components/ui/leaf-card";
import { getCurrentUser } from "@/lib/auth";
import { formatPaise } from "@/lib/format";

export const metadata: Metadata = { title: "My Orders" };

export default async function PortalHome() {
  const user = (await getCurrentUser())!; // the layout has already required it
  const company = user.customer?.companyName ?? user.name;

  const tiles = [
    { eyebrow: "Active", label: "Open orders", value: "0" },
    { eyebrow: "Artwork", label: "Artwork needs you", value: "0" },
    { eyebrow: "Processing", label: "In production", value: "0" },
    { eyebrow: "Financial", label: "Advance due", value: formatPaise(0, { symbol: "Rs. " }) },
  ];

  return (
    <>
      <section className="bg-leaf text-white">
        <div className="mx-auto flex max-w-[1200px] flex-col gap-5 px-6 pb-28 pt-14 lg:px-10">
          <h1 className="text-[40px] text-white">Hello, {company}…</h1>
          <p className="text-[17.5px]">Your crunchy creations, all in one place.</p>
          <ButtonLink href="/portal/orders/new" variant="on-color" className="w-fit">
            Start a new order
          </ButtonLink>
        </div>
      </section>

      <div className="mx-auto -mt-16 flex max-w-[1200px] flex-col gap-10 px-6 pb-16 lg:px-10">
        <section aria-label="Your numbers" className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {tiles.map((t) => (
            <LeafCard key={t.label} tone="mint" className="flex flex-col gap-3 shadow-sm">
              <div className="flex items-center justify-between">
                <Snowflake className="size-8" />
                <span className="text-xs uppercase tracking-[1.3px]">{t.eyebrow}</span>
              </div>
              <span className="text-[15px]">{t.label}</span>
              <span className="font-display text-[30px] font-bold leading-none text-leaf-deep">{t.value}</span>
            </LeafCard>
          ))}
        </section>

        <section className="flex flex-col gap-4">
          <h2 className="text-[27px] text-leaf">Your Orders</h2>
          <LeafCard tone="white">
            <EmptyState title="No orders yet">
              When you place an order, you&apos;ll follow its artwork, production and dispatch here.
            </EmptyState>
          </LeafCard>
        </section>
      </div>
    </>
  );
}
