import { prisma } from "@/lib/prisma";
import { estimateDurations } from "@/lib/geo";

// Server-side geocoding and routing.
//
// Both upstreams are free community services with usage policies rather than
// contracts, so the job here is to lean on them as little as possible and to
// never let one being down break a customer-facing page:
//
//   Nominatim  requires a User-Agent identifying the app and returns 403
//              without one, and asks for at most 1 request/second. Calling it
//              from the browser (as this app used to) sent the visitor's own
//              User-Agent and could not be cached or throttled.
//   OSRM       router.project-osrm.org is explicitly a demo server. No SLA.
//              Treat every call as optional.
//
// Everything is cached, every call has a timeout, and every function degrades
// to a usable answer instead of throwing.

const UA = "BroncoOps/1.0 (+https://ops.broncoplumbingdfw.com)";
const TIMEOUT_MS = 6000;

// An address that resolved once will resolve the same way forever, so hits are
// kept indefinitely. A miss is kept briefly: a typo corrected upstream, or a
// new-build street that OSM has since imported, should get another chance.
const HIT_TTL_MS = 0;
const MISS_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const CACHE_KEY = "geocodeCache";
const MAX_CACHE_ENTRIES = 2000;

async function fetchJson(url, { timeoutMs = TIMEOUT_MS } = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: { Accept: "application/json", "User-Agent": UA },
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    // Abort, DNS failure, upstream 5xx, malformed JSON — all the same to the
    // caller, which has a fallback either way.
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function normalizeQuery(address, city) {
  return `${address || ""}|${city || ""}`.toLowerCase().replace(/\s+/g, " ").trim();
}

async function readCache() {
  const row = await prisma.setting.findUnique({ where: { key: CACHE_KEY } }).catch(() => null);
  return row && typeof row.value === "object" && row.value ? row.value : {};
}

// Read-modify-write on one JSON blob, matching how smsOptOuts and aiSeenCalls
// are stored. It is racy under concurrent writes, but the only consequence of
// a lost write is geocoding the same address twice, so it is not worth a
// table and a migration against the live database.
async function writeCache(cache) {
  let entries = Object.entries(cache);
  if (entries.length > MAX_CACHE_ENTRIES) {
    entries = entries
      .sort((a, b) => (b[1]?.at || 0) - (a[1]?.at || 0))
      .slice(0, MAX_CACHE_ENTRIES);
  }
  const value = Object.fromEntries(entries);
  await prisma.setting
    .upsert({ where: { key: CACHE_KEY }, create: { key: CACHE_KEY, value }, update: { value } })
    .catch(() => {});
}

function cacheIsFresh(entry) {
  if (!entry) return false;
  const ttl = entry.v ? HIT_TTL_MS : MISS_TTL_MS;
  if (ttl === 0) return true;
  return Date.now() - (entry.at || 0) < ttl;
}

/**
 * Address -> [lat, lng], or null when it cannot be resolved.
 *
 * Tries progressively looser forms so a missing or wrong house number still
 * lands in the right neighbourhood, which is enough to put the pin on the map
 * and to order the day's stops.
 */
export async function geocode(address, city) {
  const key = normalizeQuery(address, city);
  if (!key.replace("|", "")) return null;

  const cache = await readCache();
  const hit = cache[key];
  if (cacheIsFresh(hit)) return hit.v;

  const tries = [
    `${address}, ${city}, TX, USA`,
    `${String(address || "").replace(/^\d+\s*/, "")}, ${city}, TX, USA`,
    `${city}, TX, USA`,
  ];

  let found = null;
  for (const q of tries) {
    if (!q.replace(/[\s,]/g, "").replace("TXUSA", "")) continue;
    const data = await fetchJson(
      `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=us&q=${encodeURIComponent(q)}`
    );
    if (data?.[0]?.lat) {
      found = [Number(data[0].lat), Number(data[0].lon)];
      break;
    }
  }

  cache[key] = { v: found, at: Date.now() };
  await writeCache(cache);
  return found;
}

/**
 * Road-following route between two points.
 *
 * Returns { coords, durationSec, distanceM } when OSRM answers, otherwise
 * null — the caller draws its own synthetic route instead. Never throws.
 */
export async function roadRoute(from, to) {
  if (!Array.isArray(from) || !Array.isArray(to)) return null;
  const data = await fetchJson(
    `https://router.project-osrm.org/route/v1/driving/${from[1]},${from[0]};${to[1]},${to[0]}?overview=full&geometries=geojson&steps=false`
  );
  const r = data?.routes?.[0];
  if (!r?.geometry?.coordinates?.length) return null;
  return {
    coords: r.geometry.coordinates.map(([lng, lat]) => [lat, lng]),
    durationSec: r.duration,
    distanceM: r.distance,
  };
}

/**
 * Pairwise drive-time matrix for a list of [lat, lng] points.
 *
 * Falls back to straight-line distance over an assumed average speed when
 * OSRM is unavailable. The absolute numbers are then wrong, but they are
 * wrong consistently, so the *ordering* the optimizer derives from them still
 * holds — which is the only thing the caller uses them for.
 */
export async function driveMatrix(coords) {
  const path = coords.map((c) => `${c[1]},${c[0]}`).join(";");
  const data = await fetchJson(
    `https://router.project-osrm.org/table/v1/driving/${path}?annotations=duration`
  );
  if (Array.isArray(data?.durations) && data.durations.length === coords.length) {
    return { durations: data.durations, estimated: false };
  }
  return { durations: estimateDurations(coords), estimated: true };
}
