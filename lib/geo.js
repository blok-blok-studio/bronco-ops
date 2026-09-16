// Bronco Plumbing shop, Blue Mound, TX
export const SHOP = [32.854, -97.339];

// Meters between two [lat, lng] points.
export function haversineM(a, b) {
  const R = 6371000;
  const dLat = ((b[0] - a[0]) * Math.PI) / 180;
  const dLng = ((b[1] - a[1]) * Math.PI) / 180;
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a[0] * Math.PI) / 180) * Math.cos((b[0] * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

// Typical DFW surface-street average once lights and turns are counted, and
// the usual penalty for a straight line versus the road that actually gets
// there. Only used when the routing service is unreachable.
export const FALLBACK_SPEED_MS = 13.4; // ~30 mph
export const ROAD_FACTOR = 1.35;

// Pairwise drive-time estimates, in seconds, derived from straight-line
// distance. A stand-in for a real routing matrix: the absolute numbers are
// too low around obstacles like a lake or a highway with few crossings, but
// they are wrong in the same direction for every pair, so an ordering derived
// from them still broadly holds.
export function estimateDurations(coords) {
  return coords.map((a) =>
    coords.map((b) => (haversineM(a, b) * ROAD_FACTOR) / FALLBACK_SPEED_MS)
  );
}

// Compass bearing in degrees from a to b (0 = north, clockwise).
export function bearingDeg(a, b) {
  const toRad = (d) => (d * Math.PI) / 180;
  const dLng = toRad(b[1] - a[1]);
  const y = Math.sin(dLng) * Math.cos(toRad(b[0]));
  const x =
    Math.cos(toRad(a[0])) * Math.sin(toRad(b[0])) -
    Math.sin(toRad(a[0])) * Math.cos(toRad(b[0])) * Math.cos(dLng);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

// Road-following route, via our own server rather than the router directly —
// see lib/server/geo.js for why. Returns { coords, durationSec, distanceM },
// or throws so callers keep their existing synthetic-route fallback.
export async function fetchRoadRoute(from, to) {
  const res = await fetch("/api/geo/directions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ from, to }),
  });
  if (!res.ok) throw new Error("routing unavailable");
  const { route } = await res.json();
  if (!route?.coords?.length) throw new Error("no route");
  return route;
}

// Snap a GPS point onto the route polyline (nearest vertex) so the marker
// rides the road instead of drifting through yards.
export function snapToRoute(route, p) {
  let idx = 0;
  let best = Infinity;
  for (let i = 0; i < route.length; i++) {
    const d = haversineM(route[i], p);
    if (d < best) {
      best = d;
      idx = i;
    }
  }
  return { point: route[idx], index: idx, offM: best };
}

// Address -> [lat, lng], via our own server rather than the geocoder directly
// so the result is cached and the upstream sees one identified caller instead
// of every visitor's browser. Returns null when the address can't be resolved;
// callers save the job without a pin rather than blocking on it.
export async function geocodeAddress(address, city) {
  try {
    const res = await fetch("/api/geo/geocode", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ address, city }),
    });
    if (!res.ok) return null;
    const { coords } = await res.json();
    return Array.isArray(coords) ? coords : null;
  } catch {
    return null;
  }
}

// Deterministic street-style route: axis-aligned legs with a few turns,
// like driving a DFW grid, densified so the truck moves smoothly along it.
export function buildRoute(a, b) {
  const corners = [
    a,
    [a[0], a[1] + (b[1] - a[1]) * 0.45],
    [a[0] + (b[0] - a[0]) * 0.7, a[1] + (b[1] - a[1]) * 0.45],
    [a[0] + (b[0] - a[0]) * 0.7, b[1]],
    b,
  ];
  const pts = [];
  for (let i = 0; i < corners.length - 1; i++) {
    const p = corners[i];
    const q = corners[i + 1];
    const steps = Math.max(2, Math.round(dist(p, q) / 0.003));
    for (let k = 0; k < steps; k++) {
      const t = k / steps;
      pts.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
    }
  }
  pts.push(b);
  return pts;
}

function dist(p, q) {
  const dx = p[0] - q[0];
  const dy = p[1] - q[1];
  return Math.sqrt(dx * dx + dy * dy);
}

// Point at fraction p (0..1) along a polyline, by cumulative length.
export function pointAt(route, p) {
  if (p <= 0) return route[0];
  if (p >= 1) return route[route.length - 1];
  const segs = [];
  let total = 0;
  for (let i = 0; i < route.length - 1; i++) {
    const d = dist(route[i], route[i + 1]);
    segs.push(d);
    total += d;
  }
  let target = p * total;
  for (let i = 0; i < segs.length; i++) {
    if (target <= segs[i]) {
      const f = segs[i] === 0 ? 0 : target / segs[i];
      return [
        route[i][0] + (route[i + 1][0] - route[i][0]) * f,
        route[i][1] + (route[i + 1][1] - route[i][1]) * f,
      ];
    }
    target -= segs[i];
  }
  return route[route.length - 1];
}
