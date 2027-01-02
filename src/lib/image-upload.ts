import "server-only";
import sharp from "sharp";
import { db } from "@/lib/db";
import { photoError } from "@/lib/validate";

type Photo = { data: Uint8Array<ArrayBuffer>; mime: string };

/** Reads an upload (JPEG, PNG or WebP up to 4 MB) and returns it re-encoded, ready to store, or an error message. */
export async function preparePhoto(file: File, shape: "square" | "pouch"): Promise<Photo | { error: string }> {
  const wrong = photoError(file);
  if (wrong) return { error: wrong };
  try {
    const input = Buffer.from(await file.arrayBuffer());
    const meta = await sharp(input).metadata();
    if (!meta.format || !["jpeg", "png", "webp"].includes(meta.format)) return { error: "Use a JPG, PNG or WebP photo" };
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

/** Stores a product's photo. */
export async function saveProductImage(productId: string, img: Photo) {
  await db.$transaction([
    db.productImage.upsert({ where: { productId }, update: img, create: { productId, ...img } }),
    db.product.update({ where: { id: productId }, data: { imageUpdatedAt: new Date() } }),
  ]);
}

export type PouchSide = "front" | "back";

/** Stores the photo of one side of a pouch. */
export async function savePouchImage(pouchId: string, side: PouchSide, img: Photo) {
  if (side === "back") {
    await db.$transaction([
      db.pouchBackImage.upsert({ where: { pouchId }, update: img, create: { pouchId, ...img } }),
      db.pouch.update({ where: { id: pouchId }, data: { backImageUpdatedAt: new Date() } }),
    ]);
    return;
  }
  await db.$transaction([
    db.pouchImage.upsert({ where: { pouchId }, update: img, create: { pouchId, ...img } }),
    db.pouch.update({ where: { id: pouchId }, data: { imageUpdatedAt: new Date() } }),
  ]);
}

export async function removePouchImage(pouchId: string, side: PouchSide) {
  if (side === "back") {
    await db.$transaction([db.pouchBackImage.deleteMany({ where: { pouchId } }), db.pouch.update({ where: { id: pouchId }, data: { backImageUpdatedAt: null } })]);
    return;
  }
  await db.$transaction([db.pouchImage.deleteMany({ where: { pouchId } }), db.pouch.update({ where: { id: pouchId }, data: { imageUpdatedAt: null } })]);
}
