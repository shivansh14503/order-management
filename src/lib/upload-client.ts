"use client";

export type UploadedFile = { key: string; name: string; mime: string; size: number };

export const UPLOAD_TYPES = "image/png,image/jpeg,application/pdf";

async function post(url: string, body: BodyInit, json = false) {
  const res = await fetch(url, { method: "POST", body, headers: json ? { "Content-Type": "application/json" } : undefined });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? "Upload failed");
  return data;
}

/** Upload straight to the bucket when the server uses one, else through the app. Throws a message to show. */
export async function uploadFile(file: File): Promise<UploadedFile> {
  if (file.size > 20 * 1024 * 1024) throw new Error("Files can be up to 20 MB");
  const start = await post("/api/uploads/direct", JSON.stringify({ step: "start", mime: file.type, size: file.size }), true);
  if (start.direct) {
    const put = await fetch(start.url, { method: "PUT", body: file, headers: start.headers });
    if (!put.ok) throw new Error("Upload failed. Please try again.");
    return post("/api/uploads/direct", JSON.stringify({ step: "confirm", key: start.key, name: file.name }), true);
  }
  const body = new FormData();
  body.append("file", file);
  return post("/api/uploads", body);
}
