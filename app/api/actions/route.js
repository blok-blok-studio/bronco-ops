import { NextResponse } from "next/server";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/auth";
import { OPS, PUBLIC_OPS, TOKEN_KEYED_PUBLIC_OPS, bumpRev } from "@/lib/server/ops";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

// Signing evidence for the public quote/contract pages. A customer has no
// session, so app/api/actions writes no AuditLog row for them — the only
// record that a particular person signed is what the op stores on the job.
function signingContext(req) {
  const fwd = req.headers.get("x-forwarded-for") || "";
  return {
    ip: fwd.split(",")[0].trim() || null,
    userAgent: (req.headers.get("user-agent") || "").slice(0, 200) || null,
  };
}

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

  let user = null;
  if (!PUBLIC_OPS.has(action)) {
    const token = req.cookies.get(SESSION_COOKIE)?.value;
    user = await verifySessionToken(token);
    if (!user) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }
  }

  // Public callers address a job by its unguessable public token (that is all
  // shapePublicJob ever exposed to them). Resolve it to the real id before the
  // op runs, and reject an unknown token so ops never see a stray token as id.
  // Crew calls (user present) carry the real id and skip this.
  if (!user && TOKEN_KEYED_PUBLIC_OPS.has(action) && args?.id != null) {
    const j = await prisma.job.findUnique({
      where: { publicToken: String(args.id).slice(0, 64) },
      select: { id: true },
    });
    if (!j) return NextResponse.json({ error: "not found" }, { status: 404 });
    args.id = j.id;
  }

  const toasts = [];
  try {
    const out =
      (await op(args || {}, { origin: requestOrigin(req), user, signing: signingContext(req) }, toasts)) || {};
    // GPS pings are high-frequency and not board-visible: skip the rev bump
    // so idle dashboards stay on the 1-query fast path while a truck drives.
    if (action !== "updateLiveLocation") await bumpRev();
    if (user) {
      // Audit trail: who did what, when (timestamped server-side).
      prisma.auditLog
        .create({ data: { user, action, jobId: args?.id || out.result || null } })
        .catch(() => {});
    }
    return NextResponse.json({ ok: true, result: out.result ?? null, toasts });
  } catch (e) {
    console.error(`action ${action} failed:`, e?.message);
    return NextResponse.json({ error: "action failed" }, { status: 500 });
  }
}
