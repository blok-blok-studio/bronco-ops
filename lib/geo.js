// Bronco Plumbing shop — Blue Mound, TX
export const SHOP = [32.854, -97.339];

// Deterministic, road-ish route between two points (gentle S-curve + wobble).
export function buildRoute(a, b) {
  const pts = [];
  const n = 14;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const ease = t * t * (3 - 2 * t);
    const lat = a[0] + (b[0] - a[0]) * t;
    const lng = a[1] + (b[1] - a[1]) * ease;
    const wob = Math.sin(t * Math.PI * 3) * 0.0035 * (1 - Math.abs(0.5 - t) * 2);
    pts.push([lat + wob * 0.3, lng + wob]);
  }
  pts[0] = a;
  pts[n] = b;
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
