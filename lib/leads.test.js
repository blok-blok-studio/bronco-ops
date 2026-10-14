import test from "node:test";
import assert from "node:assert/strict";

import { LEAD_SOURCES, LOST_REASONS, cleanLsaLeadId, looksLikeTest, normalizeSource } from "./leads.js";

test("the three Google sources are distinct picks", () => {
  assert.ok(LEAD_SOURCES.includes("Google LSA"));
  assert.ok(LEAD_SOURCES.includes("Google Search"));
  assert.ok(LEAD_SOURCES.includes("Google Organic"));
  assert.ok(!LEAD_SOURCES.includes("Google"));
});

test("integration spellings fold onto the canonical Google sources", () => {
  assert.equal(normalizeSource("Google LSA"), "Google LSA");
  assert.equal(normalizeSource("lsa"), "Google LSA");
  assert.equal(normalizeSource("Local Services Ads"), "Google LSA");
  assert.equal(normalizeSource("Google Ads"), "Google Search");
  assert.equal(normalizeSource("PPC"), "Google Search");
  assert.equal(normalizeSource("google organic"), "Google Organic");
  assert.equal(normalizeSource("SEO"), "Google Organic");
  assert.equal(normalizeSource("Web Form"), "Website");
});

test("history and unknown sources pass through untouched", () => {
  assert.equal(normalizeSource("Google"), "Google");
  assert.equal(normalizeSource("Referral"), "Referral");
  assert.equal(normalizeSource("Nextdoor"), "Nextdoor");
  assert.equal(normalizeSource(""), "");
  assert.equal(normalizeSource(undefined), "");
});

test("a test record is spotted by name, not by substring", () => {
  assert.equal(looksLikeTest("TEST LSA Lead"), true);
  assert.equal(looksLikeTest("Test Customer"), true);
  assert.equal(looksLikeTest("chase (testing)"), true);
  assert.equal(looksLikeTest("Maria Testa"), false);
  assert.equal(looksLikeTest("Colton Staley"), false);
});

test("an LSA lead id keeps only what the LSA dashboard shows", () => {
  assert.equal(cleanLsaLeadId(" 1234567890 "), "1234567890");
  assert.equal(cleanLsaLeadId("lead/9876?x=1"), "lead9876x1");
  assert.equal(cleanLsaLeadId(null), "");
});

test("loss reasons end with a free-text catch-all", () => {
  assert.equal(LOST_REASONS.at(-1), "Other");
  assert.equal(new Set(LOST_REASONS).size, LOST_REASONS.length);
});
