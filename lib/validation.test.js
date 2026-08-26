import assert from "node:assert/strict";
import test from "node:test";
import { normalizeEmail } from "./validation.js";

test("normalizes a valid billing email", () => {
  assert.equal(normalizeEmail("  Customer@Example.COM "), "customer@example.com");
});

test("rejects missing or malformed billing emails", () => {
  assert.equal(normalizeEmail(), null);
  assert.equal(normalizeEmail(""), null);
  assert.equal(normalizeEmail("customer@example"), null);
  assert.equal(normalizeEmail("customer @example.com"), null);
});
