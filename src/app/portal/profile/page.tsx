import type { Metadata } from "next";
import { EmptyState } from "@/components/ui/empty-state";
import { LeafCard } from "@/components/ui/leaf-card";

export const metadata: Metadata = { title: "Profile" };

export default function Page() {
  return (
    <div className="mx-auto flex max-w-[1200px] flex-col gap-6 px-6 py-12 lg:px-10">
      <h1 className="text-[32px] text-leaf">Profile</h1>
      <LeafCard tone="white">
        <EmptyState title="Coming soon">Your company details, GSTIN, addresses and alert contacts will live here.</EmptyState>
      </LeafCard>
    </div>
  );
}
