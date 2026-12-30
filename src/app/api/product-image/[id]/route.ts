import { NextResponse } from "next/server";
import { db } from "@/lib/db";

/** A product's photo. Not private: the same photos are on snobite.in. */
export async function GET(_req: Request, ctx: RouteContext<"/api/product-image/[id]">) {
  const { id } = await ctx.params;
  const img = await db.productImage.findUnique({ where: { productId: id } });
  if (!img) return new NextResponse("Not found", { status: 404 });
  return new NextResponse(new Uint8Array(img.data), {
    headers: {
      "Content-Type": img.mime,
      // URLs carry ?v=<upload time>, so a new upload gets a new URL.
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
