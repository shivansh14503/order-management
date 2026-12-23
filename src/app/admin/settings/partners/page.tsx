import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/ui/page-header";
import { requirePageRole } from "@/lib/auth";
import { emailIsOn } from "@/lib/integrations";
import { getPartnerSetup } from "@/lib/partner-setup";
import { PartnerSetupForm } from "./setup-form";

export const metadata: Metadata = { title: "Partner setup" };

export default async function PartnerSetupPage() {
  await requirePageRole("ADMIN");
  const [setup, emailOn] = await Promise.all([getPartnerSetup(), emailIsOn()]);
  return (
    <div className="flex flex-col gap-6">
      <Link href="/admin/settings" className="self-start text-sm text-ocean no-underline hover:underline">
        ← Settings
      </Link>
      <PageHeader title="Partner setup" subtitle="How partners join, and what they fill in." />
      <PartnerSetupForm initial={setup} emailOn={emailOn} />
    </div>
  );
}
