// Read-only: lists every outbound text that did not deliver, with the stored
// reason when there is one, and for older failures the shape of the phone
// number on file (the usual cause is a number that never normalised). Phone
// numbers are masked to their last four digits. Nothing is written.
//
//   node --env-file=.env --experimental-strip-types scripts/sms-delivery-audit.mts
import { PrismaClient } from "../generated/prisma/client.ts";
import { PrismaPg } from "@prisma/adapter-pg";

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

const mask = (p: string) => (p ? `***${String(p).replace(/\D/g, "").slice(-4)}` : "none");
const shape = (p: string) => {
  const v = String(p || "").trim();
  if (/^\+1\d{10}$/.test(v)) return "E.164 US";
  if (/^\+[1-9]\d{1,14}$/.test(v)) return "E.164 intl";
  const digits = v.replace(/\D/g, "");
  if (!digits) return "empty";
  return `raw, ${digits.length} digits${/[a-z]/i.test(v) ? ", has letters" : ""}`;
};

// Explicit select, so the script also runs against a database that has not
// had the lead-tracking migration applied yet.
const jobs = await prisma.job.findMany({
  select: { id: true, messages: true, customer: { select: { name: true, phone: true } } },
  orderBy: { createdAt: "asc" },
});
let outbound = 0;
let delivered = 0;
let failed = 0;
const rows: Record<string, string | number | boolean>[] = [];
for (const j of jobs) {
  for (const m of (j.messages as any[]) || []) {
    if (m.from !== "bronco") continue;
    outbound += 1;
    if (m.delivered) delivered += 1;
    if (!m.failed) continue;
    failed += 1;
    rows.push({
      when: String(m.at || m.ts || "").slice(0, 16),
      job: j.id.slice(-6),
      customer: j.customer.name,
      phone: mask(j.customer.phone),
      number: shape(j.customer.phone),
      sid: m.sid ? "yes" : "no",
      code: m.failureCode ?? "",
      reason: m.failureReason ?? "(not stored, pre-October 2026)",
      text: String(m.body || "").slice(0, 40),
    });
  }
}
console.log({ jobs: jobs.length, outbound, delivered, failed });
console.table(rows);

// Timeline of every outbound text in the last three weeks, so a failure can
// be read against what did go through around the same time (a config
// problem fails everything; a bad number fails one customer).
const since = Date.now() - 21 * 86400000;
const recent: Record<string, string>[] = [];
for (const j of jobs) {
  for (const m of (j.messages as any[]) || []) {
    if (m.from !== "bronco" || !m.at || Date.parse(m.at) < since) continue;
    recent.push({
      when: String(m.at).slice(0, 16),
      customer: j.customer.name.slice(0, 22),
      phone: mask(j.customer.phone),
      sid: m.sid ? "yes" : "no",
      outcome: m.failed ? "FAILED" : m.optedOut ? "opted out" : m.delivered ? "delivered" : "sent, no receipt",
      auto: m.auto === false ? "manual" : "auto",
      text: String(m.body || "").slice(0, 32),
    });
  }
}
recent.sort((a, b) => a.when.localeCompare(b.when));
console.log("Outbound texts, last 21 days:");
console.table(recent);
await prisma.$disconnect();
