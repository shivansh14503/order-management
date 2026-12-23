import { PortalHeader } from "@/components/portal/portal-header";
import { StoreFooter } from "@/components/site/store-footer";
import { WhatsAppButton } from "@/components/site/whatsapp-button";
import { requirePartner } from "@/lib/auth";

export default async function PortalLayout({ children }: LayoutProps<"/portal">) {
  const user = await requirePartner();

  return (
    <div className="flex min-h-screen flex-col bg-mint-soft">
      <PortalHeader user={user} />
      <main className="flex-1">{children}</main>
      <WhatsAppButton />
      <StoreFooter />
    </div>
  );
}
