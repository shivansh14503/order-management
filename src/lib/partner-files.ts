import "server-only";
import { z } from "zod";
import { db } from "@/lib/db";
import { MAX_UPLOAD_BYTES } from "@/lib/limits";
import { EXTRA_FILE } from "@/lib/onboarding";
import { mimeForKey, moveFile, removeFile } from "@/lib/storage";

/** What /api/uploads hands the browser, sent back when the file is attached. */
export const UploadedFileInput = z.object({ key: z.string().max(200), name: z.string().max(200), size: z.number().int().min(0).max(MAX_UPLOAD_BYTES) });

/** Claims an uploaded file for a partner. It replaces the file they had for that kind, if any. */
export async function attachFile({
  customerId,
  userId,
  kind,
  label,
  file,
}: {
  customerId: string;
  userId: string;
  kind: string;
  label: string;
  file: z.output<typeof UploadedFileInput>;
}): Promise<{ error: string } | undefined> {
  // Only a file this person uploaded themselves.
  if (!file.key.startsWith(`tmp/${userId}/`)) return { error: "Please choose the file again" };
  let fileKey: string;
  try {
    fileKey = await moveFile(file.key, `partner/${customerId}`);
  } catch {
    return { error: "The upload didn't arrive. Please choose the file again." };
  }
  const before = kind === EXTRA_FILE ? [] : await db.customerDocument.findMany({ where: { customerId, kind } });
  await db.customerDocument.create({
    data: { customerId, kind, label, fileKey, fileName: file.name || "file", mimeType: mimeForKey(fileKey), sizeBytes: file.size, uploadedById: userId },
  });
  await dropFiles(before);
}

/** Deletes documents and their stored files. */
export async function dropFiles(files: { id: string; fileKey: string }[]) {
  if (!files.length) return;
  await db.customerDocument.deleteMany({ where: { id: { in: files.map((f) => f.id) } } });
  await Promise.all(files.map((f) => removeFile(f.fileKey)));
}
