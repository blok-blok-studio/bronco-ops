import { NextResponse } from "next/server";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/auth";
import { OPS, PUBLIC_OPS } from "@/lib/server/ops";

export const dynamic = "force-dynamic";

function requestOrigin(req) {
  if (process.env.PUBLIC_BASE_URL) return process.env.PUBLIC_BASE_URL.replace(/\/$/, "");
  const proto = req.headers.get("x-forwarded-proto") || "https";
  const host = req.headers.get("x-forwarded-host") || req.headers.get("host") || "localhost:3000";
  return `${proto}://${host}`;
}

export async function POST(req) {
  let body;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "bad request" }, { status: 400 });
  }
  const { action, args } = body || {};
  const op = OPS[action];
  if (!op) return NextResponse.json({ error: "unknown action" }, { status: 400 });

  if (!PUBLIC_OPS.has(action)) {
    const token = req.cookies.get(SESSION_COOKIE)?.value;
    if (!(await verifySessionToken(token))) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }
  }

  const toasts = [];
  try {
    const out = (await op(args || {}, { origin: requestOrigin(req) }, toasts)) || {};
    return NextResponse.json({ ok: true, result: out.result ?? null, toasts });
  } catch (e) {
    console.error(`action ${action} failed:`, e?.message);
    return NextResponse.json({ error: "action failed" }, { status: 500 });
  }
}
