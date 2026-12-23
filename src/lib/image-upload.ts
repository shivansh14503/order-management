import "server-only";
import sharp from "sharp";
import { db } from "@/lib/db";

export const MAX_IMAGE_BYTES = 4 * 1024 * 1024;

type Prepared = { data: Uint8Array<ArrayBuffer>; mime: string } | { error: string };

/** Reads an upload (JPEG, PNG or WebP up to 4 MB) and returns it re-encoded, or an error message. */
async function prepare(file: File, shape: "square" | "pouch"): Promise<Prepared> {
  if (file.size > MAX_IMAGE_BYTES) return { error: "The photo must be 4 MB or smaller" };
  try {
    const input = Buffer.from(await file.arrayBuffer());
    const meta = await sharp(input).metadata();
    if (!meta.format || !["jpeg", "png", "webp"].includes(meta.format)) return { error: "The photo must be a JPG, PNG or WebP image" };
    const img = sharp(input).rotate();
    if (shape === "square") {
      // Product photos: 800 × 800 cropped from the centre, so every tile matches.
      const data = await img.resize(800, 800, { fit: "cover" }).flatten({ background: "#ffffff" }).jpeg({ quality: 82, progressive: true }).toBuffer();
      return { data: new Uint8Array(data), mime: "image/jpeg" };
    }
    // Pouch photos keep their shape (and a transparent background, if any).
    const fitted = img.resize(1200, 1200, { fit: "inside", withoutEnlargement: true });
    if (meta.hasAlpha) return { data: new Uint8Array(await fitted.png({ compressionLevel: 9 }).toBuffer()), mime: "image/png" };
    return { data: new Uint8Array(await fitted.jpeg({ quality: 85, progressive: true }).toBuffer()), mime: "image/jpeg" };
  } catch {
    return { error: "That file isn't an image we can read. Use a JPG, PNG or WebP." };
  }
}

/** Stores a product's photo. Returns an error message, or null when saved. */
export async function saveProductImage(productId: string, file: File): Promise<string | null> {
  const img = await prepare(file, "square");
  if ("error" in img) return img.error;
  await db.$transaction([
    db.productImage.upsert({ where: { productId }, update: img, create: { productId, ...img } }),
    db.product.update({ where: { id: productId }, data: { imageUpdatedAt: new Date() } }),
  ]);
  return null;
}

export type PouchSide = "front" | "back";

/** Stores the photo of one side of a pouch. Returns an error message, or null when saved. */
export async function savePouchImage(pouchId: string, side: PouchSide, file: File): Promise<string | null> {
  const img = await prepare(file, "pouch");
  if ("error" in img) return img.error;
  if (side === "back") {
    await db.$transaction([
      db.pouchBackImage.upsert({ where: { pouchId }, update: img, create: { pouchId, ...img } }),
      db.pouch.update({ where: { id: pouchId }, data: { backImageUpdatedAt: new Date() } }),
    ]);
    return null;
  }
  await db.$transaction([
    db.pouchImage.upsert({ where: { pouchId }, update: img, create: { pouchId, ...img } }),
    db.pouch.update({ where: { id: pouchId }, data: { imageUpdatedAt: new Date() } }),
  ]);
  return null;
}

export async function removePouchImage(pouchId: string, side: PouchSide) {
  if (side === "back") {
    await db.$transaction([db.pouchBackImage.deleteMany({ where: { pouchId } }), db.pouch.update({ where: { id: pouchId }, data: { backImageUpdatedAt: null } })]);
    return;
  }
  await db.$transaction([db.pouchImage.deleteMany({ where: { pouchId } }), db.pouch.update({ where: { id: pouchId }, data: { imageUpdatedAt: null } })]);
}
