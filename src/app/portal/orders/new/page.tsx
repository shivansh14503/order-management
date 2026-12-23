import type { Metadata } from "next";
import { NewOrder } from "@/components/orders/new-order";
import { ButtonLink } from "@/components/ui/button";
import { LeafCard } from "@/components/ui/leaf-card";
import { requirePartner } from "@/lib/auth";
import { db } from "@/lib/db";
import { lacksFssai } from "@/lib/onboarding";
import { getPartnerSetup } from "@/lib/partner-setup";

export const metadata: Metadata = { title: "New Order" };

export default async function NewOrderPage() {
  const { customer } = await requirePartner();
  const [fssai, setup] = await Promise.all([
    db.customer.findUniqueOrThrow({ where: { id: customer.id }, select: { hasFssai: true, fssaiNumber: true } }),
    getPartnerSetup(),
  ]);
  const closed = lacksFssai(fssai) && setup.noFssai === "block";
  return (
    <div className="mx-auto flex max-w-[1200px] flex-col gap-6 px-[15px] py-10 md:px-[50px]">
      <h1 className="text-[27px] text-leaf">{customer.type === "BULK" ? "New Bulk Order" : "Create Your Order"}</h1>
      {closed ? (
        <LeafCard tone="pineapple" className="flex flex-col items-start gap-3">
          <h2 className="text-[21px] text-ocean">Add your FSSAI number first</h2>
          <p className="text-[15px]">It has to be printed on every pouch, so ordering opens as soon as you add it.</p>
          <ButtonLink href="/portal/profile#fssai">Add the number</ButtonLink>
        </LeafCard>
      ) : (
        <NewOrder customerId={customer.id} />
      )}
    </div>
  );
}
