import { NextResponse } from "next/server";
import { geocode } from "@/lib/server/geo";

// Turns an address into map coordinates for the new-job form and the public
// booking page.
//
// This runs server-side rather than in the browser so that the upstream sees
// one identified caller it can rate-limit and cache behind, instead of every
// visitor's browser hitting it directly. Public by necessity — /book has no
// session — so it carries its own limiter.

export const dynamic = "force-dynamic";

const attempts = new Map(); // ip -> { count, resetAt }
const MAX_PER_WINDOW = 30;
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

export async function POST(req) {
  if (rateLimited(clientIp(req))) {
    return NextResponse.json({ coords: null }, { status: 429 });
  }

  let body;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ coords: null }, { status: 400 });
  }

  const address = typeof body.address === "string" ? body.address.slice(0, 200) : "";
  const city = typeof body.city === "string" ? body.city.slice(0, 80) : "";
  if (!address && !city) return NextResponse.json({ coords: null });

  // geocode never throws; an unresolvable address is a null, not an error, and
  // the form saves the job without a pin rather than blocking the booking.
  const coords = await geocode(address, city);
  return NextResponse.json({ coords });
}
