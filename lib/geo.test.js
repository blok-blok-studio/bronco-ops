import assert from "node:assert/strict";
import test from "node:test";

import { estimateDurations, haversineM } from "./geo.js";

// Real DFW points: the shop, then three stops at increasing distance.
const SHOP = [32.854, -97.339]; // Blue Mound
const NEAR = [32.848, -97.332]; // ~1 km away
const MID = [32.803, -97.323]; // Fort Worth north side
const FAR = [32.756, -97.33]; // downtown Fort Worth

test("distance between two points is symmetric and sane", () => {
  const d = haversineM(SHOP, FAR);
  assert.equal(Math.round(d), Math.round(haversineM(FAR, SHOP)));
  // Blue Mound to downtown Fort Worth is roughly 11 km as the crow flies.
  assert.ok(d > 9000 && d < 13000, `expected ~11km, got ${Math.round(d)}m`);
});

test("estimated matrix has a zero diagonal and is symmetric", () => {
  const m = estimateDurations([SHOP, NEAR, MID, FAR]);
  assert.equal(m.length, 4);
  for (let i = 0; i < 4; i++) {
    assert.equal(m[i][i], 0);
    for (let j = 0; j < 4; j++) {
      assert.ok(Math.abs(m[i][j] - m[j][i]) < 1e-9, "matrix should be symmetric");
    }
  }
});

test("estimated drive times grow with distance", () => {
  const [fromShop] = estimateDurations([SHOP, NEAR, MID, FAR]);
  assert.ok(fromShop[1] < fromShop[2], "near stop should beat mid stop");
  assert.ok(fromShop[2] < fromShop[3], "mid stop should beat far stop");
});

test("estimated drive times are plausible minutes, not absurd ones", () => {
  const [fromShop] = estimateDurations([SHOP, FAR]);
  const minutes = fromShop[1] / 60;
  // ~11 km of surface streets: tens of minutes, not seconds or hours.
  assert.ok(minutes > 5 && minutes < 60, `expected 5-60 min, got ${minutes.toFixed(1)}`);
});

// The whole point of the fallback: when the router is unreachable the app
// still has to put the day in a sensible order. This is the ordering the
// optimizer derives, computed the same brute-force way.
test("fallback estimates still recover the best visiting order", () => {
  const stops = [FAR, NEAR, MID]; // deliberately worst-first
  const durations = estimateDurations([SHOP, ...stops]);

  const cost = (order) => {
    let total = 0;
    let prev = 0;
    for (const k of order) {
      total += durations[prev][k + 1];
      prev = k + 1;
    }
    return total;
  };

  const perms = [
    [0, 1, 2], [0, 2, 1], [1, 0, 2],
    [1, 2, 0], [2, 0, 1], [2, 1, 0],
  ];
  const best = perms.reduce((a, b) => (cost(b) < cost(a) ? b : a));

  // stops[1] is NEAR, stops[2] is MID, stops[0] is FAR — nearest outward.
  assert.deepEqual(best, [1, 2, 0]);
  assert.ok(cost(best) < cost([0, 1, 2]), "optimized order must beat worst-first");
});
