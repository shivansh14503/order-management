import type { Metadata } from "next";
import { ComingSoon } from "@/components/admin/coming-soon";

export const metadata: Metadata = { title: "Customers" };

export default function Page() {

  return <ComingSoon title="Customers">Partner companies, their brands, addresses, payment terms, special rates and logins.</ComingSoon>;
}
