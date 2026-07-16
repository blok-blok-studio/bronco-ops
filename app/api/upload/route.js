import { NextResponse } from "next/server";
import { put } from "@vercel/blob";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/auth";

export const dynamic = "force-dynamic";

// Job photo upload (crew only). The client downscales to a small JPEG before
// sending; stored blobs get unguessable public URLs, the same capability
// model as job links.
export async function POST(req) {
  const user = await verifySessionToken(req.cookies.get(SESSION_COOKIE)?.value);
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    return NextResponse.json({ error: "storage not configured" }, { status: 503 });
  }
  const type = req.headers.get("content-type") || "";
  if (!type.startsWith("image/")) {
    return NextResponse.json({ error: "images only" }, { status: 415 });
  }
  const body = await req.arrayBuffer();
  if (body.byteLength > 4 * 1024 * 1024) {
    return NextResponse.json({ error: "too large" }, { status: 413 });
  }
  const ext = type.includes("png") ? "png" : "jpg";
  const blob = await put(`job-photos/${Date.now()}.${ext}`, body, {
    access: "public",
    contentType: type,
    addRandomSuffix: true,
  });
  return NextResponse.json({ url: blob.url });
}
