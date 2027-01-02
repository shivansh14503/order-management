"use client";

import { uploadError } from "@/lib/validate";

export type UploadedFile = { key: string; name: string; mime: string; size: number };

const TYPES: Record<string, string> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", pdf: "application/pdf" };
export const UPLOAD_TYPES = "image/png,image/jpeg,application/pdf";

/** The file's type. Some computers leave it out, and then its name says it. */
const mimeOf = (file: File) => TYPES[(file.type ? file.type.split("/")[1] : (file.name.split(".").pop() ?? "")).toLowerCase()] ?? file.type;

async function post(url: string, body: BodyInit, json = false) {
  const res = await fetch(url, { method: "POST", body, headers: json ? { "Content-Type": "application/json" } : undefined });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? "Upload failed. Please try again.");
  return data;
}

/** A damaged picture uploads fine and then shows as nothing, so make sure it opens before it's sent. */
async function checkPicture(file: File) {
  if (!mimeOf(file).startsWith("image/")) return;
  const url = URL.createObjectURL(file);
  try {
    await new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = resolve;
      img.onerror = reject;
      img.src = url;
    });
  } catch {
    throw new Error("This picture can't be opened. Save it again as a PNG or JPG and upload that copy.");
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Upload straight to the bucket when the server uses one, else through the app. Throws a message to show. */
export async function uploadFile(file: File): Promise<UploadedFile> {
  const wrong = uploadError(file);
  if (wrong) throw new Error(wrong);
  await checkPicture(file);
  try {
    return await send(file);
  } catch (e) {
    // What fetch says when there is no connection means nothing to most people.
    throw e instanceof TypeError ? new Error("The upload didn’t get through. Check your internet connection and try again.") : e;
  }
}

async function send(file: File): Promise<UploadedFile> {
  const start = await post("/api/uploads/direct", JSON.stringify({ step: "start", mime: mimeOf(file), size: file.size }), true);
  if (start.direct) {
    const put = await fetch(start.url, { method: "PUT", body: file, headers: start.headers });
    if (!put.ok) throw new Error("Upload failed. Please try again.");
    return post("/api/uploads/direct", JSON.stringify({ step: "confirm", key: start.key, name: file.name }), true);
  }
  const body = new FormData();
  body.append("file", file);
  return post("/api/uploads", body);
}
