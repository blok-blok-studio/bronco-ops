import assert from "node:assert/strict";
import test from "node:test";
import { bodyBlocks, bodyLines, contractSections, hasSectionText } from "./contract-text.js";

test("new contracts carry their sections through untouched", () => {
  const sections = [
    { title: "Full 10-year warranty on all labor and materials", body: "* Covers every fitting" },
    { title: "  Whole home re-pipe ", body: "PEX-A throughout" },
  ];
  assert.deepEqual(contractSections({ sections }), [
    { title: "Full 10-year warranty on all labor and materials", body: "* Covers every fitting" },
    { title: "Whole home re-pipe", body: "PEX-A throughout" },
  ]);
});

test("empty sections are dropped, a title-only or body-only one is kept", () => {
  const sections = [
    { title: "", body: "" },
    { title: "Exclusions", body: "" },
    { title: "", body: "Gate code 1234" },
    null,
  ];
  assert.deepEqual(contractSections({ sections }), [
    { title: "Exclusions", body: "" },
    { title: "", body: "Gate code 1234" },
  ]);
});

test("contracts saved before sections existed read scope, exclusions and notes as sections", () => {
  const legacy = {
    scope: "Water heater: replace 50 gal gas unit",
    exclusions: "Drywall repair",
    notes: "",
    status: "sent",
  };
  assert.deepEqual(contractSections(legacy), [
    { title: "Scope of work", body: "Water heater: replace 50 gal gas unit" },
    { title: "Exclusions", body: "Drywall repair" },
  ]);
});

test("a written sections array wins over leftover legacy keys", () => {
  const c = { scope: "old text", sections: [{ title: "New", body: "new text" }] };
  assert.deepEqual(contractSections(c), [{ title: "New", body: "new text" }]);
});

test("an empty sections array (the new defaults) does not hide legacy text", () => {
  const c = { sections: [], scope: "old text", exclusions: "Drywall" };
  assert.deepEqual(contractSections(c), [
    { title: "Scope of work", body: "old text" },
    { title: "Exclusions", body: "Drywall" },
  ]);
});

test("missing contract gives no sections", () => {
  assert.deepEqual(contractSections(null), []);
  assert.deepEqual(contractSections(undefined), []);
  assert.deepEqual(contractSections({}), []);
});

test("bullets are recognised on *, - and •, with or without a space", () => {
  assert.deepEqual(bodyLines("* one\n-two\n•  three\nplain"), [
    { type: "bullet", text: "one" },
    { type: "bullet", text: "two" },
    { type: "bullet", text: "three" },
    { type: "text", text: "plain" },
  ]);
});

test("windows line endings and blank lines survive", () => {
  assert.deepEqual(bodyLines("a\r\n\r\nb"), [
    { type: "text", text: "a" },
    { type: "text", text: "" },
    { type: "text", text: "b" },
  ]);
  assert.deepEqual(bodyLines(""), []);
  assert.deepEqual(bodyLines(undefined), []);
});

test("blocks group consecutive bullets into one list and keep paragraphs apart", () => {
  const body = "\nIntro line\n* a\n* b\n\nAfter the list\n- c\n\n";
  assert.deepEqual(bodyBlocks(body), [
    { type: "text", text: "Intro line" },
    { type: "list", items: ["a", "b"] },
    { type: "gap" },
    { type: "text", text: "After the list" },
    { type: "list", items: ["c"] },
  ]);
});

test("hasSectionText is false until something is typed", () => {
  assert.equal(hasSectionText([{ title: "", body: "" }]), false);
  assert.equal(hasSectionText([]), false);
  assert.equal(hasSectionText([{ title: "Scope", body: "" }]), true);
  assert.equal(hasSectionText([{ title: "", body: "* thing" }]), true);
});
