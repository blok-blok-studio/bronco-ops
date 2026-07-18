import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

// Unsubscribe target for both the email footer page and RFC 8058 one-click
// (Gmail/Yahoo POST here directly, form-encoded, no cookies). Token comes
// from the query string. Always answers 200 so the endpoint doesn't confirm
// which tokens exist.
export async function POST(req) {
  const token = new URL(req.url).searchParams.get("token") || "";
  if (token) {
    await prisma.newsletterEntry
      .updateMany({ where: { token, unsubscribedAt: null }, data: { unsubscribedAt: new Date() } })
      .catch(() => {});
  }
  return NextResponse.json({ ok: true });
}
