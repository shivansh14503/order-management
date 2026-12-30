import { UserMenu } from "@/components/admin/user-menu";
import { Wordmark } from "@/components/brand/wordmark";
import { PortalNav } from "@/components/portal/portal-nav";
import type { PartnerUser } from "@/lib/auth";
import { portalNav } from "@/lib/nav";

/** The partner portal's header. The links show once their portal is open. */
export function PortalHeader({ user }: { user: PartnerUser }) {
  return (
    <header className="bg-mint">
      <div className="mx-auto flex min-h-[80px] max-w-[1200px] flex-wrap items-center justify-between gap-4 px-[15px] py-3 md:px-[50px]">
        <Wordmark href="/portal" tagline={false} badge={user.customer.type === "BULK" ? "Bulk" : "Partner"} />
        {user.customer.portalOpen ? <PortalNav items={portalNav} /> : null}
        <UserMenu name={user.customer.companyName || user.name} detail={user.name} />
      </div>
    </header>
  );
}
