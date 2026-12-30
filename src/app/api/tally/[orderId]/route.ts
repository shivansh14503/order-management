import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { DEFAULT_TALLY, tallyXml, type TallyConfig } from "@/lib/tally";

/** Download an order's Sales and Receipt vouchers as TallyPrime import XML. */
export async function GET(_req: Request, ctx: RouteContext<"/api/tally/[orderId]">) {
  const user = await getCurrentUser();
  if (!user || user.role === "CUSTOMER") return new NextResponse("Not found", { status: 404 });
  const { orderId } = await ctx.params;
  const order = await db.order.findUnique({ where: { id: orderId }, include: { customer: true, items: true, payments: true, dispatch: true } });
  if (!order) return new NextResponse("Not found", { status: 404 });

  const [settings, integration] = await Promise.all([getSettings(), db.integration.findUnique({ where: { kind: "TALLY" } })]);
  const cfg: TallyConfig = { ...DEFAULT_TALLY, ...((integration?.settings as Partial<TallyConfig>) ?? {}) };
  const shipTo = (order.shipTo ?? {}) as { state?: string };
  const xml = tallyXml(
    {
      number: order.number,
      date: order.dispatch?.dispatchedAt ?? order.placedAt,
      partyLedger: order.customer.companyName,
      partyState: shipTo.state ?? settings.state,
      sellerState: settings.state,
      items: order.items,
      payments: order.payments.map((p) => ({ amountPaise: p.amountPaise, date: p.receivedAt, reference: p.reference, method: p.method })),
    },
    cfg,
  );
  return new NextResponse(xml, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Content-Disposition": `attachment; filename="${order.number}-tally.xml"`,
    },
  });
}
