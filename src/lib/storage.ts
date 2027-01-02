import "server-only";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, stat, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  CopyObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { MAX_UPLOAD_BYTES } from "@/lib/limits";

/**
 * File storage for artwork and partner documents, with two drivers picked by STORAGE_DRIVER:
 *
 * - "local" (default): files on disk under UPLOAD_DIR. Fine for a dev machine
 *   or a single server, but Vercel's disk doesn't persist.
 * - "s3": any S3-compatible bucket (AWS S3, Cloudflare R2, Backblaze B2...).
 *   Browsers upload straight to the bucket with a short-lived signed URL, so
 *   big label files don't hit Vercel's ~4.5 MB request limit, and downloads
 *   redirect to a short-lived signed URL after the permission check.
 *
 * Keys look like "tmp/<userId>/<uuid>.png" (uploaded during the order wizard,
 * not yet attached), "artwork/<orderId>/<uuid>.png" or
 * "partner/<customerId>/<uuid>.pdf". The bucket stays private.
 */

const SIGNED_URL_SECONDS = 300;

export type FileKind = { mime: "image/png" | "image/jpeg" | "application/pdf"; ext: "png" | "jpg" | "pdf" };

const KINDS: FileKind[] = [
  { mime: "image/png", ext: "png" },
  { mime: "image/jpeg", ext: "jpg" },
  { mime: "application/pdf", ext: "pdf" },
];

/** Detect the real file type from its first bytes, not from its name. */
export function sniff(buf: Buffer): FileKind | null {
  if (buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return KINDS[0];
  }
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return KINDS[1];
  if (buf.length >= 5 && buf.subarray(0, 5).toString("latin1") === "%PDF-") return KINDS[2];
  return null;
}

export function kindForMime(mime: string): FileKind | null {
  return KINDS.find((k) => k.mime === mime) ?? null;
}

export function mimeForKey(key: string) {
  return key.endsWith(".png") ? "image/png" : key.endsWith(".jpg") ? "image/jpeg" : "application/pdf";
}

function checkKey(key: string) {
  if (!/^[a-z]+(\/[A-Za-z0-9_-]+)+\.(png|jpg|pdf)$/.test(key)) throw new Error("Bad file key");
  return key;
}

export function newKey(prefix: string, ext: string) {
  return checkKey(`${prefix}/${randomUUID()}.${ext}`);
}

// ---------------------------------------------------------------- drivers

interface Driver {
  /** True when browsers upload straight to the store with a signed URL. */
  direct: boolean;
  put(key: string, data: Buffer, mime: string): Promise<void>;
  read(key: string): Promise<Buffer>;
  /** The first bytes and the full size, to check a direct upload. */
  head(key: string, bytes: number): Promise<{ first: Buffer; size: number } | null>;
  move(from: string, to: string): Promise<void>;
  remove(key: string): Promise<void>;
  uploadUrl(key: string, mime: string): Promise<string>;
  downloadUrl(key: string): Promise<string | null>;
}

function localDriver(): Driver {
  const root = path.resolve(/*turbopackIgnore: true*/ process.env.UPLOAD_DIR || "./storage/uploads");
  const full = (key: string) => {
    const p = path.resolve(root, checkKey(key));
    if (!p.startsWith(root + path.sep)) throw new Error("Bad file key");
    return p;
  };
  return {
    direct: false,
    async put(key, data) {
      const p = full(key);
      await mkdir(path.dirname(p), { recursive: true });
      await writeFile(p, data);
    },
    read: (key) => readFile(full(key)),
    async head(key, bytes) {
      try {
        const data = await readFile(full(key));
        return { first: data.subarray(0, bytes), size: (await stat(full(key))).size };
      } catch {
        return null;
      }
    },
    async move(from, to) {
      const p = full(to);
      await mkdir(path.dirname(p), { recursive: true });
      await rename(full(from), p);
    },
    remove: (key) => unlink(full(key)).catch(() => undefined),
    async uploadUrl() {
      throw new Error("Local storage takes uploads through /api/uploads");
    },
    downloadUrl: async () => null,
  };
}

/** Reads the S3 settings. Missing values are reported by name only, never by value. */
export function s3Config() {
  const env = process.env;
  const missing = ["S3_BUCKET", "S3_ACCESS_KEY_ID", "S3_SECRET_ACCESS_KEY"].filter((k) => !env[k]);
  if (missing.length) throw new Error(`STORAGE_DRIVER=s3 needs ${missing.join(", ")}`);
  return {
    bucket: env.S3_BUCKET!,
    client: new S3Client({
      region: env.S3_REGION || "auto",
      endpoint: env.S3_ENDPOINT || undefined,
      forcePathStyle: env.S3_FORCE_PATH_STYLE === "true",
      // Newer AWS SDKs add a checksum of the (still empty) body to signed upload
      // links, which can make S3-compatible stores reject the real file.
      requestChecksumCalculation: "WHEN_REQUIRED",
      responseChecksumValidation: "WHEN_REQUIRED",
      credentials: { accessKeyId: env.S3_ACCESS_KEY_ID!, secretAccessKey: env.S3_SECRET_ACCESS_KEY! },
    }),
  };
}

function s3Driver(): Driver {
  const { bucket, client } = s3Config();
  return {
    direct: true,
    async put(key, data, mime) {
      await client.send(new PutObjectCommand({ Bucket: bucket, Key: checkKey(key), Body: data, ContentType: mime }));
    },
    async read(key) {
      const res = await client.send(new GetObjectCommand({ Bucket: bucket, Key: checkKey(key) }));
      return Buffer.from(await res.Body!.transformToByteArray());
    },
    async head(key, bytes) {
      try {
        const meta = await client.send(new HeadObjectCommand({ Bucket: bucket, Key: checkKey(key) }));
        const res = await client.send(new GetObjectCommand({ Bucket: bucket, Key: key, Range: `bytes=0-${bytes - 1}` }));
        return { first: Buffer.from(await res.Body!.transformToByteArray()), size: meta.ContentLength ?? 0 };
      } catch {
        return null;
      }
    },
    async move(from, to) {
      await client.send(
        new CopyObjectCommand({ Bucket: bucket, CopySource: `${bucket}/${checkKey(from)}`, Key: checkKey(to), ContentType: mimeForKey(to), MetadataDirective: "REPLACE" }),
      );
      await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: from }));
    },
    async remove(key) {
      await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: checkKey(key) })).catch(() => undefined);
    },
    uploadUrl: (key, mime) =>
      getSignedUrl(client, new PutObjectCommand({ Bucket: bucket, Key: checkKey(key), ContentType: mime }), { expiresIn: SIGNED_URL_SECONDS }),
    downloadUrl: (key) =>
      getSignedUrl(client, new GetObjectCommand({ Bucket: bucket, Key: checkKey(key), ResponseContentDisposition: "inline" }), {
        expiresIn: SIGNED_URL_SECONDS,
      }),
  };
}

let cached: Driver | null = null;
function driver(): Driver {
  if (!cached) cached = process.env.STORAGE_DRIVER === "s3" ? s3Driver() : localDriver();
  return cached;
}

// ---------------------------------------------------------------- public API

export function directUploads() {
  return driver().direct;
}

export async function saveFile(prefix: string, ext: string, data: Buffer): Promise<string> {
  const key = newKey(prefix, ext);
  await driver().put(key, data, mimeForKey(key));
  return key;
}

export function readStored(key: string): Promise<Buffer> {
  return driver().read(key);
}

/** A short-lived URL the browser can open, or null when files are served by the app itself. */
export function signedDownloadUrl(key: string) {
  return driver().downloadUrl(key);
}

/** Start a direct upload: a fresh key and a signed URL to PUT the file to. */
export async function startDirectUpload(prefix: string, kind: FileKind) {
  const key = newKey(prefix, kind.ext);
  return { key, url: await driver().uploadUrl(key, kind.mime), headers: { "Content-Type": kind.mime } };
}

/**
 * Check an uploaded file where it is stored: the bytes must really be the type
 * the key says and within the size limit. A bad file is deleted.
 */
export async function confirmUpload(key: string): Promise<{ ok: true; size: number; mime: FileKind["mime"] } | { ok: false; error: string }> {
  const d = driver();
  const found = await d.head(checkKey(key), 16);
  if (!found) return { ok: false, error: "The upload didn't arrive. Please try again." };
  const kind = sniff(found.first);
  if (!kind || kind.mime !== mimeForKey(key)) {
    await d.remove(key);
    return { ok: false, error: "That file can't be opened as a PDF, PNG or JPG. Save it again in one of these formats." };
  }
  if (found.size > MAX_UPLOAD_BYTES) {
    await d.remove(key);
    return { ok: false, error: "Files can be up to 20 MB" };
  }
  return { ok: true, size: found.size, mime: kind.mime };
}

/** Delete a stored file. A file that is already gone is fine. */
export function removeFile(key: string) {
  return driver().remove(key);
}

/** Move a file to a new prefix, keeping its name. Returns the new key. */
export async function moveFile(key: string, newPrefix: string): Promise<string> {
  const to = checkKey(`${newPrefix}/${key.split("/").pop()}`);
  await driver().move(checkKey(key), to);
  return to;
}
