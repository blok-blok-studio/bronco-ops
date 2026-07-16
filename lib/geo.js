// Bronco Plumbing shop, Blue Mound, TX
export const SHOP = [32.854, -97.339];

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
