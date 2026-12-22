import type { Metadata } from "next";
import { NewOrder } from "@/components/orders/new-order";
import { getCurrentUser } from "@/lib/auth";

export const metadata: Metadata = { title: "New Order" };

export default async function NewOrderPage() {
  const customer = (await getCurrentUser())!.customer!;
  return (
    <div className="mx-auto flex max-w-[1200px] flex-col gap-6 px-[15px] py-10 md:px-[50px]">
      <h1 className="text-[27px] text-leaf">{customer.type === "BULK" ? "New Bulk Order" : "Create Your Order"}</h1>
      <NewOrder customerId={customer.id} />
    </div>
  );
}
