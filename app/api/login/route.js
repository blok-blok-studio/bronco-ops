import { NextResponse } from "next/server";
import {
  SESSION_COOKIE,
  createSessionToken,
  getPasscode,
  timingSafeEqualStr,
} from "@/lib/auth";

// In-memory rate limiting: per serverless instance, so it's a speed bump
// rather than a guarantee, but combined with the constant-time compare and
// lockout it makes online brute force impractical. Real per-user auth with a
// database-backed limiter arrives in Phase 1 (see PRODUCTION.md).
const attempts = new Map(); // ip -> { count, resetAt }
const MAX_ATTEMPTS = 5;
const WINDOW_MS = 15 * 60 * 1000;

function clientIp(req) {
  return (req.headers.get("x-forwarded-for") || "unknown").split(",")[0].trim();
}

export async function POST(req) {
  const ip = clientIp(req);
  const now = Date.now();
  const rec = attempts.get(ip);
  if (rec && now < rec.resetAt && rec.count >= MAX_ATTEMPTS) {
    return NextResponse.json({ ok: false }, { status: 429 });
  }

  let passcode = "";
  try {
    const body = await req.json();
    passcode = typeof body.passcode === "string" ? body.passcode.slice(0, 128) : "";
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  // Small fixed delay flattens response-time signal on failures.
  await new Promise((r) => setTimeout(r, 250));

  if (!timingSafeEqualStr(passcode, getPasscode())) {
    const cur = rec && now < rec.resetAt ? rec : { count: 0, resetAt: now + WINDOW_MS };
    cur.count += 1;
    attempts.set(ip, cur);
    return NextResponse.json({ ok: false }, { status: 401 });
  }

  attempts.delete(ip);
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, await createSessionToken(), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24 * 30,
    path: "/",
  });
  return res;
}
