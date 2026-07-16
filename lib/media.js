"use client";

// Shared client-side media upload: images get downscaled, videos go up as-is,
// everything lands in Vercel Blob via direct upload and gets recorded in the
// media library.

import { upload } from "@vercel/blob/client";
import { recordMedia } from "./actions";

async function shrinkImage(file) {
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext("2d").drawImage(bmp, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((r) => canvas.toBlob(r, "image/jpeg", 0.82));
    return blob || file;
  } catch {
    return file; // HEIC etc. that the browser can't decode: upload original
  }
}

// Returns { url, type } or throws.
export async function uploadMedia(file, { jobId = null, note = null } = {}) {
  const isVideo = file.type.startsWith("video/");
  const isPdf = file.type === "application/pdf";
  const payload = isVideo || isPdf ? file : await shrinkImage(file);
  const name = isVideo ? file.name || "video.mp4" : isPdf ? file.name || "document.pdf" : "photo.jpg";
  const blob = await upload(`media/${name}`, payload, {
    access: "public",
    handleUploadUrl: "/api/upload",
    contentType: isVideo || isPdf ? file.type : "image/jpeg",
  });
  const type = isVideo ? "video" : isPdf ? "document" : "image";
  await recordMedia({ url: blob.url, type, jobId, note });
  return { url: blob.url, type };
}
