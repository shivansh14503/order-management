import { UserMenu } from "@/components/admin/user-menu";
import { Wordmark } from "@/components/brand/wordmark";
import { PortalNav } from "@/components/portal/portal-nav";
import { StoreFooter } from "@/components/site/store-footer";
import { WhatsAppButton } from "@/components/site/whatsapp-button";
import { requireArea } from "@/lib/auth";
import { portalNav } from "@/lib/nav";

export default async function PortalLayout({ children }: LayoutProps<"/portal">) {
  const user = await requireArea("portal");

  return (
    <div className="flex min-h-screen flex-col bg-mint-soft">
      <header className="bg-mint">
        <div className="mx-auto flex min-h-[80px] max-w-[1200px] flex-wrap items-center justify-between gap-4 px-[15px] py-3 md:px-[50px]">
          <Wordmark href="/portal" tagline={false} badge={user.customer?.type === "BULK" ? "Bulk" : "Partner"} />
          <PortalNav items={portalNav} />
          <UserMenu name={user.customer?.companyName ?? user.name} detail={user.name} />
        </div>
      </header>
      <main className="flex-1">{children}</main>
      <WhatsAppButton />
      <StoreFooter />
    </div>
  );
}
