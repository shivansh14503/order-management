import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { mimeForKey, readStored, signedDownloadUrl } from "@/lib/storage";

/** Serve an uploaded file to someone allowed to see it. */
export async function GET(_req: Request, ctx: RouteContext<"/api/files/[...key]">) {
  const user = await getCurrentUser();
  if (!user) return new NextResponse("Not found", { status: 404 });
  const key = (await ctx.params).key.join("/");

  let allowed = user.role !== "CUSTOMER";
  if (!allowed) {
    if (key.startsWith(`tmp/${user.id}/`)) allowed = true;
    else {
      const art = await db.artwork.findFirst({
        where: { fileKey: key, orderItem: { order: { customerId: user.customer!.id, isTest: false } } },
        select: { id: true },
      });
      allowed = art != null || (await db.customerDocument.count({ where: { fileKey: key, customerId: user.customer!.id } })) > 0;
    }
  }
  if (!allowed) return new NextResponse("Not found", { status: 404 });

  try {
    // Bucket storage: hand the browser a short-lived link instead of streaming
    // through the app (Vercel caps function responses at ~4.5 MB).
    const signed = await signedDownloadUrl(key);
    if (signed) return NextResponse.redirect(signed, { status: 302, headers: { "Cache-Control": "private, no-store" } });
    const data = await readStored(key);
    return new NextResponse(new Uint8Array(data), {
      headers: {
        "Content-Type": mimeForKey(key),
        "Cache-Control": "private, max-age=3600",
        "X-Content-Type-Options": "nosniff",
        "Content-Disposition": "inline",
      },
    });
  } catch {
    return new NextResponse("Not found", { status: 404 });
  }
}
