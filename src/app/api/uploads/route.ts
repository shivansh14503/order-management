import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { saveFile, sniff } from "@/lib/storage";
import { uploadError } from "@/lib/validate";

/** The name or type said PDF, PNG or JPG, but the file itself isn't one. */
const NOT_REALLY = "That file can't be opened as a PDF, PNG or JPG. Save it again in one of these formats.";

/** Upload an artwork file or a partner's document. Returns a temporary key that an order or a document can claim. */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Please log in again" }, { status: 401 });

  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "No file received" }, { status: 400 });
  const wrong = uploadError(file);
  if (wrong) return NextResponse.json({ error: wrong }, { status: 400 });

  const data = Buffer.from(await file.arrayBuffer());
  const kind = sniff(data);
  if (!kind) return NextResponse.json({ error: NOT_REALLY }, { status: 415 });

  const key = await saveFile(`tmp/${user.id}`, kind.ext, data);
  return NextResponse.json({ key, name: file.name.slice(0, 200), mime: kind.mime, size: file.size });
}
