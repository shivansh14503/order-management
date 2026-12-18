import { EmptyState } from "@/components/ui/empty-state";
import { LeafCard } from "@/components/ui/leaf-card";
import { PageHeader } from "@/components/ui/page-header";

export function ComingSoon({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-8">
      <PageHeader title={title} />
      <LeafCard tone="white">
        <EmptyState title="Coming soon">{children}</EmptyState>
      </LeafCard>
    </div>
  );
}
