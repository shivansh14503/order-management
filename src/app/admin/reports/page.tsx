import type { Metadata } from "next";
import { ComingSoon } from "@/components/admin/coming-soon";

export const metadata: Metadata = { title: "Reports" };

export default function Page() {

  return <ComingSoon title="Reports">Sales by partner, product and pouch, pending production and payments, and material needs.</ComingSoon>;
}
