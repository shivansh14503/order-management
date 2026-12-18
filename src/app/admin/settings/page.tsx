import type { Metadata } from "next";
import { ComingSoon } from "@/components/admin/coming-soon";
import { requirePageRole } from "@/lib/auth";

export const metadata: Metadata = { title: "Settings" };

export default async function Page() {
  await requirePageRole("ADMIN");
  return <ComingSoon title="Settings">Company details, order number format, team users and roles, and terms text.</ComingSoon>;
}
