import type { Metadata } from "next";
import { ComingSoon } from "@/components/admin/coming-soon";

export const metadata: Metadata = { title: "Orders" };

export default function Page() {

  return <ComingSoon title="Orders">The order board, order detail, artwork review, payments and dispatch.</ComingSoon>;
}
