import assert from "node:assert/strict";
import test from "node:test";
import { normalizeEmail, textablePhone } from "./validation.js";

test("normalizes a valid billing email", () => {
  assert.equal(normalizeEmail("  Customer@Example.COM "), "customer@example.com");
});

test("rejects missing or malformed billing emails", () => {
  assert.equal(normalizeEmail(), null);
  assert.equal(normalizeEmail(""), null);
  assert.equal(normalizeEmail("customer@example"), null);
  assert.equal(normalizeEmail("customer @example.com"), null);
});

test("spots a number a confirmation text can reach", () => {
  assert.equal(textablePhone("(817) 555-0139"), "+18175550139");
  assert.equal(textablePhone("1 817 555 0139"), "+18175550139");
  assert.equal(textablePhone("+49 160 6068293"), "+491606068293");
});

test("spots a number a confirmation text cannot reach", () => {
  assert.equal(textablePhone("555-0139"), null);
  assert.equal(textablePhone("817 555 013"), null);
  assert.equal(textablePhone("817-555-0139 x204"), null);
  assert.equal(textablePhone(""), null);
});
