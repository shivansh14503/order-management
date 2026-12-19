import type { Metadata } from "next";
import { X } from "lucide-react";
import { removeAddress } from "@/app/admin/customers/actions";
import { AddressForm } from "@/components/customers/address-form";
import { Flash } from "@/components/ui/flash";
import { CardTitle, LeafCard } from "@/components/ui/leaf-card";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatPaise } from "@/lib/format";
import { whatsappLink } from "@/lib/links";

export const metadata: Metadata = { title: "Profile" };

export default async function ProfilePage({ searchParams }: PageProps<"/portal/profile">) {
  const [user, sp] = await Promise.all([getCurrentUser(), searchParams]);
  const c = await db.customer.findUniqueOrThrow({
    where: { id: user!.customer!.id },
    include: { addresses: { orderBy: { createdAt: "asc" } }, brands: { orderBy: { name: "asc" } }, paymentTerm: true },
  });

  return (
    <div className="mx-auto flex max-w-[1200px] flex-col gap-6 px-[15px] py-10 md:px-[50px]">
      <h1 className="text-[27px] text-leaf">Profile</h1>
      <Flash ok={sp.ok} error={sp.error} />
      <div className="grid gap-6 lg:grid-cols-2">
        <LeafCard tone="mint">
          <CardTitle>Company</CardTitle>
          <dl className="mt-3 grid grid-cols-[140px_1fr] gap-y-1 text-[15px]">
            <dt className="text-ink/70">Company</dt>
            <dd>{c.companyName}</dd>
            <dt className="text-ink/70">GSTIN</dt>
            <dd>{c.gstin ?? "Not given"}</dd>
            <dt className="text-ink/70">Alerts email</dt>
            <dd>{c.email ?? "Not given"}</dd>
            <dt className="text-ink/70">WhatsApp</dt>
            <dd>
              {c.phone ?? "Not given"}
              {c.phone ? (c.whatsappOptIn ? " (alerts on)" : " (alerts off)") : ""}
            </dd>
            <dt className="text-ink/70">Payment term</dt>
            <dd>{c.paymentTerm?.name ?? "Standard"}</dd>
            {c.creditLimitPaise != null ? (
              <>
                <dt className="text-ink/70">Credit limit</dt>
                <dd>{formatPaise(c.creditLimitPaise)}</dd>
              </>
            ) : null}
            <dt className="text-ink/70">Brands</dt>
            <dd>{c.brands.map((b) => b.name).join(", ") || "None yet"}</dd>
          </dl>
          <p className="mt-4 text-sm">
            To change these details,{" "}
            <a href={whatsappLink(`Hi, please update the details for ${c.companyName}.`)} target="_blank" rel="noreferrer" className="text-ocean underline">
              message us on WhatsApp
            </a>
            .
          </p>
        </LeafCard>
        <LeafCard tone="white">
          <CardTitle>Delivery addresses</CardTitle>
          <ul className="mt-3 flex flex-col gap-3">
            {c.addresses.map((a) => (
              <li key={a.id} className="leaf flex justify-between gap-3 bg-mint-soft p-4 text-sm">
                <span>
                  <b>{a.label}</b>
                  {a.isDefault ? <span className="ml-2 rounded-pill bg-mint px-2 text-xs">Default</span> : null}
                  <span className="block">
                    {a.line1}
                    {a.line2 ? `, ${a.line2}` : ""}, {a.city}, {a.state} {a.pincode}
                  </span>
                </span>
                <form action={removeAddress}>
                  <input type="hidden" name="id" value={a.id} />
                  <button type="submit" aria-label="Remove address" className="grid size-7 place-items-center rounded-full hover:bg-mint">
                    <X className="size-4" />
                  </button>
                </form>
              </li>
            ))}
          </ul>
          <AddressForm />
        </LeafCard>
      </div>
    </div>
  );
}
