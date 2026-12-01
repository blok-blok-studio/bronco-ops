import test from "node:test";
import assert from "node:assert/strict";
import {
  adsChannel, adsDateTime, billingWindow, chicagoDayStart, cleanClickId,
  isBookedStatus, normalizeEmailForAds, phoneE164, summarizeBooked,
} from "./booked.js";

test("booked means Scheduled or later", () => {
  for (const s of ["scheduled", "in_progress", "done", "paid"]) assert.equal(isBookedStatus(s), true);
  for (const s of ["new", "quoted", "", undefined]) assert.equal(isBookedStatus(s), false);
});

test("channels", () => {
  assert.equal(adsChannel({ source: "Google LSA" }), "lsa");
  assert.equal(adsChannel({ source: "Call", lsaLeadId: "123" }), "lsa");
  assert.equal(adsChannel({ source: "Google Search" }), "search");
  assert.equal(adsChannel({ source: "Website", gclid: "abc" }), "search");
  assert.equal(adsChannel({ source: "Website" }), "other");
  assert.equal(adsChannel({ source: "Referral" }), "other");
});

test("click ids are cleaned", () => {
  assert.equal(cleanClickId("Cj0KCQiA_abc-123<script>"), "Cj0KCQiA_abc-123script");
  assert.equal(cleanClickId("short"), "");
  assert.equal(cleanClickId(null), "");
});

test("phones and emails normalise for hashing", () => {
  assert.equal(phoneE164("(817) 555-1234"), "+18175551234");
  assert.equal(phoneE164("1-817-555-1234"), "+18175551234");
  assert.equal(phoneE164("555-1234"), "");
  assert.equal(normalizeEmailForAds("  Jane@Example.COM "), "jane@example.com");
  assert.equal(normalizeEmailForAds("nope"), "");
});

test("Google Ads date format in Chicago time, DST-aware", () => {
  assert.equal(adsDateTime("2026-12-01T15:30:00Z"), "2026-12-01 09:30:00-06:00");
  assert.equal(adsDateTime("2026-07-01T15:30:00Z"), "2026-07-01 10:30:00-05:00");
  assert.equal(chicagoDayStart("2026-11-10").toISOString(), "2026-11-10T06:00:00.000Z");
});

test("billing window is the 10th to the 9th", () => {
  assert.deepEqual(billingWindow("2026-12-01"), { from: "2026-11-10", to: "2026-12-09" });
  assert.deepEqual(billingWindow("2026-12-10"), { from: "2026-12-10", to: "2027-01-09" });
  assert.deepEqual(billingWindow("2027-01-05"), { from: "2026-12-10", to: "2027-01-09" });
});

test("summary counts leads by created, bookings by booked, skips tests and lost", () => {
  const jobs = [
    { source: "Google LSA", createdAt: "2026-11-12T15:00:00Z", bookedAt: "2026-11-13T15:00:00Z", value: 400 },
    { source: "Website", gclid: "Cj0KCQiAaaaaaa", createdAt: "2026-11-20T15:00:00Z", bookedAt: "2026-11-21T15:00:00Z", value: 1200 },
    { source: "Google Search", createdAt: "2026-11-25T15:00:00Z", lostAt: "2026-11-26T15:00:00Z" },
    { source: "Call", createdAt: "2026-11-05T15:00:00Z", bookedAt: "2026-11-10T07:00:00Z", value: 300 },
    { source: "Google LSA", createdAt: "2026-11-15T15:00:00Z", bookedAt: "2026-11-15T16:00:00Z", isTest: true, value: 999 },
    { source: "Google LSA", createdAt: "2026-12-10T07:00:00Z", bookedAt: "2026-12-10T08:00:00Z", value: 50 },
  ];
  const s = summarizeBooked(jobs, "2026-11-10", "2026-12-09");
  assert.deepEqual(s.lsa, { leads: 1, booked: 1, bookedRevenue: 400, lost: 0 });
  assert.deepEqual(s.search, { leads: 2, booked: 1, bookedRevenue: 1200, lost: 1 });
  assert.deepEqual(s.other, { leads: 0, booked: 1, bookedRevenue: 300, lost: 0 });
  assert.equal(s.total.booked, 3);
  assert.equal(s.total.leads, 3);
});
