import { NextResponse } from "next/server";
import { SESSION_COOKIE, createSessionToken, sessionCookieOptions, verifySessionToken } from "@/lib/auth";

// Two jobs at the edge:
// 1. Crew-only pages redirect to /login without a valid session.
// 2. Per-IP rate limiting on every API route: protects against abuse and
//    keeps database operations (billed per query) from being run up by a
//    hammering client. In-memory per edge isolate: a speed bump plus the
//    durable login limiter, not a hard guarantee.

const buckets = new Map(); // key -> { count, resetAt }
const WINDOW_MS = 60 * 1000;

// requests per minute per IP, by route prefix (first match wins)
const LIMITS = [
  ["/api/login", 15],
  ["/api/actions", 90],
  ["/api/upload", 30],
  ["/api/state", 40],
  ["/api/job", 120],
  ["/api/export", 10],
  ["/api", 120],
];

function rateLimit(ip, pathname) {
  const rule = LIMITS.find(([p]) => pathname.startsWith(p));
  if (!rule) return true;
  const key = `${ip}:${rule[0]}`;
  const now = Date.now();
  let b = buckets.get(key);
  if (!b || now > b.resetAt) {
    b = { count: 0, resetAt: now + WINDOW_MS };
    buckets.set(key, b);
    if (buckets.size > 5000) buckets.clear(); // bound memory
  }
  b.count += 1;
  return b.count <= rule[1];
}

const CREW_PAGES = ["/", "/settings", "/welcome"];

export async function proxy(request) {
  const { pathname } = request.nextUrl;
  const ip = (request.headers.get("x-forwarded-for") || "unknown").split(",")[0].trim();

  if (pathname.startsWith("/api/")) {
    if (!rateLimit(ip, pathname)) {
      return NextResponse.json({ error: "slow down" }, { status: 429 });
    }
    // Oversized payloads never reach a function invocation.
    const len = Number(request.headers.get("content-length") || 0);
    const cap = pathname.startsWith("/api/upload") ? 1024 * 1024 : 128 * 1024;
    if (len > cap) {
      return NextResponse.json({ error: "payload too large" }, { status: 413 });
    }
    return NextResponse.next();
  }

  if (CREW_PAGES.includes(pathname)) {
    const token = request.cookies.get(SESSION_COOKIE)?.value;
    const user = await verifySessionToken(token);
    if (user) {
      // Sliding session: every time the app is opened, hand back a fresh
      // cookie so the login window keeps moving forward. A crew member who
      // uses the app at all never gets logged out; the home-screen PWA
      // remembers them across launches.
      const res = NextResponse.next();
      res.cookies.set(SESSION_COOKIE, await createSessionToken(user), sessionCookieOptions());
      return res;
    }
    const url = new URL("/login", request.url);
    url.searchParams.set("from", pathname);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/", "/settings", "/welcome", "/api/:path*"],
};
