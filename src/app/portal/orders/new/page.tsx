import type { Metadata } from "next";
import { EmptyState } from "@/components/ui/empty-state";
import { LeafCard } from "@/components/ui/leaf-card";

export const metadata: Metadata = { title: "New Order" };

export default function Page() {
  return (
    <div className="mx-auto flex max-w-[1200px] flex-col gap-6 px-6 py-12 lg:px-10">
      <h1 className="text-[32px] text-leaf">New Order</h1>
      <LeafCard tone="white">
        <EmptyState title="Coming soon">Pick a fruit and pouch, upload your label, see it on the pouch and get an exact price. Ordering opens soon.</EmptyState>
      </LeafCard>
    </div>
  );
}
