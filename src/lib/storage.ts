import "server-only";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";

/**
 * File storage for artwork. Local disk for now (UPLOAD_DIR). Swap this module
 * for S3 / R2 before going live on Vercel, whose disk doesn't persist.
 *
 * Keys look like "tmp/<userId>/<uuid>.png" (uploaded during the order wizard,
 * not yet attached) or "artwork/<orderId>/<uuid>.png".
 */
const ROOT = path.resolve(process.env.UPLOAD_DIR || "./storage/uploads");

export const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;

export type FileKind = { mime: "image/png" | "image/jpeg" | "application/pdf"; ext: "png" | "jpg" | "pdf" };

/** Detect the real file type from its first bytes, not from its name. */
export function sniff(buf: Buffer): FileKind | null {
  if (buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return { mime: "image/png", ext: "png" };
  }
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { mime: "image/jpeg", ext: "jpg" };
  if (buf.length >= 5 && buf.subarray(0, 5).toString("latin1") === "%PDF-") return { mime: "application/pdf", ext: "pdf" };
  return null;
}

function resolveKey(key: string) {
  if (!/^[a-z]+(\/[A-Za-z0-9_-]+)+\.(png|jpg|pdf)$/.test(key)) throw new Error("Bad file key");
  const full = path.resolve(ROOT, key);
  if (!full.startsWith(ROOT + path.sep)) throw new Error("Bad file key");
  return full;
}

export async function saveFile(prefix: string, ext: string, data: Buffer): Promise<string> {
  const key = `${prefix}/${randomUUID()}.${ext}`;
  const full = resolveKey(key);
  await mkdir(path.dirname(full), { recursive: true });
  await writeFile(full, data);
  return key;
}

export async function readStored(key: string): Promise<Buffer> {
  return readFile(resolveKey(key));
}

/** Move a file to a new prefix, keeping its name. Returns the new key. */
export async function moveFile(key: string, newPrefix: string): Promise<string> {
  const name = key.split("/").pop()!;
  const newKey = `${newPrefix}/${name}`;
  const to = resolveKey(newKey);
  await mkdir(path.dirname(to), { recursive: true });
  await rename(resolveKey(key), to);
  return newKey;
}

export function mimeForKey(key: string) {
  return key.endsWith(".png") ? "image/png" : key.endsWith(".jpg") ? "image/jpeg" : "application/pdf";
}
