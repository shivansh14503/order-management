import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { MAX_UPLOAD_BYTES, saveFile, sniff } from "@/lib/storage";

/** Upload an artwork file or a partner's document. Returns a temporary key that an order or a document can claim. */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Please log in again" }, { status: 401 });

  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "No file received" }, { status: 400 });
  if (file.size > MAX_UPLOAD_BYTES) return NextResponse.json({ error: "Files can be up to 20 MB" }, { status: 413 });

  const data = Buffer.from(await file.arrayBuffer());
  const kind = sniff(data);
  if (!kind) return NextResponse.json({ error: "Upload a PNG, JPG or PDF file" }, { status: 415 });

  const key = await saveFile(`tmp/${user.id}`, kind.ext, data);
  return NextResponse.json({ key, name: file.name.slice(0, 200), mime: kind.mime, size: file.size });
}
