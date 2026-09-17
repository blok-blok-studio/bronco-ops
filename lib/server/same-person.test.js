import test from "node:test";
import assert from "node:assert/strict";

// Mirror of samePerson in lib/server/ops.js. ops.js pulls in server-only
// modules and cannot be imported from a test, so the rule is pinned here:
// if the two ever drift, this file is the statement of intent.
function samePerson(a, b) {
  const words = (n) =>
    String(n || "")
      .toLowerCase()
      // Apostrophes vanish so O'Brien stays one word; hyphens and the rest
      // become spaces so Mary-Jane reads as two.
      .replace(/['\u2019]/g, "")
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter(Boolean);
  const x = words(a);
  const y = words(b);
  if (!x.length || !y.length) return false;
  const [short, long] = x.length <= y.length ? [x, y] : [y, x];
  return short.every((w, i) => w === long[i]);
}

test("the same person keeps one customer record", () => {
  assert.equal(samePerson("Joe Smith", "Joe Smith"), true);
  assert.equal(samePerson("joe smith", "  Joe   Smith "), true);
  assert.equal(samePerson("Joe", "Joe Smith"), true, "dropped surname");
  assert.equal(samePerson("Joe Smith", "Joe"), true, "argument order must not matter");
  assert.equal(samePerson("O'Brien", "obrien"), true, "punctuation");
});

test("a different person on the same number gets their own record", () => {
  // The reported bug: booking for Chase on a number saved under Joe.
  assert.equal(samePerson("Joe", "Chase"), false);
  assert.equal(samePerson("Joe Smith", "Chase Haynes"), false);
  // Landlord and tenant sharing a number, which Colton raised on the July call.
  assert.equal(samePerson("Joe Smith", "Joe Bloggs"), false, "same first name only");
  assert.equal(samePerson("Joanne Smith", "Joe Smith"), false, "prefix must be whole words");
});

test("a missing name never silently matches", () => {
  assert.equal(samePerson("", "Chase"), false);
  assert.equal(samePerson("Chase", ""), false);
  assert.equal(samePerson(null, undefined), false);
});
