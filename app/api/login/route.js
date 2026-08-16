import { NextResponse } from "next/server";
import { SESSION_COOKIE, createSessionToken, getPasscode, sessionCookieOptions, timingSafeEqualStr } from "@/lib/auth";
import { hashPassword, verifyPassword } from "@/lib/server/passwords";
import { prisma } from "@/lib/prisma";

// Per-user login. First-time flow: a user with no password yet proves crew
// membership with the shared crew passcode and sets a personal password in
// the same request. After that only their own password works.

const attempts = new Map(); // ip -> { count, resetAt }
const MAX_ATTEMPTS = 6;
const WINDOW_MS = 15 * 60 * 1000;

function clientIp(req) {
  return (req.headers.get("x-forwarded-for") || "unknown").split(",")[0].trim();
}

// The sign-in page renders one tile per crew member. Usernames and first
// names only — the same info the hardcoded login screen always shipped in its
// client bundle, now DB-driven so new techs appear without a deploy.
export async function GET() {
  const users = await prisma.user
    .findMany({ select: { username: true, name: true }, orderBy: { createdAt: "asc" } })
    .catch(() => []);
  return NextResponse.json({ users });
}

export async function POST(req) {
  const ip = clientIp(req);
  const now = Date.now();
  const rec = attempts.get(ip);
  if (rec && now < rec.resetAt && rec.count >= MAX_ATTEMPTS) {
    return NextResponse.json({ ok: false }, { status: 429 });
  }
  const fail = (status = 401, body = { ok: false }) => {
    const cur = rec && now < rec.resetAt ? rec : { count: 0, resetAt: now + WINDOW_MS };
    cur.count += 1;
    attempts.set(ip, cur);
    return NextResponse.json(body, { status });
  };

  let body;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
  const username = typeof body.username === "string" ? body.username.trim().toLowerCase().slice(0, 40) : "";
  const password = typeof body.password === "string" ? body.password.slice(0, 128) : "";
  const passcode = typeof body.passcode === "string" ? body.passcode.slice(0, 128) : "";

  await new Promise((r) => setTimeout(r, 250));

  const user = username
    ? await prisma.user.findUnique({ where: { username } }).catch(() => null)
    : null;
  if (!user) return fail();

  if (user.passwordHash) {
    if (!password || !verifyPassword(password, user.passwordHash)) return fail();
  } else {
    // First-time setup: needs the crew passcode plus a new personal password.
    if (!passcode) return fail(409, { ok: false, needsSetup: true });
    if (!timingSafeEqualStr(passcode, getPasscode())) return fail();
    if (password.length < 8) {
      return fail(422, { ok: false, needsSetup: true, error: "Password must be at least 8 characters." });
    }
    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: hashPassword(password) },
    });
  }

  attempts.delete(ip);
  const res = NextResponse.json({ ok: true, name: user.name, onboarded: user.onboarded });
  res.cookies.set(SESSION_COOKIE, await createSessionToken(user.username), sessionCookieOptions());
  return res;
}
