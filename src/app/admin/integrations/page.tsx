import type { Metadata } from "next";
import { ComingSoon } from "@/components/admin/coming-soon";
import { requirePageRole } from "@/lib/auth";

export const metadata: Metadata = { title: "Integrations" };

export default async function Page() {
  await requirePageRole("ADMIN");
  return <ComingSoon title="Integrations">Email and WhatsApp providers, message templates, the delivery log and the Tally connection.</ComingSoon>;
}
