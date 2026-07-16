import { NextResponse } from "next/server";
import { handleUpload } from "@vercel/blob/client";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/auth";

export const dynamic = "force-dynamic";

// Direct-to-storage uploads (photos AND videos). The phone uploads straight
// to Vercel Blob with a short-lived token from this route, so there's no
// serverless body-size ceiling. Crew session required to get a token; blob
// URLs are unguessable. The client records the Media row after the upload
// completes.
export async function POST(req) {
  const user = await verifySessionToken(req.cookies.get(SESSION_COOKIE)?.value);
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    return NextResponse.json({ error: "storage not configured" }, { status: 503 });
  }
  const body = await req.json();
  try {
    const json = await handleUpload({
      body,
      request: req,
      onBeforeGenerateToken: async () => ({
        allowedContentTypes: [
          "image/jpeg",
          "image/png",
          "image/webp",
          "image/heic",
          "video/mp4",
          "video/quicktime",
          "video/webm",
          "application/pdf",
        ],
        maximumSizeInBytes: 500 * 1024 * 1024,
        addRandomSuffix: true,
      }),
    });
    return NextResponse.json(json);
  } catch (e) {
    return NextResponse.json({ error: e?.message || "upload failed" }, { status: 400 });
  }
}
