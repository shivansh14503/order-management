import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { confirmUpload, directUploads, kindForMime, startDirectUpload } from "@/lib/storage";
import { uploadError } from "@/lib/validate";

const Body = z.discriminatedUnion("step", [
  z.object({ step: z.literal("start"), mime: z.string(), size: z.number().int().min(0) }),
  z.object({ step: z.literal("confirm"), key: z.string(), name: z.string() }),
]);

/**
 * Direct-to-bucket uploads (STORAGE_DRIVER=s3). "start" returns a signed PUT URL;
 * the browser uploads there, then "confirm" checks the real bytes.
 * With local storage this answers { direct: false } and the browser posts to /api/uploads.
 */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Please log in again" }, { status: 401 });
  if (!directUploads()) return NextResponse.json({ direct: false });

  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  const body = parsed.data;

  if (body.step === "start") {
    const kind = kindForMime(body.mime);
    const wrong = uploadError({ name: "", type: body.mime, size: body.size });
    if (!kind || wrong) return NextResponse.json({ error: wrong ?? "Use a PDF, PNG or JPG file" }, { status: 400 });
    return NextResponse.json({ direct: true, ...(await startDirectUpload(`tmp/${user.id}`, kind)) });
  }

  if (!body.key.startsWith(`tmp/${user.id}/`)) return NextResponse.json({ error: "Please upload the file again" }, { status: 403 });
  const res = await confirmUpload(body.key);
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: 415 });
  return NextResponse.json({ key: body.key, name: body.name.slice(0, 200), mime: res.mime, size: res.size });
}
