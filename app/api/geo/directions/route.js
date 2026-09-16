import { NextResponse } from "next/server";
import { roadRoute } from "@/lib/server/geo";

// Road-following polyline and ETA for the customer's live tracking page.
//
// Public because /track is public — the job's unguessable token is the
// capability, and this route exposes nothing about the job either way: it
// takes two coordinate pairs and returns a line between them.

export const dynamic = "force-dynamic";

const attempts = new Map(); // ip -> { count, resetAt }
// A tracking page reroutes only when the truck has moved a meaningful
// distance, so a genuine viewer makes a handful of calls per job.
const MAX_PER_WINDOW = 120;
const WINDOW_MS = 10 * 60 * 1000;

function clientIp(req) {
  return (req.headers.get("x-forwarded-for") || "unknown").split(",")[0].trim();
}

function rateLimited(ip) {
  const now = Date.now();
  const rec = attempts.get(ip);
  if (!rec || now >= rec.resetAt) {
    attempts.set(ip, { count: 1, resetAt: now + WINDOW_MS });
    return false;
  }
  rec.count += 1;
  return rec.count > MAX_PER_WINDOW;
}

const pair = (v) =>
  Array.isArray(v) &&
  v.length === 2 &&
  v.every((n) => typeof n === "number" && Number.isFinite(n)) &&
  Math.abs(v[0]) <= 90 &&
  Math.abs(v[1]) <= 180;

export async function POST(req) {
  if (rateLimited(clientIp(req))) {
    return NextResponse.json({ route: null }, { status: 429 });
  }

  let body;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ route: null }, { status: 400 });
  }

  if (!pair(body.from) || !pair(body.to)) {
    return NextResponse.json({ route: null }, { status: 400 });
  }

  // null means the router was unreachable. The map falls back to its own
  // synthetic route, so this is a 200 with no payload rather than an error.
  const route = await roadRoute(body.from, body.to);
  return NextResponse.json({ route });
}
