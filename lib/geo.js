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

// Road-following route via OSRM (open source, no key). Returns
// { coords: [[lat,lng]...], durationSec, distanceM } or throws.
export async function fetchRoadRoute(from, to) {
  const url = `https://router.project-osrm.org/route/v1/driving/${from[1]},${from[0]};${to[1]},${to[0]}?overview=full&geometries=geojson&steps=false`;
  const res = await fetch(url);
  if (!res.ok) throw new Error("routing unavailable");
  const data = await res.json();
  const r = data.routes?.[0];
  if (!r?.geometry?.coordinates?.length) throw new Error("no route");
  return {
    coords: r.geometry.coordinates.map(([lng, lat]) => [lat, lng]),
    durationSec: r.duration,
    distanceM: r.distance,
  };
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

// Address -> [lat, lng] via Nominatim (OpenStreetMap), with a fallback chain
// so a missing house number still lands in the right neighborhood.
export async function geocodeAddress(address, city) {
  const tries = [
    `${address}, ${city}, TX, USA`,
    `${address.replace(/^\d+\s*/, "")}, ${city}, TX, USA`,
    `${city}, TX, USA`,
  ];
  for (const q of tries) {
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=us&q=${encodeURIComponent(q)}`,
        { headers: { Accept: "application/json" } }
      );
      const data = await res.json();
      if (data?.[0]) return [Number(data[0].lat), Number(data[0].lon)];
    } catch {
      // try the next form
    }
  }
  return null;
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
