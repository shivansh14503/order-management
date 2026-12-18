import type { Metadata } from "next";
import { ComingSoon } from "@/components/admin/coming-soon";
import { requirePageRole } from "@/lib/auth";

export const metadata: Metadata = { title: "Masters" };

export default async function Page() {
  await requirePageRole("ADMIN");
  return <ComingSoon title="Masters">Products and rates per kg, pouches, fill weights, label and shipping rates, and payment terms.</ComingSoon>;
}
