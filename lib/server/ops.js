// Server-side business logic for Bronco Ops. Every mutation the app performs
// lives here and runs against Postgres via Prisma. The HTTP layer
// (/api/actions) dispatches into OPS below; PUBLIC_OPS lists the ones
// customer-facing pages may call without a crew session.

import { prisma } from "../prisma";
import { del } from "@vercel/blob";
import { createHash } from "node:crypto";
import { normalizeEmail } from "../validation";
import { driveMatrix } from "./geo";
import { emailEnabled, sendEmail, sendBatch, unsubHeaders, newsletterEmail, welcomeEmail } from "./email";
import {
  smsEnabled,
  sendSms,
  notifyCrewSms,
  normalizePhone,
  formatPhone,
  maskedPhone,
  logSmsEvent,
  publicBase,
  describeSmsFailure,
} from "./sms";
import { cleanLsaLeadId, isLostReason, looksLikeTest, normalizeSource } from "../leads";
import { cleanClickId, isBookedStatus } from "../booked";
import {
  cardCollectionConfigured,
  confirmationSecretOf,
  createStripeCustomer,
  createStripeInvoice,
  createStripeInvoiceItem,
  createStripeSetupIntent,
  detachStripePaymentMethod,
  finalizeStripeInvoice,
  payStripeInvoiceWithMethod,
  retrieveStripeInvoice,
  retrieveStripePaymentMethod,
  stripeInvoiceConfigured,
  stripeTaxRateId,
  taxConfigured,
  updateStripeCustomer,
  voidStripeInvoice,
} from "./stripe";

const TZ = "America/Chicago";
const time = () =>
  new Date().toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: TZ });
const dateTime = () =>
  new Date().toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: TZ,
  });

// Field techs come from the User table (roles "owner" and "tech"), so adding
// a technician is adding a user row — no code change. Admin accounts (Chase)
// never show up in assignment lists or on customer-facing copy.
export async function getTechs() {
  return prisma.user.findMany({
    where: { role: { in: ["owner", "tech"] } },
    select: { username: true, name: true, role: true },
    orderBy: { createdAt: "asc" },
  });
}

async function techNameOf(username) {
  if (!username) return null;
  const u = await prisma.user.findUnique({ where: { username }, select: { name: true, role: true } });
  return u && u.role !== "admin" ? u.name : null;
}

async function isTech(username) {
  return Boolean(await techNameOf(username));
}

// Calendar dates are plain "YYYY-MM-DD" strings in Bronco's timezone, so
// there is no UTC-midnight drift and the "Today/Tomorrow" labels are computed
// fresh on every read instead of rotting in the database.
export function chicagoToday(offsetDays = 0) {
  const d = new Date(Date.now() + offsetDays * 86400000);
  return d.toLocaleDateString("en-CA", { timeZone: TZ });
}

export function scheduleLabel(dateStr, window) {
  if (!dateStr) return null;
  const today = chicagoToday();
  const tomorrow = chicagoToday(1);
  let day;
  if (dateStr === today) day = "Today";
  else if (dateStr === tomorrow) day = "Tomorrow";
  else {
    day = new Date(dateStr + "T12:00:00Z").toLocaleDateString("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
      timeZone: TZ,
    });
  }
  return window ? `${day} · ${window}` : day;
}

export function quoteItems(q) {
  if (q?.options?.length) {
    const idx = Number.isInteger(q.selectedOption)
      ? q.selectedOption
      : Number.isInteger(q.recommended)
        ? q.recommended
        : 0;
    return q.options[Math.min(idx, q.options.length - 1)]?.lineItems || [];
  }
  return q?.lineItems || [];
}

export function jobTotal(j) {
  const items = quoteItems(j.quote);
  if (items.length) {
    let t = items.reduce((s, li) => s + Number(li.amount || 0), 0);
    if (j.quote.addOn?.enabled) t += Number(j.quote.addOn.amount || 0);
    return t;
  }
  return j.value || 0;
}

const fmtMoney = (n) => "$" + Number(n || 0).toLocaleString("en-US");

// What a payment was actually worth, in dollars. amountCents is the exact
// figure for anything Stripe collected; everything older, and every manual
// ledger entry, is a whole number of dollars where amount already is exact.
export function paymentDollars(p) {
  return p?.amountCents != null ? p.amountCents / 100 : Number(p?.amount || 0);
}

export function shapeJob(j) {
  if (!j) return null;
  // A briefly-shipped label for the mid-day window; normalize on read so
  // those bookings stay on the calendar grid.
  const window = j.scheduledWindow === "10-12" ? "10 AM-12 PM" : j.scheduledWindow;
  return {
    id: j.id,
    publicToken: j.publicToken,
    customer: {
      name: j.customer.name,
      phone: formatPhone(j.customer.phone),
      address: j.customer.address,
      city: j.customer.city,
      email: j.customer.email || null,
    },
    service: j.service,
    desc: j.desc || "",
    // The Quoted column is gone (quotes happen on-site now); legacy rows fold
    // back into New so nothing disappears from the board.
    status: j.status === "quoted" ? "new" : j.status,
    source: j.source,
    aiAnswered: j.aiAnswered,
    urgent: j.urgent,
    enroute: j.enroute,
    fresh: j.fresh,
    confirmed: j.confirmed,
    value: j.value,
    materialsCost: j.materialsCost,
    taxable: j.taxable,
    assignedTo: j.assignedTo,
    order: j.sortOrder,
    scheduledFor: j.scheduledDate ? scheduleLabel(j.scheduledDate, window) : j.scheduledFor,
    scheduledDate: j.scheduledDate,
    scheduledWindow: window,
    requestedWindow: j.requestedWindow,
    lsaLeadId: j.lsaLeadId || null,
    isTest: Boolean(j.isTest),
    lostAt: j.lostAt,
    lostReason: j.lostReason || null,
    lostNote: j.lostNote || null,
    coords: j.coords,
    quote: j.quote,
    contract: j.contract,
    depositInvoice: j.depositInvoice,
    invoice: j.invoice,
    completion: j.completion,
    review: j.review,
    // Only brand/last4/authorisation reach the client; the PaymentMethod
    // id stays server-side so nothing in the browser can charge a card.
    cardOnFile: shapeCardOnFile(j.cardOnFile),
    tracking: j.tracking,
    liveLocation: j.liveLocation,
    messages: j.messages || [],
    notes: j.notes || [],
    archivedAt: j.archivedAt,
    createdAt: j.createdAt,
  };
}

// Customer-facing shape for the public /api/job/[id] endpoint. Whitelists
// only what the quote/pay/contract/track pages render. Deliberately omits
// crew-internal fields exposed by shapeJob — notes, the full SMS thread
// (messages), materialsCost, and value (margin) — which the public pages
// never use and must not leak to anyone holding a job link.
// The signing evidence is kept for Bronco's benefit, not the reader's, and a
// public link is not necessarily in the signer's hands any more. Strip the
// address and device off the public copy; the crew board still has both.
function withoutSigningEvidence(doc) {
  if (!doc) return doc;
  const { signedIp, signedUserAgent, ...rest } = doc;
  return rest;
}

export function shapePublicJob(j) {
  if (!j) return null;
  const full = shapeJob(j);
  return {
    // The customer's handle for this job is the unguessable public token, not
    // the primary id. Every public-page action passes this back as `id`, and
    // the /api/actions route resolves it to the real job server-side. The real
    // primary id is never sent to an unauthenticated client.
    id: full.publicToken,
    customer: {
      name: full.customer.name,
      phone: full.customer.phone,
      address: full.customer.address,
      city: full.customer.city,
    },
    service: full.service,
    desc: full.desc,
    status: full.status,
    urgent: full.urgent,
    enroute: full.enroute,
    confirmed: full.confirmed,
    assignedTo: full.assignedTo,
    // assignedName is filled in by readJob from the User table, not here — a
    // hardcoded map would name only the two original techs.
    scheduledFor: full.scheduledFor,
    scheduledDate: full.scheduledDate,
    scheduledWindow: full.scheduledWindow,
    coords: full.coords,
    quote: withoutSigningEvidence(full.quote),
    contract: withoutSigningEvidence(full.contract),
    depositInvoice: full.depositInvoice,
    invoice: full.invoice,
    taxable: full.taxable,
    tracking: full.tracking,
    liveLocation: full.liveLocation,
    createdAt: full.createdAt,
  };
}

async function getJob(id) {
  return prisma.job.findUnique({ where: { id }, include: { customer: true } });
}

async function saveJob(id, data) {
  const job = await prisma.job.update({ where: { id }, data, include: { customer: true } });
  // First time a job reaches Scheduled (or later) it counts as booked for the
  // ads reports. Stamped once; moving it back and forth never moves it.
  if (isBookedStatus(job.status) && !job.bookedAt && !job.isTest) {
    const bookedAt = new Date();
    await prisma.job.updateMany({ where: { id, bookedAt: null }, data: { bookedAt } });
    job.bookedAt = bookedAt;
  }
  return job;
}

// Backstop for status changes that bypass saveJob (Stripe webhooks, bulk
// updates): stamp anything at Scheduled or later that is still unstamped.
export async function stampBookedJobs() {
  const r = await prisma.job.updateMany({
    where: {
      bookedAt: null,
      isTest: false,
      lostAt: null,
      status: { in: ["scheduled", "in_progress", "done", "paid"] },
    },
    data: { bookedAt: new Date() },
  });
  return r.count;
}

// SMS opt-outs (STOP keyword compliance) live in a Setting row rather than a
// Customer column so no schema migration gates the deploy. Twilio also blocks
// opted-out numbers carrier-side; tracking it ourselves keeps the thread UI
// honest and never burns an API call on a number that will bounce.
async function getSmsOptOuts() {
  const row = await prisma.setting.findUnique({ where: { key: "smsOptOuts" } });
  return new Set(Array.isArray(row?.value) ? row.value : []);
}

async function setSmsOptOut(e164, optedOut) {
  const list = await getSmsOptOuts();
  if (optedOut) list.add(e164);
  else list.delete(e164);
  const value = [...list];
  await prisma.setting.upsert({
    where: { key: "smsOptOuts" },
    update: { value },
    create: { key: "smsOptOuts", value },
  });
}

// The job thread is a jsonb array written to by crew ops, customer webhooks
// and delivery receipts concurrently. Whole-array read-modify-write loses
// messages under that concurrency, so appends and per-message patches happen
// in SQL where Postgres row locking serializes them.
async function appendMessages(jobId, msgs) {
  await prisma.$executeRaw`
    UPDATE "Job" SET "messages" = "messages" || ${JSON.stringify(msgs)}::jsonb
    WHERE "id" = ${jobId}`;
}

async function patchMessage(jobId, field, value, patch) {
  await prisma.$executeRaw`
    UPDATE "Job" SET "messages" = (
      SELECT COALESCE(
        jsonb_agg(CASE WHEN elem->>${field} = ${value} THEN elem || ${JSON.stringify(patch)}::jsonb ELSE elem END),
        '[]'::jsonb
      )
      FROM jsonb_array_elements("messages") AS elem
    )
    WHERE "id" = ${jobId}`;
}

// Appends an outbound SMS to the job's thread, sends it through Twilio when
// the keys exist, and pushes a toast. Keyless environments keep the original
// behavior — thread + toast only, nothing leaves the building. A Twilio
// failure is recorded on the message (failed: true) rather than failing the
// op that triggered the text: the schedule change / payment / quote already
// happened and must not roll back because a carrier hiccupped.
// Order matters: the message is in the thread BEFORE the Twilio call, then
// the sid is patched in — so a fast delivery receipt has a row to find.
async function pushSms(job, body, toasts, { auto = true } = {}) {
  const to = normalizePhone(job.customer.phone);
  const configured = smsEnabled();
  const live = configured && Boolean(to);
  // CTIA/A2P (and SB 140 consent hygiene): the first real text on a thread
  // carries opt-out instructions. Stored body matches what was sent.
  const firstOutbound = !(job.messages || []).some((m) => m.from === "bronco");
  if (live && firstOutbound) body = `${body}\nReply STOP to opt out of texts.`;
  const msg = { cid: crypto.randomUUID(), from: "bronco", body, ts: time(), at: new Date().toISOString(), auto };
  if (to) msg.to = to;
  if (configured && !to) {
    msg.failed = true;
    msg.failureCode = "invalid-recipient";
    msg.failureReason = describeSmsFailure("invalid-recipient");
  }
  const optedOut = live ? (await getSmsOptOuts()).has(to) : false;
  if (optedOut) msg.optedOut = true;
  await appendMessages(job.id, [msg]);
  if (live && !optedOut) {
    try {
      const sid = await sendSms({
        to,
        body,
        // Delivery receipts land on /api/twilio/status and flag the message
        // in the thread if the carrier bounces it.
        statusCallback: publicBase() ? `${publicBase()}/api/twilio/status` : undefined,
      });
      if (sid) await patchMessage(job.id, "cid", msg.cid, { sid });
    } catch (e) {
      console.error("sms send failed:", e?.message);
      msg.failed = true;
      // Keep Twilio's reason on the message so the thread can say "landline"
      // or "invalid number" instead of a bare "Not delivered".
      msg.failureCode = e?.code ?? "send-failed";
      msg.failureReason = describeSmsFailure(msg.failureCode);
      await patchMessage(job.id, "cid", msg.cid, {
        failed: true,
        failureCode: msg.failureCode,
        failureReason: msg.failureReason,
      });
    }
  } else if (optedOut) {
    logSmsEvent("info", "skipped", { reason: "opted-out", jobId: job.id, to: maskedPhone(to) });
  } else {
    logSmsEvent("warn", "skipped", {
      reason: configured ? "invalid-recipient" : "not-configured",
      jobId: job.id,
      to: maskedPhone(job.customer.phone),
    });
  }
  toasts.push({
    kind: "sms",
    to: `${job.customer.name} · ${formatPhone(job.customer.phone)}`,
    body,
    auto,
    optedOut,
    failed: Boolean(msg.failed) || (smsEnabled() && !to),
  });
  return msg;
}

async function pushNotif(body, toasts) {
  await prisma.notification.create({ data: { body, ts: time() } });
  toasts.push({ kind: "notif", body });
}

async function nextSortOrder(assignedTo) {
  const max = await prisma.job.aggregate({
    where: { assignedTo },
    _max: { sortOrder: true },
  });
  return (max._max.sortOrder || 0) + 1;
}

async function bumpRunOrderTs() {
  await prisma.setting.upsert({
    where: { key: "runOrderTs" },
    update: { value: Date.now() },
    create: { key: "runOrderTs", value: Date.now() },
  });
}

/* ---------- change detection (keeps DB operations low) ---------- */

// Every mutation bumps one revision row; pollers send their last-known rev
// and get a 1-query "unchanged" answer instead of the full 10-query read.
export async function bumpRev() {
  await prisma.setting
    .upsert({ where: { key: "rev" }, update: { value: Date.now() }, create: { key: "rev", value: Date.now() } })
    .catch(() => {});
}

let settingsCache = { value: null, at: 0 };
async function cachedSettings() {
  if (Date.now() - settingsCache.at < 60000 && settingsCache.value) return settingsCache.value;
  const row = await prisma.setting.findUnique({ where: { key: "app" } });
  settingsCache = { value: { ...DEFAULT_SETTINGS, ...(row?.value || {}) }, at: Date.now() };
  return settingsCache.value;
}

/* ---------- board ---------- */

// Named from the User table rather than a hardcoded pair, so a third tech's
// customer reads his actual name instead of "Your tech".
async function onMyWaySms(job, origin) {
  const name = (await techNameOf(job.assignedTo)) || "Your tech";
  return `${name} from Bronco Plumbing is on the way! Track him live here: ${origin}/track/${job.publicToken}`;
}

async function moveJob({ id, status }, ctx, toasts) {
  const j = await getJob(id);
  if (!j || j.status === status) return {};
  const data = { status, enroute: status !== "scheduled" ? false : j.enroute, fresh: false };
  // Dragging a card straight into In Progress must light up the customer's
  // Track Me Live page too — not only the tech's "On my way" button, which was
  // the only place tracking used to get initialized.
  if (status === "in_progress" && !j.tracking) {
    data.tracking = { startedAt: Date.now(), durationMin: 14 };
  }
  // Dragging a filed job back to an active stage puts it back on the board.
  // Without this it would keep its archivedAt and stay invisible, which reads
  // as the move having silently failed.
  if (j.archivedAt && status !== "paid") data.archivedAt = null;
  await saveJob(id, data);
  // The office board's In Progress transition is the dispatcher equivalent
  // of the tech's On my way button. startJob remains silent because that path
  // has already sent this notification before the tech arrives.
  if (status === "in_progress") {
    await pushSms(j, await onMyWaySms(j, ctx.origin), toasts);
  }
  return {};
}

async function deleteJob({ id }) {
  await prisma.job.delete({ where: { id } }).catch(() => {});
  return {};
}

// Manual override for the nightly sweep. File a paid job away early, or pull
// one back onto the board when it turns out not to be finished after all.
async function archiveJob({ id }) {
  await saveJob(id, { archivedAt: new Date() }).catch(() => {});
  return {};
}

async function unarchiveJob({ id }) {
  await saveJob(id, { archivedAt: null }).catch(() => {});
  return {};
}

/* ---------- lead outcome ---------- */

// An inquiry that will not become work. The job keeps its row (every lead
// counts in Reports, with the reason) and leaves the board and calendar the
// same way an archived job does. Reversible with reopenLead.
async function markLost({ id, reason, note }, _ctx, toasts) {
  const j = await getJob(id);
  if (!j || !isLostReason(reason)) return {};
  await saveJob(id, {
    lostAt: new Date(),
    lostReason: reason,
    lostNote: cleanStr(note, 300) || null,
    enroute: false,
    fresh: false,
  });
  await pushNotif(`Lead marked lost: ${j.customer.name} (${reason.toLowerCase()}).`, toasts);
  return {};
}

async function reopenLead({ id }, _ctx, toasts) {
  const j = await getJob(id);
  if (!j || !j.lostAt) return {};
  await saveJob(id, { lostAt: null, lostReason: null, lostNote: null, fresh: true });
  await pushNotif(`Lead reopened: ${j.customer.name}.`, toasts);
  return {};
}

// Flip a job in or out of the test bucket. Test jobs stay on the board and
// behave normally; they are only left out of the numbers.
async function setJobTest({ id, test }) {
  await saveJob(id, { isTest: Boolean(test) }).catch(() => {});
  return {};
}

async function setLsaLeadId({ id, lsaLeadId }) {
  await saveJob(id, { lsaLeadId: cleanLsaLeadId(lsaLeadId) || null }).catch(() => {});
  return {};
}

async function assignJob({ id, who }, _ctx, toasts) {
  const j = await getJob(id);
  const name = who ? await techNameOf(who) : null;
  if (who && !name) return {}; // only real techs can be assigned
  if (!j || (j.assignedTo || null) === (who || null)) return {};
  const prev = j.assignedTo;
  const data = { assignedTo: who || null, enroute: false };
  if (who) {
    if (j.status === "new") data.status = "scheduled";
    data.sortOrder = await nextSortOrder(who);
  }
  await saveJob(id, data);
  await bumpRunOrderTs();
  if (who) {
    await pushSms(
      j,
      prev
        ? `Quick update from Bronco Plumbing: ${name} will now be handling your ${j.service.toLowerCase()}. We'll text you the moment he's on the way. Questions? (682) 540-5053.`
        : `You're on the schedule with Bronco Plumbing! ${name} will be handling your ${j.service.toLowerCase()}. We'll text you the moment he's on the way. Questions? (682) 540-5053.`,
      toasts
    );
  }
  return {};
}

async function setSchedule({ id, date, window }, _ctx, toasts) {
  const j = await getJob(id);
  const dateStr = typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : null;
  const win = cleanStr(window, 20) || null;
  if (!j || !dateStr) return {};
  if (j.scheduledDate === dateStr && j.scheduledWindow === win) return {};
  const hadSchedule = Boolean(j.scheduledDate || j.scheduledFor);
  const data = {
    scheduledDate: dateStr,
    scheduledWindow: win,
    scheduledFor: null,
    reminderSent: false,
  };
  if (["new", "quoted"].includes(j.status)) data.status = "scheduled";
  await saveJob(id, data);
  const label = scheduleLabel(dateStr, win);
  await pushSms(
    j,
    hadSchedule
      ? `Schedule update from Bronco Plumbing: your ${j.service.toLowerCase()} is now set for ${label}. If that doesn't work, call or text (682) 540-5053 and we'll find a better time.`
      : `You're scheduled with Bronco Plumbing for ${label}. We'll text you when we're on the way. Need to change it? (682) 540-5053.`,
    toasts
  );
  return {};
}

async function nudgeRunOrder({ id, dir }) {
  const job = await prisma.job.findUnique({ where: { id }, select: { assignedTo: true } });
  if (!job?.assignedTo) return {};
  const list = await prisma.job.findMany({
    where: { assignedTo: job.assignedTo, status: { in: ["scheduled", "in_progress"] } },
    orderBy: { sortOrder: "asc" },
  });
  const i = list.findIndex((x) => x.id === id);
  const k = i + dir;
  if (i < 0 || k < 0 || k >= list.length) return {};
  await prisma.job.update({ where: { id: list[i].id }, data: { sortOrder: list[k].sortOrder || 0 } });
  await prisma.job.update({ where: { id: list[k].id }, data: { sortOrder: list[i].sortOrder || 0 } });
  await bumpRunOrderTs();
  return {};
}

async function setJobValue({ id, value }) {
  await saveJob(id, { value: Math.max(0, Number(value) || 0) }).catch(() => {});
  return {};
}

async function setMaterialsCost({ id, value }) {
  await saveJob(id, { materialsCost: Math.max(0, Number(value) || 0) }).catch(() => {});
  return {};
}

// Crew-only. Whether sales tax is added to this job's Stripe invoices. An
// invoice already issued keeps the tax treatment it was issued with; the flag
// applies to the next one, which is why the UI warns when one exists.
async function setJobTaxable({ id, taxable }) {
  await saveJob(id, { taxable: Boolean(taxable) }).catch(() => {});
  return {};
}

async function setJobCoords({ id, coords }) {
  if (!Array.isArray(coords) || coords.length !== 2) return {};
  await saveJob(id, { coords: [Number(coords[0]), Number(coords[1])] }).catch(() => {});
  return {};
}

/* ---------- tech status / GPS ---------- */

async function onMyWay({ id }, ctx, toasts) {
  const j = await getJob(id);
  if (!j) return {};
  await saveJob(id, {
    enroute: true,
    status: "scheduled",
    tracking: { startedAt: Date.now(), durationMin: 14 },
  });
  await pushSms(j, await onMyWaySms(j, ctx.origin), toasts);
  return {};
}

async function startJob({ id }) {
  await saveJob(id, { enroute: false, status: "in_progress", liveLocation: null }).catch(() => {});
  return {};
}

async function completeJob({ id, photoUrl, photoUrls, videoUrl, signatureUrl, checklist }, _ctx, toasts) {
  const j = await getJob(id);
  if (!j) return {};
  const safe = (u) =>
    typeof u === "string" && u.startsWith("https://") && u.length < 500 ? u : null;
  // Two-step closeout: the tech's private step sends the photo set + which
  // accountability boxes were actually checked; the customer's step signs.
  const photos = (Array.isArray(photoUrls) ? photoUrls : [photoUrl])
    .map(safe)
    .filter(Boolean)
    .slice(0, 12);
  await saveJob(id, {
    status: "done",
    enroute: false,
    liveLocation: null,
    completion: {
      photo: photos.length > 0,
      photoUrl: photos[0] || null,
      photoUrls: photos,
      videoUrl: safe(videoUrl),
      checklist: Array.isArray(checklist) ? checklist.slice(0, 12).map((c) => cleanStr(c, 80)) : null,
      // The customer's actual drawn signature. Null when the blob upload
      // failed or the job was closed from the board rather than the pad —
      // the timestamped record below stands either way.
      signatureUrl: safe(signatureUrl),
      signedBy: j.customer.name,
      disclaimer: "By signing, I confirm the job has been completed and I am satisfied with the work.",
      ts: dateTime(),
      tsMs: Date.now(),
    },
  });
  await pushSms(
    j,
    `All wrapped up at your place! ${(await techNameOf(j.assignedTo)) || "Your tech"} finished the ${j.service.toLowerCase()} and left everything clean. Thanks for trusting Bronco Plumbing.`,
    toasts
  );
  await pushNotif(`Job done: ${j.customer.name} (${j.customer.city}), ready to invoice.`, toasts);
  return {};
}

async function updateLiveLocation({ id, loc }) {
  if (!loc || !Number.isFinite(loc.lat) || !Number.isFinite(loc.lng)) return {};
  await saveJob(id, {
    liveLocation: {
      lat: loc.lat,
      lng: loc.lng,
      heading: Number.isFinite(loc.heading) ? loc.heading : null,
      speed: Number.isFinite(loc.speed) ? loc.speed : null,
      accuracy: loc.accuracy || null,
      ts: Date.now(),
    },
  }).catch(() => {});
  return {};
}

/* ---------- quotes ---------- */

async function sendQuote({ id, quote }, ctx, toasts) {
  const j = await getJob(id);
  if (!j) return {};
  const renegotiated = j.quote?.status === "approved";
  const data = { quote: { ...quote, status: "sent", sentAtTs: Date.now() } };
  await saveJob(id, data);
  await pushSms(
    j,
    renegotiated
      ? `Updated quote from Bronco Plumbing after our conversation. Review and re-approve the new price here: ${ctx.origin}/quote/${j.publicToken}`
      : `Your quote from Bronco Plumbing is ready. Review and approve here: ${ctx.origin}/quote/${j.publicToken}`,
    toasts
  );
  return {};
}

async function sendQuoteFollowUp({ id }, ctx, toasts) {
  const j = await getJob(id);
  if (!j?.quote || j.quote.status !== "sent") return {};
  await saveJob(id, {
    quote: { ...j.quote, followUps: (j.quote.followUps || 0) + 1, lastFollowUp: time() },
  });
  await pushSms(
    j,
    `Just checking in from Bronco Plumbing. Your ${j.service.toLowerCase()} quote is ready whenever you are: ${ctx.origin}/quote/${j.publicToken}. Questions? Call or text (682) 540-5053.`,
    toasts
  );
  return {};
}

async function setCustomerAddOn({ id, enabled }) {
  const j = await getJob(id);
  if (!j?.quote?.addOn) return {};
  await saveJob(id, { quote: { ...j.quote, addOn: { ...j.quote.addOn, enabled: Boolean(enabled) } } });
  return {};
}

// What we can honestly say about a signature after the fact: who typed the
// name, when (both human-readable and machine-readable), from what address
// and on what device. A customer signing a public link has no session, so
// /api/actions writes them no AuditLog row and this is the whole record.
function signingEvidence(ctx) {
  return {
    signedAt: dateTime(),
    signedAtTs: Date.now(),
    signedIp: ctx?.signing?.ip || null,
    signedUserAgent: ctx?.signing?.userAgent || null,
  };
}

async function approveQuoteInner(j, signedName, ctx, toasts) {
  const total = jobTotal({ ...j, quote: j.quote });
  const quote = {
    ...j.quote,
    status: "approved",
    signedBy: signedName,
    // signedAtTs is also the machine-readable twin the tech scoreboards use
    // to bucket sold revenue into months and years.
    ...signingEvidence(ctx),
  };
  const data = { quote, status: "scheduled" };
  if (!j.scheduledDate && !j.scheduledFor) {
    data.scheduledDate = chicagoToday(1);
    data.scheduledWindow = "8-10 AM";
  }
  const scheduledFor = data.scheduledDate
    ? scheduleLabel(data.scheduledDate, data.scheduledWindow)
    : j.scheduledDate
      ? scheduleLabel(j.scheduledDate, j.scheduledWindow)
      : j.scheduledFor;
  await pushNotif(`${signedName} signed & approved the ${j.service} quote (${fmtMoney(total)}).`, toasts);
  if (quote.depositPct && j.depositInvoice?.status !== "paid") {
    const dep = Math.round((total * quote.depositPct) / 100);
    data.depositInvoice = { amount: dep, status: "pending", ts: time(), tsMs: Date.now() };
    await saveJob(j.id, data);
    const savedJob = await getJob(j.id);
    let invoice = savedJob.depositInvoice;
    try {
      invoice = await ensureStripeHostedInvoice(savedJob, "deposit", dep);
    } catch (error) {
      console.error("Stripe deposit invoice creation failed", { jobId: j.id, message: error?.message });
      await pushNotif(`Stripe could not create ${j.customer.name}'s deposit invoice yet. The payment page will retry.`, toasts);
    }
    if (invoice?.hostedUrl) {
      await pushSms(
        savedJob,
        `You're booked for ${scheduledFor}! Your ${quote.depositPct}% deposit invoice (${fmtMoney(dep)}) is ready. View and pay securely through Stripe: ${invoice.hostedUrl}. Balance due on completion.`,
        toasts
      );
    } else {
      await pushSms(
        savedJob,
        `You're booked with Bronco Plumbing for ${scheduledFor}! We'll send your deposit invoice separately.`,
        toasts
      );
    }
  } else {
    await saveJob(j.id, data);
    await pushSms(
      { ...j, ...data },
      `You're booked with Bronco Plumbing for ${scheduledFor}! We'll text you a reminder before your appointment and again when we're on the way.`,
      toasts
    );
  }
}

async function approveQuote({ id, signedName, option }, ctx, toasts) {
  const j = await getJob(id);
  if (!j?.quote || typeof signedName !== "string" || signedName.trim().length < 3) return {};
  // A customer double-tap must not create a second live Stripe deposit invoice.
  if (j.quote.status === "approved") return {};
  if (j.quote.options?.length && Number.isInteger(option)) {
    j.quote.selectedOption = Math.max(0, Math.min(option, j.quote.options.length - 1));
  }
  await approveQuoteInner(j, signedName.trim().slice(0, 80), ctx, toasts);
  return {};
}

/* ---------- contracts ---------- */

async function saveContract({ id, details }) {
  const j = await getJob(id);
  if (!j || j.contract?.status === "signed") return {};
  await saveJob(id, {
    contract: { ...(j.contract || {}), ...details, status: j.contract?.status || "draft", updatedAt: time() },
  });
  return {};
}

async function sendContract({ id, details }, ctx, toasts) {
  const j = await getJob(id);
  if (!j || j.contract?.status === "signed") return {};
  await saveJob(id, {
    contract: { ...(j.contract || {}), ...details, status: "sent", sentAt: time() },
  });
  await pushSms(
    j,
    `Your service agreement from Bronco Plumbing is ready. Review and sign here: ${ctx.origin}/contract/${j.publicToken}`,
    toasts
  );
  return {};
}

async function signContract({ id, signedName }, ctx, toasts) {
  const j = await getJob(id);
  if (!j?.contract || j.contract.status === "signed") return {};
  if (typeof signedName !== "string" || signedName.trim().length < 3) return {};
  const name = signedName.trim().slice(0, 80);
  await saveJob(id, {
    contract: { ...j.contract, status: "signed", signedBy: name, ...signingEvidence(ctx) },
  });
  await pushNotif(`${name} signed the service agreement for ${j.service}.`, toasts);
  const fresh = await getJob(id);
  if (quoteItems(fresh.quote).length && fresh.quote.status !== "approved") {
    await approveQuoteInner(fresh, name, ctx, toasts);
  }
  return {};
}

/* ---------- invoices / payments ---------- */

async function ensureStripeCustomer(job) {
  if (job.customer.stripeCustomerId) {
    await updateStripeCustomer(job.customer.stripeCustomerId, job.customer);
    return job.customer.stripeCustomerId;
  }
  const stripeCustomer = await createStripeCustomer(job.customer);
  await prisma.customer.update({
    where: { id: job.customer.id },
    data: { stripeCustomerId: stripeCustomer.id },
  });
  job.customer.stripeCustomerId = stripeCustomer.id;
  return stripeCustomer.id;
}

function invoiceVersion(job, kind, source, amount) {
  const base = String(
    source?.tsMs ||
      (kind === "deposit" ? job.quote?.signedAtTs : null) ||
      `${amount}-${job.createdAt?.getTime?.() || "legacy"}`
  );
  const emailFingerprint = createHash("sha256")
    .update(normalizeEmail(job.customer?.email) || "missing-email")
    .digest("hex")
    .slice(0, 12);
  // The tax decision is part of the invoice's identity. Without this, turning
  // the toggle on and re-issuing produces the same idempotency key, so Stripe
  // hands back the original untaxed invoice and the change silently does
  // nothing. The rate id is included too, so a rate change also re-issues.
  const tax = job.taxable ? `t${stripeTaxRateId().slice(-8) || "none"}` : "t0";
  return `${base}-${emailFingerprint}-${tax}`.slice(0, 80);
}

// requireEmail is true for every path that hands the customer a hosted
// invoice link, because Stripe emails those and an invoice nobody can receive
// is worse than a refusal. Collecting a card in person sends nothing, so that
// path passes false rather than turning a tech away at the door over an email
// address the customer never gave. If Stripe itself insists, its own error
// still surfaces.
async function ensureStripeHostedInvoice(job, kind, amount, { requireEmail = true } = {}) {
  const field = kind === "deposit" ? "depositInvoice" : "invoice";
  const source = job[field];
  if (!source || source.status !== "pending") return source || null;
  if (source.hostedUrl && source.stripeInvoiceId) return source;
  if (!stripeInvoiceConfigured()) throw new Error("Stripe invoicing is not configured");
  if (requireEmail && !normalizeEmail(job.customer?.email)) {
    throw new Error("A valid customer billing email is required for Stripe invoicing");
  }

  const version = invoiceVersion(job, kind, source, amount);
  const customerId = await ensureStripeCustomer(job);
  const stripeInvoice = await createStripeInvoice({ customerId, job, kind, amount, version });
  await createStripeInvoiceItem({
    customerId,
    invoiceId: stripeInvoice.id,
    job,
    kind,
    amount,
    version,
  });
  const finalized = await finalizeStripeInvoice({
    invoiceId: stripeInvoice.id,
    jobId: job.id,
    kind,
    version,
  });
  if (!finalized.hosted_invoice_url) throw new Error("Stripe finalized the invoice without a hosted URL");

  const fresh = await getJob(job.id);
  const saved = {
    ...(fresh[field] || source),
    stripeInvoiceId: finalized.id,
    stripeStatus: finalized.status,
    stripeNumber: finalized.number || null,
    hostedUrl: finalized.hosted_invoice_url,
    pdfUrl: finalized.invoice_pdf || null,
    stripeVersion: version,
  };
  await saveJob(job.id, { [field]: saved });
  return saved;
}

function invoicePayUrl(invoice, job, origin) {
  return invoice?.hostedUrl || `${origin}/pay/${job.publicToken}`;
}

async function markDepositPaid({ id, method }, ctx, toasts) {
  const j = await getJob(id);
  if (!j?.depositInvoice || j.depositInvoice.status === "paid") return {};
  let stripeStatus = j.depositInvoice.stripeStatus;
  if (j.depositInvoice.stripeInvoiceId) {
    if (!stripeInvoiceConfigured()) {
      throw new Error("Stripe invoice key is required to void the open deposit invoice");
    }
    const voided = await voidStripeInvoice({
      invoiceId: j.depositInvoice.stripeInvoiceId,
      jobId: j.id,
      kind: "deposit",
    });
    stripeStatus = voided.status || "void";
  }
  await saveJob(id, {
    depositInvoice: { ...j.depositInvoice, status: "paid", stripeStatus },
  });
  await prisma.payment.create({
    data: {
      jobId: j.id,
      kind: "deposit",
      method: typeof method === "string" ? method.slice(0, 20) : "on-site",
      amount: j.depositInvoice.amount,
      recordedBy: ctx.user || "customer",
    },
  });
  await pushNotif(`Deposit paid: ${j.customer.name}, ${fmtMoney(j.depositInvoice.amount)}.`, toasts);
  return {};
}

async function sendInvoice({ id, email }, ctx, toasts) {
  let j = await getJob(id);
  if (!j) return {};
  const billingEmail = normalizeEmail(
    typeof email === "string" ? email : j.customer.email
  );
  if (!billingEmail) {
    toasts.push({
      kind: "notif",
      body: "Add a valid customer billing email before sending a Stripe invoice.",
    });
    return { result: { status: "email_required" } };
  }
  if (j.customer.email !== billingEmail) {
    await prisma.customer.update({
      where: { id: j.customer.id },
      data: { email: billingEmail },
    });
    j = await getJob(id);
  }
  const depositPaid = j.depositInvoice?.status === "paid" ? j.depositInvoice.amount : 0;
  const amount = j.invoice?.status === "pending" ? j.invoice.amount : Math.max(0, jobTotal(j) - depositPaid);
  if (amount <= 0) return {};
  if (!j.invoice || j.invoice.status !== "pending") {
    await saveJob(id, { invoice: { amount, status: "pending", ts: time(), tsMs: Date.now() } });
    j = await getJob(id);
  }
  let invoice = j.invoice;
  try {
    invoice = await ensureStripeHostedInvoice(j, "final", amount);
  } catch (error) {
    console.error("Stripe final invoice creation failed", { jobId: j.id, message: error?.message });
    await pushNotif(`Stripe could not create ${j.customer.name}'s invoice yet. The payment page will retry.`, toasts);
    return { result: null };
  }
  await pushSms(
    j,
    `Here's your invoice from Bronco Plumbing for ${fmtMoney(amount)}. View and pay securely through Stripe: ${invoicePayUrl(invoice, j, ctx.origin)}`,
    toasts
  );
  return { result: invoice?.hostedUrl || null };
}

async function markPaid({ id, method }, ctx, toasts) {
  const j = await getJob(id);
  if (!j || j.status === "paid") return {};
  let stripeStatus = j.invoice?.stripeStatus;
  if (j.invoice?.stripeInvoiceId) {
    if (!stripeInvoiceConfigured()) {
      throw new Error("Stripe invoice key is required to void the open final invoice");
    }
    const voided = await voidStripeInvoice({
      invoiceId: j.invoice.stripeInvoiceId,
      jobId: j.id,
      kind: "final",
    });
    stripeStatus = voided.status || "void";
  }
  const invoice = j.invoice ? { ...j.invoice, status: "paid", stripeStatus } : j.invoice;
  await saveJob(id, {
    invoice,
    status: "paid",
    // Opens the survey window. The customer's reply is matched back to this
    // job in recordInboundSms; see smsReviewAsk().
    review: { ...(j.review || {}), askedAt: new Date().toISOString() },
  });
  await prisma.payment.create({
    data: {
      jobId: j.id,
      kind: "final",
      method: typeof method === "string" ? method.slice(0, 20) : "on-site",
      amount: j.invoice?.amount || jobTotal(j),
      recordedBy: ctx.user || "customer",
    },
  });
  await pushNotif(
    `Payment received: ${j.customer.name}, ${fmtMoney(j.invoice?.amount || jobTotal(j))}.`,
    toasts
  );
  await pushSms(j, smsReviewAsk(), toasts);
  return {};
}

// Public payment-page fallback. Normally sendInvoice/quote approval creates
// the Stripe invoice before the SMS leaves; this idempotently repairs older
// invoices or a transient Stripe failure when the customer taps the link.
// What the in-person card form needs: the client secret of the PaymentIntent
// that Stripe attached to this job's open invoice. Paying through it settles
// that invoice, so the existing invoice.paid webhook is still the only thing
// that marks the job paid and Payment.stripeId still makes a double-count
// impossible. The secret is fetched fresh every time rather than stored: it
// belongs to one intent and there is nothing to gain from a stale copy.
export async function getInvoicePaymentIntent(publicToken) {
  let job = await prisma.job.findUnique({
    where: { publicToken: String(publicToken).slice(0, 64) },
    include: { customer: true },
  });
  if (!job) return null;
  let kind =
    job.depositInvoice?.status === "pending"
      ? "deposit"
      : job.invoice?.status === "pending"
        ? "final"
        : null;

  if (!kind) {
    // Nothing pending is usually "already paid", but on a job the tech just
    // quoted at the kitchen table there is simply no invoice yet. Raise one
    // here rather than making them send an invoice text to themselves first
    // — the whole point is collecting before anyone leaves. Same amount
    // arithmetic as sendInvoice; the only difference is nothing is texted.
    if (job.status === "paid" || job.invoice?.status === "paid") return { paid: true };
    const depositPaid = job.depositInvoice?.status === "paid" ? job.depositInvoice.amount : 0;
    const amount = Math.max(0, jobTotal(job) - depositPaid);
    if (amount <= 0) return { paid: true };
    await saveJob(job.id, { invoice: { amount, status: "pending", ts: time(), tsMs: Date.now() } });
    job = await getJob(job.id);
    kind = "final";
  }

  const source = kind === "deposit" ? job.depositInvoice : job.invoice;
  const invoice = await ensureStripeHostedInvoice(job, kind, source.amount, { requireEmail: false });
  if (!invoice?.stripeInvoiceId) return { paid: false, kind, clientSecret: null };

  const fromStripe = await retrieveStripeInvoice(invoice.stripeInvoiceId);
  // Someone may have paid the hosted link while the tech stood there.
  if (fromStripe?.status === "paid") return { paid: true };

  return {
    paid: false,
    kind,
    amount: source.amount,
    clientSecret: confirmationSecretOf(fromStripe),
  };
}

// Keeping a card on file as security. The tech collects it before starting
// work, so a customer cannot take the job and then decline to pay for it.
// Nothing is charged here — this only stores the card at Stripe and the
// customer's permission to use it when the work is done.
export async function startCardOnFileSetup(jobId) {
  const job = await getJob(jobId);
  if (!job) return null;
  if (job.cardOnFile?.paymentMethodId) {
    return { alreadyOnFile: true, card: shapeCardOnFile(job.cardOnFile) };
  }
  const customerId = await ensureStripeCustomer(job);
  const intent = await createStripeSetupIntent({ customerId, jobId: job.id });
  if (!intent?.client_secret) throw new Error("Stripe did not return a setup secret");
  return { alreadyOnFile: false, clientSecret: intent.client_secret };
}

// Only ever the harmless half of a card: brand, last four, expiry. Enough for
// the crew to say "the Visa ending 4242" and nothing a thief could use.
function shapeCardOnFile(card) {
  if (!card) return null;
  return {
    brand: card.brand || null,
    last4: card.last4 || null,
    expMonth: card.expMonth || null,
    expYear: card.expYear || null,
    authorizedBy: card.authorizedBy || null,
    authorizedAt: card.authorizedAt || null,
    chargedAt: card.chargedAt || null,
  };
}

// Called once the customer has entered the card and typed their name. The
// authorisation is the whole point of the record: an off-session charge needs
// the customer's prior permission, so who agreed, when, and from where is
// stored next to the card it applies to.
async function saveCardOnFile({ id, paymentMethodId, authorizedBy }, ctx, toasts) {
  const job = await getJob(id);
  if (!job) return {};
  const pmId = cleanStr(paymentMethodId, 80);
  const name = cleanStr(authorizedBy, 80);
  if (!pmId || name.length < 3) return {};

  let pm = null;
  try {
    pm = await retrieveStripePaymentMethod(pmId);
  } catch (error) {
    console.error("Card on file lookup failed", { jobId: id, message: error?.message });
    toasts.push({ kind: "error", body: "Stripe could not confirm that card. Try again." });
    return {};
  }

  const evidence = signingEvidence(ctx);
  await saveJob(id, {
    cardOnFile: {
      paymentMethodId: pmId,
      brand: pm?.card?.brand || null,
      last4: pm?.card?.last4 || null,
      expMonth: pm?.card?.exp_month || null,
      expYear: pm?.card?.exp_year || null,
      authorizedBy: name,
      authorizedAt: evidence.signedAt,
      authorizedAtTs: evidence.signedAtTs,
      authorizedIp: evidence.signedIp,
      authorizedUserAgent: evidence.signedUserAgent,
    },
  });
  await pushNotif(
    `${name} put a ${pm?.card?.brand || "card"} ending ${pm?.card?.last4 || "????"} on file for the ${job.service} job.`,
    toasts
  );
  toasts.push({ kind: "ok", body: "Card held. Nothing charged yet." });
  return {};
}

// The customer takes the card back off file. Detaching at Stripe is what
// actually matters; clearing our row alone would leave it usable.
async function removeCardOnFile({ id }, _ctx, toasts) {
  const job = await getJob(id);
  if (!job?.cardOnFile?.paymentMethodId) return {};
  try {
    await detachStripePaymentMethod(job.cardOnFile.paymentMethodId);
  } catch (error) {
    console.error("Card detach failed", { jobId: id, message: error?.message });
  }
  await saveJob(id, { cardOnFile: null });
  toasts.push({ kind: "ok", body: "Card removed." });
  return {};
}

// Charge what was agreed, against the card the customer authorised. Paying
// the invoice rather than the card keeps invoice.paid the single source of
// truth, so this cannot double-count against the texted payment link.
async function chargeCardOnFile({ id }, _ctx, toasts) {
  let job = await getJob(id);
  if (!job) return {};
  const card = job.cardOnFile;
  if (!card?.paymentMethodId) {
    toasts.push({ kind: "error", body: "No card on file for this job." });
    return {};
  }
  if (job.status === "paid" || job.invoice?.status === "paid") {
    toasts.push({ kind: "notif", body: "This job is already paid." });
    return {};
  }

  // Raise the invoice if the job was quoted but never invoiced, the same way
  // the in-person card form does, so the crew is never told to go and press
  // another button first.
  if (job.invoice?.status !== "pending") {
    const depositPaid = job.depositInvoice?.status === "paid" ? job.depositInvoice.amount : 0;
    const amount = Math.max(0, jobTotal(job) - depositPaid);
    if (amount <= 0) {
      toasts.push({ kind: "error", body: "Add a price to this job before charging the card." });
      return {};
    }
    await saveJob(id, { invoice: { amount, status: "pending", ts: time(), tsMs: Date.now() } });
    job = await getJob(id);
  }

  let invoice;
  try {
    invoice = await ensureStripeHostedInvoice(job, "final", job.invoice.amount, { requireEmail: false });
  } catch (error) {
    console.error("Card on file invoice failed", { jobId: id, message: error?.message });
    toasts.push({ kind: "error", body: error?.message || "Stripe could not prepare the invoice." });
    return {};
  }
  if (!invoice?.stripeInvoiceId) {
    toasts.push({ kind: "error", body: "Stripe has no invoice to charge yet." });
    return {};
  }

  try {
    await payStripeInvoiceWithMethod({
      invoiceId: invoice.stripeInvoiceId,
      paymentMethodId: card.paymentMethodId,
      jobId: job.id,
    });
  } catch (error) {
    // A declined card is the normal bad case, not an outage. Say so plainly
    // and leave the job unpaid so the crew can ask for another way to pay.
    console.error("Card on file charge failed", { jobId: id, message: error?.message });
    await pushNotif(`Card on file declined for ${job.customer.name} (${job.service}).`, toasts);
    toasts.push({ kind: "error", body: "That card was declined. Ask for another payment method." });
    return {};
  }

  // The invoice.paid webhook is what marks the job paid and writes the
  // Payment row. Recording the attempt here would risk counting it twice.
  await saveJob(id, { cardOnFile: { ...card, chargedAt: new Date().toISOString() } });
  toasts.push({ kind: "ok", body: `Charged the ${card.brand || "card"} ending ${card.last4 || "????"}.` });
  return {};
}

export async function getOrCreateHostedInvoice(publicToken) {
  const job = await prisma.job.findUnique({
    where: { publicToken: String(publicToken).slice(0, 64) },
    include: { customer: true },
  });
  if (!job) return null;
  const kind =
    job.depositInvoice?.status === "pending"
      ? "deposit"
      : job.invoice?.status === "pending"
        ? "final"
        : null;
  if (!kind) return { paid: true };
  const source = kind === "deposit" ? job.depositInvoice : job.invoice;
  const invoice = await ensureStripeHostedInvoice(job, kind, source.amount);
  return { paid: false, kind, url: invoice?.hostedUrl || null };
}

// Signed Stripe invoice.paid events land here. The Stripe invoice ID is
// unique in Payment, so webhook retries can never double-count revenue.
export async function recordStripeInvoicePaid(stripeInvoice) {
  const jobId = stripeInvoice?.metadata?.bronco_job_id;
  const kind = stripeInvoice?.metadata?.bronco_payment_kind;
  const stripeId = stripeInvoice?.id;
  if (!jobId || !stripeId || !["deposit", "final"].includes(kind)) {
    return { applied: false, reason: "not-bronco" };
  }
  if (String(stripeInvoice.currency || "").toLowerCase() !== "usd") {
    return { applied: false, reason: "currency-mismatch" };
  }

  // Any positive whole number of cents. This used to insist on a multiple of
  // 100, which was true of every sale the app had ever taken and stops being
  // true the moment sales tax is switched on: a taxed invoice settles at
  // something like $1,342.35, and the webhook would have rejected it, left
  // the job unpaid, and said so only in a reconciliation notice.
  const amountCents = Number(stripeInvoice.amount_paid);
  if (!Number.isInteger(amountCents) || amountCents <= 0) {
    return { applied: false, reason: "amount-invalid" };
  }
  const amount = amountCents / 100;
  const subtotalCents = Number(stripeInvoice.subtotal);

  const result = await prisma.$transaction(async (tx) => {
    const existing = await tx.payment.findUnique({ where: { stripeId } });
    if (existing) return { applied: false, reason: "duplicate" };

    const job = await tx.job.findUnique({ where: { id: jobId }, include: { customer: true } });
    if (!job) return { applied: false, reason: "job-missing" };
    const field = kind === "deposit" ? "depositInvoice" : "invoice";
    const source = job[field];
    if (!source || source.status === "paid" || job.status === "paid") {
      return { applied: false, reason: "already-paid" };
    }
    if (source.stripeInvoiceId && source.stripeInvoiceId !== stripeId) {
      return { applied: false, reason: "invoice-mismatch" };
    }
    // Check what we control: the line item we put on the invoice. Comparing
    // against amount_paid was the second thing tax would have broken, because
    // what Stripe collects includes tax and what we stored never did.
    //
    // subtotal is the sum of the line amounts, so it equals our figure under
    // an exclusive rate (tax added on top) and under an inclusive one (tax
    // carved out of the same total) alike. Older invoices with no subtotal
    // fall back to the original equality, which held before tax existed.
    const expectedCents = Math.round(Number(source.amount) * 100);
    const comparableCents = Number.isInteger(subtotalCents) ? subtotalCents : amountCents;
    if (comparableCents !== expectedCents) {
      return {
        applied: false,
        reason: "amount-mismatch",
        expected: source.amount,
        received: comparableCents / 100,
      };
    }

    const paidAt = new Date().toISOString();
    const data = {
      [field]: {
        ...source,
        status: "paid",
        stripeStatus: "paid",
        stripeInvoiceId: stripeId,
        stripeNumber: stripeInvoice.number || source.stripeNumber || null,
        hostedUrl: stripeInvoice.hosted_invoice_url || source.hostedUrl || null,
        pdfUrl: stripeInvoice.invoice_pdf || source.pdfUrl || null,
        paidAt,
      },
    };
    if (kind === "final") {
      data.status = "paid";
      data.review = { ...(job.review || {}), askedAt: paidAt };
    }

    await tx.job.update({ where: { id: job.id }, data });
    await tx.payment.create({
      data: {
        jobId: job.id,
        kind: kind === "deposit" ? "deposit" : "final",
        method: "stripe",
        // amount stays whole dollars for everything that reads it directly;
        // amountCents is the figure that actually left the customer's card.
        amount: Math.round(amount),
        amountCents,
        status: "succeeded",
        stripeId,
        note: stripeInvoice.number ? `Stripe invoice ${stripeInvoice.number}` : "Stripe hosted invoice",
        recordedBy: "stripe-webhook",
      },
    });
    return { applied: true, kind, job };
  });

  if (!result.applied) return result;
  const toasts = [];
  await pushNotif(
    `${result.kind === "deposit" ? "Deposit" : "Payment"} received through Stripe: ${result.job.customer.name}, ${fmtMoney(amount)}.`,
    toasts
  );
  if (result.kind === "final") await pushSms(result.job, smsReviewAsk(), toasts);
  return { applied: true };
}

/* ---------- intake ---------- */

function cleanStr(v, max = 200) {
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}

async function findOrCreateCustomer(form) {
  // Store E.164 so dedupe and inbound-SMS matching are exact; a number that
  // doesn't normalize (foreign, partial) is kept raw rather than dropped.
  // Lookup also tries the raw form to catch rows written before the
// Two names on the same phone number: the same person, or two people?
// Compared case- and punctuation-insensitively, and a name that is a
// leading run of words of the other counts as the same person, so "Joe"
// matches "Joe Smith" but never "Joe Bloggs" against "Joanne Smith".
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

  // normalize_customer_phone backfill has run.
  const rawPhone = cleanStr(form.phone, 30);
  const phone = normalizePhone(rawPhone) || rawPhone;
  const email = cleanStr(form.email, 120).toLowerCase();
  const validEmail = /.+@.+\..+/.test(email) ? email : null;
  // Consent only counts when there's an address to consent with; an address
  // alone never opts anyone into marketing.
  const emailConsent = Boolean(validEmail && form.emailConsent);
  // Matching on phone alone used to hand back whoever was already on file and
  // silently discard the name just typed: book a job for Chase from a number
  // saved under Joe and the job landed on Joe, with nothing to show for it.
  //
  // In plumbing one number really can belong to two people — Colton raised
  // landlord and tenant himself — so a different name now means a different
  // customer. A shortened or lengthened version of the same name ("Joe" for
  // "Joe Smith") is still the same person, which is what keeps this from
  // spawning a duplicate every time someone drops a surname.
  const candidates = phone
    ? await prisma.customer.findMany({ where: { phone: { in: [...new Set([phone, rawPhone])] } } })
    : [];
  const typedName = cleanStr(form.name, 80);
  const existing = candidates.find((c) => samePerson(c.name, typedName)) || null;
  if (existing) {
    if (validEmail && (existing.email !== validEmail || (emailConsent && !existing.emailConsent))) {
      return prisma.customer.update({
        where: { id: existing.id },
        data: { email: validEmail, emailConsent: existing.emailConsent || emailConsent },
      });
    }
    return existing;
  }
  return prisma.customer.create({
    data: {
      name: cleanStr(form.name, 80),
      phone,
      address: cleanStr(form.address, 120),
      city: cleanStr(form.city, 60),
      email: validEmail,
      emailConsent,
    },
  });
}

async function createManualJob({ form }, _ctx, toasts) {
  if (!form || cleanStr(form.name).length < 2) return {};
  const customer = await findOrCreateCustomer(form);
  const assignedTo = form.assignedTo && (await isTech(form.assignedTo)) ? form.assignedTo : null;
  const schedDate =
    typeof form.scheduleDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(form.scheduleDate)
      ? form.scheduleDate
      : null;
  const job = await prisma.job.create({
    data: {
      service: cleanStr(form.service, 80) || "Service call",
      desc: cleanStr(form.desc, 1000),
      status: schedDate ? "scheduled" : "new",
      bookedAt: schedDate && !(Boolean(form.test) || looksLikeTest(form.name)) ? new Date() : null,
      source: normalizeSource(cleanStr(form.source, 40)) || "Call",
      lsaLeadId: cleanLsaLeadId(form.lsaLeadId) || null,
      isTest: Boolean(form.test) || looksLikeTest(form.name),
      urgent: Boolean(form.urgent),
      value: Math.max(0, Number(form.value) || 0),
      scheduledDate: schedDate,
      scheduledWindow: schedDate ? cleanStr(form.scheduleWindow, 20) || null : null,
      assignedTo,
      sortOrder: assignedTo ? await nextSortOrder(assignedTo) : null,
      coords: [32.86 + Math.random() * 0.08, -97.32 + Math.random() * 0.08],
      fresh: true,
      messages: [],
      customerId: customer.id,
    },
    include: { customer: true },
  });
  if (assignedTo) await bumpRunOrderTs();
  await pushNotif(
    `New job added: ${customer.name} (${customer.city}), ${job.service.toLowerCase()}.`,
    toasts
  );
  if (form.textConfirm && schedDate) {
    await pushSms(
      job,
      `You're scheduled with Bronco Plumbing for ${scheduleLabel(schedDate, job.scheduledWindow)}. We'll text you when we're on the way. Need to change it? (682) 540-5053.`,
      toasts
    );
  }
  return { result: job.id };
}

function clickIds(form) {
  const gclid = cleanClickId(form.gclid);
  if (gclid) return { gclid };
  const gbraid = cleanClickId(form.gbraid);
  if (gbraid) return { gbraid };
  const wbraid = cleanClickId(form.wbraid);
  return wbraid ? { wbraid } : {};
}

async function createBookingJob({ form }, _ctx, toasts) {
  if (!form || cleanStr(form.name).length < 2 || cleanStr(form.phone, 30).length < 7) return {};
  const customer = await findOrCreateCustomer(form);
  const job = await prisma.job.create({
    data: {
      service: cleanStr(form.service, 80) || "Service call",
      desc: cleanStr(form.desc, 1000),
      status: "new",
      // Where the lead came from. The public /book page does not send one, so
      // it keeps the historical default. Integrations may spell the Google
      // sources loosely; normalizeSource folds them onto the canonical three.
      source: normalizeSource(cleanStr(form.source, 40)) || "Google",
      // The Google LSA lead id, when the relay has one. Matches the job back
      // to the LSA dashboard for disputes and per-lead billing.
      lsaLeadId: cleanLsaLeadId(form.lsaLeadId) || null,
      // Google Ads click id from the website form, so a booking can be
      // reported back to the Search campaign. Only one kind is ever kept.
      ...clickIds(form),
      // Test posts (Chase checking the relay) land on the board like any lead
      // but stay out of Reports. Flagged explicitly or by an obvious name.
      isTest: Boolean(form.test) || looksLikeTest(form.name),
      urgent: Boolean(form.urgent),
      requestedWindow: cleanStr(form.window, 40) || null,
      coords: [32.86 + Math.random() * 0.08, -97.32 + Math.random() * 0.08],
      fresh: true,
      messages: [],
      customerId: customer.id,
    },
    include: { customer: true },
  });
  await pushNotif(
    `New booking request from ${job.source}: ${customer.name} (${customer.city}), ${job.service.toLowerCase()}.${job.requestedWindow ? ` Wants ${job.requestedWindow.toLowerCase()}.` : ""}`,
    toasts
  );
  await notifyCrewSms(
    `Bronco Ops: new lead — ${customer.name} (${customer.city || "no city"}), ${job.service.toLowerCase()}${job.urgent ? " — URGENT" : ""}.`
  );
  // Only text a customer who actually opted in. The website form captures SMS
  // consent separately from the enquiry itself and passes the result here, so
  // a lead that arrives with smsConsent false is worked by phone instead. The
  // /book page collects consent in its own flow and sends true.
  //
  // Consent cannot be obtained retroactively, so defaulting to "text them" and
  // apologising later is not an option this can take.
  if (form.smsConsent !== false) {
    await pushSms(
      job,
      `Hi ${customer.name.split(" ")[0]}, this is Bronco Plumbing. Got your request! Colton will look it over and text you a firm quote shortly. We never price sight-unseen, so the number you get is the number you pay.`,
      toasts
    );
  }
  // Public /book flow: hand back the unguessable token, not the id, so the
  // follow-up setJobCoords call resolves through the public token path.
  return { result: job.publicToken };
}

/* ---------- texting ---------- */

// Compose box on the job thread. Crew-only (not in PUBLIC_OPS): with Twilio
// keys set this is a real text from the company number.
async function sendCustomerText({ id, body }, _ctx, toasts) {
  const text = cleanStr(body, 500);
  if (!text) return {};
  const j = await getJob(id);
  if (!j) return {};
  await pushSms(j, text, toasts, { auto: false });
  return {};
}

// Carrier-mandated opt-out keywords (Twilio enforces these carrier-side too;
// mirroring them keeps our own records honest).
const SMS_STOP_WORDS = new Set(["STOP", "STOPALL", "UNSUBSCRIBE", "CANCEL", "END", "QUIT"]);
const SMS_START_WORDS = new Set(["START", "YES", "UNSTOP"]);
// HELP is carrier-mandated and, unlike a normal auto-text, must be answered
// even for a number that has opted out — so the reply below goes straight
// through sendSms instead of pushSms, which suppresses sends to opt-outs.
// Wording tracks the SMS sections of /terms and /privacy on the client site;
// change them together.
const SMS_HELP_WORDS = new Set(["HELP", "INFO"]);

// Sent when a number that had opted out texts START/YES/UNSTOP. Declared as
// the opt-in message on the A2P campaign, so the two must stay in sync.
function smsOptInReply() {
  return "Bronco Plumbing: You're opted in to text updates about your job. Msg frequency varies. Msg & data rates may apply. Reply HELP for help, STOP to cancel.";
}

function smsHelpReply() {
  const num = formatPhone(process.env.TWILIO_NUMBER) || "(682) 540-5053";
  return `Bronco Plumbing: We text updates about your job (appointments, arrival, quotes, invoices). Msg frequency varies. Msg & data rates may apply. Help: ${num}. Reply STOP to cancel.`;
}

/* ---------- post-payment review survey ---------- */

// Colton's rule (25 Aug call): every paid job gets asked to rate the work, and
// only a top rating is handed the Google link. Anything less gets a callback
// promise and pings the crew instead — an unhappy customer should hear from
// Colton before they hear from a review form.
const REVIEW_TOP_RATING = 5;

// A rating request stays open for two weeks. Past that a stray "5" is just a
// text, not an answer to a survey nobody remembers being asked.
const REVIEW_REPLY_WINDOW_MS = 14 * 24 * 60 * 60 * 1000;

function smsReviewAsk() {
  return "Thanks for choosing Bronco Plumbing! Quick favor: how did we do today? Reply with a number from 1 to 5, where 5 is great.";
}

function smsReviewThanks(base) {
  return `That means a lot, thank you! If you have 30 seconds, a Google review is the biggest help you can give a small shop like ours: ${base}/review`;
}

function smsReviewApology() {
  return "Thanks for being straight with us. That is not the standard we hold ourselves to. Colton will reach out to you shortly to make it right.";
}

const RATING_WORDS = { ONE: 1, TWO: 2, THREE: 3, FOUR: 4, FIVE: 5 };

// Only a bare rating counts. "5 minutes out" or "3 of the faucets still drip"
// is a real message for the crew, not a survey answer, so anything carrying
// extra words falls through to the normal notify path.
function parseRating(text) {
  const t = String(text || "").trim().toUpperCase().replace(/[.!,]+$/, "");
  if (!t) return null;
  const stars = (t.match(/[★⭐]/gu) || []).length;
  if (stars >= 1 && stars <= REVIEW_TOP_RATING && !t.replace(/[★⭐\s]/gu, "")) return stars;
  const digit = t.match(/^([1-5])\s*(?:\/\s*5|STARS?|OUT OF 5)?$/);
  if (digit) return Number(digit[1]);
  const word = t.match(/^(ONE|TWO|THREE|FOUR|FIVE)\s*(?:STARS?)?$/);
  return word ? RATING_WORDS[word[1]] : null;
}

function awaitingRating(job) {
  const r = job?.review;
  if (!r?.askedAt || r.rating) return false;
  const asked = Date.parse(r.askedAt);
  return Number.isFinite(asked) && Date.now() - asked <= REVIEW_REPLY_WINDOW_MS;
}

// Records the rating and sends the branch the customer earned. The reply goes
// through pushSms so it lands on the job thread and still respects opt-outs.
// A low score also texts the crew, because Colton lives in his messages and
// not his inbox — an Ops notification alone would sit unread.
async function handleReviewReply(job, customer, rating, toasts) {
  await saveJob(job.id, {
    review: { ...(job.review || {}), rating, ratedAt: new Date().toISOString() },
  });
  const service = job.service.toLowerCase();
  const phone = formatPhone(customer.phone);
  const happy = rating >= REVIEW_TOP_RATING;
  await pushSms(
    { ...job, customer },
    happy ? smsReviewThanks(publicBase()) : smsReviewApology(),
    toasts
  );
  if (happy) {
    await pushNotif(`${customer.name} rated the ${service} job ${rating}/5. Google review link sent.`, toasts);
    return;
  }
  // Colton asked to get this as a text with the customer's info attached, so
  // he can call straight from the alert without opening Ops first.
  const where = [customer.address, customer.city].filter(Boolean).join(", ");
  await pushNotif(
    `${customer.name} rated the ${service} job ${rating}/5. No review link was sent. Call them: ${phone}.`,
    toasts
  );
  await notifyCrewSms(
    `Bronco Ops: ${customer.name} rated the ${service} job ${rating}/5. No review link was sent.\n${phone}\n${where || "no address on file"}\nJob: ${job.service}`
  );
}

// Looks up the sender across customers, tolerating pre-backfill rows.
async function customerByPhone(from) {
  const e164 = normalizePhone(from);
  if (!e164) return null;
  return prisma.customer.findFirst({
    where: { phone: { in: [...new Set([e164, cleanStr(from, 30)])] } },
    include: { jobs: { orderBy: { createdAt: "desc" } } },
  });
}

// Inbound text from the Twilio webhook (not an OPS entry — the webhook route
// calls it directly after signature verification). Matches the sender to a
// customer by normalized phone, lands the message on their most recent open
// job, and pings the crew. Unmatched senders still surface as a notification
// so a lead texting the company number cold is never silently dropped.
export async function recordInboundSms({ from, body, sid, media = [] }) {
  const toasts = []; // no browser session to toast; pushNotif still writes the row
  const text = cleanStr(body, 1000);
  const hasPhotos = media.length > 0;
  const summary = text || (hasPhotos ? `📷 ${media.length === 1 ? "Photo" : `${media.length} photos`}` : "");
  const quoted = summary.length > 200 ? `${summary.slice(0, 200)}…` : summary;
  const customer = await customerByPhone(from);
  const who = customer ? customer.name : formatPhone(from);

  // STOP/START bookkeeping. The message still lands on the thread below so
  // the crew can see the customer asked to stop. "YES"/"START" only counts as
  // an opt-in when the number is actually opted out — otherwise it's just a
  // customer answering a question ("Reply YES to confirm") and must flow
  // through the normal notify path.
  const e164 = normalizePhone(from);
  const keyword = text.replace(/[.!]+$/, "").trim().toUpperCase();
  const isStop = SMS_STOP_WORDS.has(keyword);
  const isHelp = !isStop && SMS_HELP_WORDS.has(keyword);
  const isStart =
    !isStop && SMS_START_WORDS.has(keyword) && e164 ? (await getSmsOptOuts()).has(e164) : false;
  if (e164 && (isStop || isStart)) {
    await setSmsOptOut(e164, isStop);
    // Confirm re-enrollment, after the opt-out row is cleared so the number is
    // eligible again. STOP gets no counterpart here on purpose: Twilio sends
    // the carrier-mandated opt-out confirmation itself, and texting someone who
    // just said stop is the one thing we must never do.
    if (isStart) {
      await sendSms({ to: e164, body: smsOptInReply() }).catch((e) =>
        console.error("opt-in reply failed:", e?.message)
      );
    }
    await pushNotif(
      isStop
        ? `${who} opted out of texts (STOP). Auto-texts to them are paused; calls only.`
        : `${who} opted back in to texts (START).`,
      toasts
    );
  }

  // Answered before the job lookup so an unknown number texting HELP still
  // gets a reply. A send failure is logged, never thrown — the inbound webhook
  // has to return 200 either way or Twilio retries the whole message.
  if (isHelp && e164) {
    await sendSms({ to: e164, body: smsHelpReply() }).catch((e) =>
      console.error("help reply failed:", e?.message)
    );
    await pushNotif(`${who} texted HELP. Auto-reply sent.`, toasts);
  }

  // A rating answer belongs to the job that asked for it, not to whatever is
  // open. The survey goes out on payment, so by then the job is "paid" and the
  // normal pick below would land the answer on an unrelated job.
  const rating = !isStop && !isStart && !isHelp ? parseRating(text) : null;
  const ratedJob = rating && customer ? customer.jobs.find(awaitingRating) : null;
  const job =
    ratedJob || (customer ? customer.jobs.find((j) => j.status !== "paid") || customer.jobs[0] : null);
  if (!job) {
    if (!isStop && !isStart && !isHelp) {
      await pushNotif(`Text from ${who}: “${quoted}” — no job on file, reply from your phone.`, toasts);
      await notifyCrewSms(`Bronco Ops: text from ${who}: “${quoted}” (no job on file)`);
    }
    await bumpRev();
    return null;
  }
  const msg = { from: "customer", body: text, ts: time(), at: new Date().toISOString() };
  if (sid) msg.sid = sid;
  if (hasPhotos) msg.media = media.slice(0, 10);
  await appendMessages(job.id, [msg]);
  if (ratedJob) {
    // Survey answer: the branch and the crew ping both live in here.
    await handleReviewReply(ratedJob, customer, rating, toasts);
  } else if (!isStop && !isStart && !isHelp) {
    await pushNotif(`Text from ${customer.name}: “${quoted}”`, toasts);
    await notifyCrewSms(`Bronco Ops: ${customer.name} texted back: “${quoted}”`);
  }
  await bumpRev();
  return job.id;
}

// Delivery receipt from Twilio's StatusCallback. Only terminal states matter;
// the message is found by provider SID inside the job's Json thread.
export async function recordSmsStatus({ sid, status, errorCode = null }) {
  if (!sid || !["delivered", "undelivered", "failed"].includes(status)) return null;
  const failureCode = errorCode ? String(errorCode).trim() : null;
  const failureReason = status === "delivered" ? null : describeSmsFailure(failureCode || "send-failed");
  const findBySid = () =>
    prisma.job.findFirst({
      where: { messages: { array_contains: [{ sid }] } },
      include: { customer: true },
    });
  let job = await findBySid();
  if (!job) {
    // A near-instant receipt (invalid number) can beat pushSms's sid patch;
    // one short retry closes the window. Twilio doesn't retry status
    // callbacks, so giving up early means losing the receipt for good.
    await new Promise((r) => setTimeout(r, 2000));
    job = await findBySid();
  }
  if (!job) {
    logSmsEvent("warn", "delivery-status-unmatched", { sid, status });
    return null;
  }
  await patchMessage(
    job.id,
    "sid",
    sid,
    status === "delivered"
      ? { delivered: true }
      : { failed: true, failureCode: failureCode || "send-failed", failureReason }
  );
  logSmsEvent(status === "delivered" ? "info" : "error", "delivery-status", {
    sid,
    status,
    code: failureCode,
    jobId: job.id,
    to: maskedPhone(job.customer.phone),
  });
  if (status !== "delivered") {
    await pushNotif(
      `Text to ${job.customer.name} didn't go through (${failureReason}) — call them instead: ${formatPhone(job.customer.phone)}.`,
      []
    );
  }
  await bumpRev();
  return job.id;
}

// Missed call (nobody answered the forward). With the AI receptionist live
// the agent takes the call and the post-call webhook books the job; without
// it, the interim flow texts the caller a booking link and voicemail becomes
// the intake.
export async function recordMissedCall({ from, aiHandling = false }) {
  const toasts = [];
  const e164 = normalizePhone(from);
  const customer = await customerByPhone(from);
  const who = customer ? customer.name : formatPhone(from);
  if (aiHandling) {
    await pushNotif(`Missed call from ${who} — the AI receptionist is taking it. Job details to follow.`, toasts);
    await notifyCrewSms(`Bronco Ops: missed call from ${who} — AI receptionist is on it.`);
    await bumpRev();
    return null;
  }
  await pushNotif(`Missed call from ${who}. They're getting an auto-text with the booking link.`, toasts);
  await notifyCrewSms(`Bronco Ops: missed call from ${who} — auto-text sent, voicemail (if any) will create a job.`);
  if (e164 && smsEnabled() && !(await getSmsOptOuts()).has(e164)) {
    const base = publicBase();
    const body = `Sorry we missed your call — this is Bronco Plumbing. Tell us what's going on and pick a time here: ${base}/book — or leave a voicemail and Colton will call you right back.`;
    const job = customer ? customer.jobs.find((j) => j.status !== "paid") || customer.jobs[0] : null;
    if (job) {
      await pushSms({ ...job, customer }, body, toasts);
    } else {
      await sendSms({ to: e164, body }).catch((e) => console.error("missed-call sms failed:", e?.message));
    }
  }
  await bumpRev();
  return null;
}

// ElevenLabs retries the post-call webhook when we 500 (which we do on any
// intake failure, so transient DB errors don't lose the lead) — processed
// conversation ids are remembered so a retry or replay can't double-book or
// double-text. Setting-row storage, capped, no schema change.
export async function aiCallSeen(conversationId) {
  if (!conversationId) return false;
  const row = await prisma.setting.findUnique({ where: { key: "aiSeenCalls" } });
  return Array.isArray(row?.value) && row.value.includes(conversationId);
}

export async function markAiCallSeen(conversationId) {
  if (!conversationId) return;
  const row = await prisma.setting.findUnique({ where: { key: "aiSeenCalls" } });
  const value = [...(Array.isArray(row?.value) ? row.value : []), conversationId].slice(-200);
  await prisma.setting.upsert({
    where: { key: "aiSeenCalls" },
    update: { value },
    create: { key: "aiSeenCalls", value },
  });
}

// Post-call intake from the AI receptionist. The agent's data-collection
// fields land here; a caller with an open job gets the call summary appended
// to it, anyone else becomes a new board job that Colton calls back on.
// Industry-standard flow: the AI already disclosed itself and the recording
// on the call, never quoted a price, and every caller gets the written
// confirmation text the agent promised (opt-out respected via pushSms).
export async function recordAiIntake({ phone, fields, summary, transcriptLines }) {
  const toasts = [];
  const name = cleanStr(fields.customer_name, 80);
  const service = cleanStr(fields.service, 80) || "Missed call — AI intake";
  const desc = [cleanStr(fields.issue_description, 600), summary ? `AI call summary: ${cleanStr(summary, 400)}` : ""]
    .filter(Boolean)
    .join("\n\n");
  const urgent =
    /^(yes|true|urgent|emergency|high)/i.test(cleanStr(fields.urgency, 40)) ||
    /leak|flood|burst|emergen|no water|sewage|\bgas\b/i.test(desc);
  const quotedSummary = cleanStr(summary || desc, 160) || "call handled";

  const existing = await customerByPhone(phone);
  const openJob = existing ? existing.jobs.find((j) => j.status !== "paid") : null;
  const callMsg = {
    from: "customer",
    body: `AI receptionist call: ${cleanStr(summary, 600) || cleanStr(fields.issue_description, 600) || "(no summary)"}`,
    ts: time(),
    at: new Date().toISOString(),
  };

  if (openJob) {
    await appendMessages(openJob.id, [callMsg]);
    if (urgent && !openJob.urgent) {
      await prisma.job.update({ where: { id: openJob.id }, data: { urgent: true } });
    }
    await pushNotif(`AI receptionist took a call from ${existing.name}: “${quotedSummary}”`, toasts);
    await notifyCrewSms(`Bronco Ops: AI took a call from ${existing.name} about their open job${urgent ? " — SOUNDS URGENT" : ""}. Call them back.`);
    // The agent promises every caller a text — the open-job caller gets one too.
    await pushSms(
      { ...openJob, customer: existing },
      `Thanks for calling Bronco Plumbing! Got your message and Colton will call you back shortly.`,
      toasts
    );
    await bumpRev();
    return openJob.id;
  }

  const customer =
    existing ||
    (await findOrCreateCustomer({
      name: name || `Caller ${formatPhone(phone)}`,
      phone,
      address: cleanStr(fields.address, 120),
      city: cleanStr(fields.city, 60),
    }));
  const job = await prisma.job.create({
    data: {
      service,
      desc,
      status: "new",
      source: "Missed Call",
      aiAnswered: true,
      urgent,
      fresh: true,
      requestedWindow: cleanStr(fields.preferred_window, 40) || null,
      coords: [32.86 + Math.random() * 0.08, -97.32 + Math.random() * 0.08],
      messages: [callMsg],
      notes: transcriptLines?.length
        ? [{ by: "AI receptionist", body: `Transcript:\n${transcriptLines.slice(0, 60).join("\n").slice(0, 3000)}`, ts: time() }]
        : [],
      customerId: customer.id,
    },
    include: { customer: true },
  });
  await pushNotif(
    `AI receptionist booked a new job — ${customer.name}${urgent ? " (sounds urgent)" : ""}: “${quotedSummary}”`,
    toasts
  );
  await notifyCrewSms(
    `Bronco Ops: AI receptionist booked ${customer.name}${urgent ? " — SOUNDS URGENT" : ""}: “${quotedSummary}”. Call to confirm.`
  );
  await pushSms(
    job,
    `Thanks for calling Bronco Plumbing! We've got you down${job.requestedWindow ? ` for ${job.requestedWindow.toLowerCase()}` : ""} and Colton will call you shortly to confirm. If this becomes an emergency, shut off your water at the main and call us back right away.`,
    toasts
  );
  await bumpRev();
  return job.id;
}

// Voicemail transcription from Twilio. This is real lead capture: a voicemail
// from an unknown number becomes a board job (source "Missed Call") with the
// transcript as the description, so no after-hours call ever evaporates.
export async function recordVoicemail({ from, transcript, recordingUrl }) {
  const toasts = [];
  const text = cleanStr(transcript, 1000);
  const e164 = normalizePhone(from);
  const existing = await customerByPhone(from);
  const urgent = /leak|flood|burst|emergen|no water|sewage|\bgas\b/i.test(text);
  const quoted = text.length > 120 ? `${text.slice(0, 120)}…` : text || "(no transcript)";
  const msg = {
    from: "customer",
    body: `Voicemail: ${text || "(couldn't transcribe — listen to the recording)"}`,
    ts: time(),
    at: new Date().toISOString(),
  };

  const openJob = existing
    ? existing.jobs.find((j) => j.status !== "paid")
    : null;
  if (openJob) {
    await appendMessages(openJob.id, [msg]);
    if (urgent && !openJob.urgent) {
      await prisma.job.update({ where: { id: openJob.id }, data: { urgent: true } });
    }
    await pushNotif(`Voicemail from ${existing.name}: “${quoted}”`, toasts);
    await bumpRev();
    return openJob.id;
  }

  const customer =
    existing ||
    (await prisma.customer.create({
      data: { name: `Caller ${formatPhone(from)}`, phone: e164 || cleanStr(from, 30), address: "", city: "" },
    }));
  const job = await prisma.job.create({
    data: {
      service: "Missed call — voicemail",
      desc: text || "No transcript — listen to the recording from the notification.",
      status: "new",
      source: "Missed Call",
      urgent,
      fresh: true,
      coords: [32.86 + Math.random() * 0.08, -97.32 + Math.random() * 0.08],
      messages: [msg],
      notes: recordingUrl ? [{ by: "system", body: `Recording: ${recordingUrl}`, ts: time() }] : [],
      customerId: customer.id,
    },
  });
  await pushNotif(`New job from voicemail — ${customer.name}${urgent ? " (sounds urgent)" : ""}: “${quoted}”`, toasts);
  await notifyCrewSms(`Bronco Ops: voicemail from ${customer.name} became a new job${urgent ? " — SOUNDS URGENT" : ""}: “${quoted}”`);
  await bumpRev();
  return job.id;
}

// Answered call (Colton picked up the forward). Before this, an answered call
// left no trace, so every phone lead had to be typed in by hand and ad calls
// never reached the ads reports. A real conversation (30s+) from a caller
// with no open job becomes a New lead on the board, source "Call"; the
// nightly ads sync re-tags it "Google LSA" or "Google Search" when it matches
// an ad call. No text to the customer (they just spoke to Colton) and no crew
// ping (Colton was on the call). Short calls and existing customers with an
// open job only get a note.
export const ANSWERED_CALL_MIN_SECONDS = 30;

export async function recordAnsweredCall({ from, durationSec = 0 }) {
  const e164 = normalizePhone(from);
  if (!e164) return null;
  const existing = await customerByPhone(from);
  const openJob = existing ? existing.jobs.find((j) => j.status !== "paid") : null;
  const mins = Math.max(1, Math.round(Number(durationSec) / 60));
  const msg = { from: "customer", body: `Phone call answered (${mins} min).`, ts: time(), at: new Date().toISOString() };
  if (openJob) {
    await appendMessages(openJob.id, [msg]);
    await bumpRev();
    return openJob.id;
  }
  if (Number(durationSec) < ANSWERED_CALL_MIN_SECONDS) return null;
  const customer =
    existing ||
    (await prisma.customer.create({
      data: { name: `Caller ${formatPhone(from)}`, phone: e164, address: "", city: "" },
    }));
  const job = await prisma.job.create({
    data: {
      service: "Phone call",
      desc: "Logged automatically from an answered call. Add the job details, then move it to Scheduled when it's booked.",
      status: "new",
      source: "Call",
      fresh: true,
      coords: [32.86 + Math.random() * 0.08, -97.32 + Math.random() * 0.08],
      messages: [msg],
      customerId: customer.id,
    },
  });
  await pushNotif(`New lead from an answered call: ${customer.name}. Add details and schedule it when booked.`, []);
  await bumpRev();
  return job.id;
}

/* ---------- money ---------- */

export const EXPENSE_CATEGORIES = [
  "Materials & parts",
  "Fuel",
  "Lead spend",
  "Subcontractor",
  "Tools & equipment",
  "Insurance & license",
  "Subscriptions",
  "Other",
];

async function recordExpense({ expense }, ctx) {
  if (!expense || !Number(expense.amount)) return {};
  const row = await prisma.expense.create({
    data: {
      category: EXPENSE_CATEGORIES.includes(expense.category) ? expense.category : "Other",
      amount: Math.max(0, Math.round(Number(expense.amount))),
      note: cleanStr(expense.note, 200) || null,
      jobId: expense.jobId ? String(expense.jobId).slice(0, 40) : null,
      date: expense.date ? new Date(expense.date) : new Date(),
      recordedBy: ctx.user || null,
    },
  }).catch(() => null);
  return { result: row?.id || null };
}

async function deleteExpense({ id }) {
  await prisma.expense.delete({ where: { id: String(id) } }).catch(() => {});
  return {};
}

async function recordPayment({ payment }, ctx, toasts) {
  if (!payment || !Number(payment.amount)) return {};
  await prisma.payment.create({
    data: {
      jobId: payment.jobId ? String(payment.jobId).slice(0, 40) : null,
      kind: cleanStr(payment.kind, 20) || "other",
      method: cleanStr(payment.method, 20) || "cash",
      amount: Math.max(0, Math.round(Number(payment.amount))),
      note: cleanStr(payment.note, 200) || null,
      recordedBy: ctx.user || null,
    },
  });
  await pushNotif(`Payment recorded: ${fmtMoney(payment.amount)} (${payment.method || "cash"}).`, toasts);
  return {};
}

/* ---------- price book ---------- */

async function savePriceBookItem({ item }, _ctx) {
  if (!item || cleanStr(item.name).length < 2 || !Number(item.price)) return {};
  const data = {
    name: cleanStr(item.name, 120),
    price: Math.max(0, Math.round(Number(item.price))),
    description: cleanStr(item.description, 300) || null,
    active: item.active !== false,
  };
  if (item.id) {
    await prisma.priceBookItem.update({ where: { id: String(item.id) }, data }).catch(() => {});
  } else {
    await prisma.priceBookItem.create({ data });
  }
  return {};
}

async function deletePriceBookItem({ id }) {
  await prisma.priceBookItem.delete({ where: { id: String(id) } }).catch(() => {});
  return {};
}

/* ---------- job notes (crew-only, attributed) ---------- */

async function addJobNote({ id, body }, ctx) {
  const j = await getJob(id);
  const text = cleanStr(body, 500);
  if (!j || !text) return {};
  const notes = [...(j.notes || []), { by: ctx.user || "crew", body: text, ts: dateTime() }];
  await saveJob(id, { notes });
  return {};
}

/* ---------- daily automations (Vercel cron -> /api/cron/daily) ---------- */

const DAY_MS = 24 * 60 * 60 * 1000;

export async function runDailyAutomations(origin) {
  const toasts = [];
  const now = Date.now();
  let sent = 0;
  const jobs = await prisma.job.findMany({ include: { customer: true } });

  // Texas quiet-hours posture (Bus. & Com. Code §305.001 via SB 140): the
  // cron runs mid-morning Central, and the solicitation-leaning nudges
  // (quote follow-ups, invoice reminders) additionally skip Sundays — the
  // statute's Sunday window doesn't open until noon, and a nudge can wait a
  // day. Appointment reminders are transactional and send every day.
  const isSunday =
    new Date().toLocaleDateString("en-US", { weekday: "short", timeZone: TZ }) === "Sun";

  for (const j of jobs) {
    if (isSunday) break;
    // Quote follow-ups: 2 days after send, then 5 days, then stop.
    const q = j.quote;
    if (q?.status === "sent" && q.sentAtTs) {
      const age = now - q.sentAtTs;
      const n = q.followUps || 0;
      if ((n === 0 && age > 2 * DAY_MS) || (n === 1 && age > 5 * DAY_MS)) {
        await prisma.job.update({
          where: { id: j.id },
          data: { quote: { ...q, followUps: n + 1, lastFollowUp: time() } },
        });
        await pushSms(
          j,
          `Just checking in from Bronco Plumbing. Your ${j.service.toLowerCase()} quote is ready whenever you are: ${origin}/quote/${j.publicToken}. Questions? Call or text (682) 540-5053.`,
          toasts
        );
        sent++;
      }
    }
    // Unpaid invoice nudges: 3 days after send, once.
    const inv = j.invoice;
    if (inv?.status === "pending" && inv.tsMs && !inv.nudged && now - inv.tsMs > 3 * DAY_MS) {
      await prisma.job.update({
        where: { id: j.id },
        data: { invoice: { ...inv, nudged: true } },
      });
      await pushSms(
        j,
        `Friendly reminder from Bronco Plumbing: your invoice (${fmtMoney(inv.amount)}) is still open. Pay securely online: ${origin}/pay/${j.publicToken}. Already handled it? Ignore this text.`,
        toasts
      );
      sent++;
    }
  }
  // Day-before appointment reminders (now possible with real dates).
  const tomorrowStr = chicagoToday(1);
  const reminders = await prisma.job.findMany({
    where: {
      scheduledDate: tomorrowStr,
      status: "scheduled",
      reminderSent: false,
    },
    include: { customer: true },
  });
  for (const j of reminders) {
    await prisma.job.update({ where: { id: j.id }, data: { reminderSent: true } });
    await pushSms(
      j,
      `Reminder from Bronco Plumbing: we're scheduled at your place tomorrow${j.scheduledWindow ? ` between ${j.scheduledWindow}` : ""}. Reply here or call (682) 540-5053 if anything changed.`,
      toasts
    );
    sent++;
  }

  // Membership maintenance visits coming due: put them on the board.
  const dueMemberships = await prisma.membership.findMany({
    where: { status: "active", nextVisitDue: { lte: new Date(now + 7 * DAY_MS) } },
    include: { customer: true },
  });
  for (const m of dueMemberships) {
    const open = await prisma.job.findFirst({
      where: {
        customerId: m.customerId,
        source: "Membership",
        status: { in: ["new", "quoted", "scheduled", "in_progress"] },
      },
    });
    if (open) continue;
    await prisma.job.create({
      data: {
        service: "Membership maintenance visit",
        desc: `${m.plan}: seasonal flush, inspection and pressure check. Included in the plan, no charge.`,
        status: "new",
        source: "Membership",
        fresh: true,
        messages: [],
        customerId: m.customerId,
        coords: null,
      },
    });
    await prisma.membership.update({
      where: { id: m.id },
      data: { nextVisitDue: new Date(m.nextVisitDue.getTime() + Math.round(365 / m.visitsPerYear) * DAY_MS) },
    });
    await prisma.notification.create({
      data: {
        body: `Membership visit due: ${m.customer.name} (${m.plan}). Job added to New, schedule it this week.`,
        ts: time(),
      },
    });
    sent++;
  }
  if (sent > 0) {
    await prisma.notification.create({
      data: { body: `Automation: ${sent} item${sent === 1 ? "" : "s"} handled overnight.`, ts: time() },
    });
    await bumpRev();
  }
  return { sent };
}

// A paid job sat on the board forever, so the Paid column only ever grew.
// Once a job has been paid for a full day the nightly sweep files it away:
// it leaves the board and the calendar and lives on in the customer's
// history, which is where anyone looking for it after the fact will look.
//
// The day of grace is the point. A job paid at 4pm is still on the board that
// evening, so nothing a tech closed out vanishes mid-shift. updatedAt stands
// in for "paid at" deliberately — a job someone is still editing keeps
// resetting its own clock and politely stays put another day.
export async function archivePaidJobs() {
  const cutoff = new Date(Date.now() - DAY_MS);
  const { count } = await prisma.job.updateMany({
    where: { status: "paid", archivedAt: null, updatedAt: { lt: cutoff } },
    data: { archivedAt: new Date() },
  });
  if (count > 0) await bumpRev();
  return { archived: count };
}

/* ---------- memberships (recurring revenue) ---------- */

export const MEMBERSHIP_PLANS = [
  { plan: "Bronco Care Basic", pricePerYear: 99, visitsPerYear: 1 },
  { plan: "Bronco Care Plus", pricePerYear: 199, visitsPerYear: 2 },
];

async function sellMembership({ jobId, customerId, plan }, ctx, toasts) {
  const preset = MEMBERSHIP_PLANS.find((m) => m.plan === plan) || MEMBERSHIP_PLANS[0];
  let custId = customerId;
  if (!custId && jobId) {
    const j = await getJob(jobId);
    custId = j?.customerId;
  }
  const customer = custId ? await prisma.customer.findUnique({ where: { id: custId } }) : null;
  if (!customer) return {};
  const existing = await prisma.membership.findFirst({
    where: { customerId: customer.id, status: "active" },
  });
  if (existing) return {};
  const nextVisitDue = new Date(Date.now() + Math.round(365 / preset.visitsPerYear) * DAY_MS);
  await prisma.membership.create({
    data: {
      customerId: customer.id,
      plan: preset.plan,
      pricePerYear: preset.pricePerYear,
      visitsPerYear: preset.visitsPerYear,
      nextVisitDue,
    },
  });
  await prisma.payment.create({
    data: {
      jobId: jobId || null,
      kind: "membership",
      method: "on-site",
      amount: preset.pricePerYear,
      note: preset.plan,
      recordedBy: ctx.user || null,
    },
  });
  await pushNotif(
    `${customer.name} joined ${preset.plan} (${fmtMoney(preset.pricePerYear)}/yr). Next visit auto-schedules.`,
    toasts
  );
  return {};
}

async function cancelMembership({ id }) {
  await prisma.membership
    .update({ where: { id: String(id) }, data: { status: "canceled" } })
    .catch(() => {});
  return {};
}

/* ---------- run order optimizer (OSRM drive times) ---------- */

async function optimizeRunOrder({ tech } = {}, _ctx, toasts) {
  const whoName = tech ? await techNameOf(tech) : null;
  if (!whoName) return { result: "unknown tech" };
  const who = tech;
  const list = await prisma.job.findMany({
    where: { assignedTo: who, status: { in: ["scheduled", "in_progress"] } },
    include: { customer: true },
  });
  const stops = list.filter((j) => Array.isArray(j.coords) && j.coords.length === 2);
  if (stops.length < 2) return { result: "not enough stops" };
  const SHOP = [32.854, -97.339];
  const coords = [SHOP, ...stops.map((j) => j.coords)];
  // Falls back to straight-line estimates when the router is unreachable, so
  // the button still reorders the day instead of erroring out. The estimated
  // times are less accurate but wrong in the same direction for every pair,
  // which is all the ordering below depends on.
  const { durations, estimated } = await driveMatrix(coords);
  // Brute-force the best visiting order from the shop (fine for <= 8 stops).
  const n = stops.length;
  const idxs = [...Array(n).keys()];
  let best = null;
  let bestCost = Infinity;
  const permute = (arr, cur) => {
    if (!arr.length) {
      let cost = 0;
      let prev = 0;
      for (const k of cur) {
        cost += durations[prev][k + 1] ?? 1e9;
        prev = k + 1;
      }
      if (cost < bestCost) {
        bestCost = cost;
        best = [...cur];
      }
      return;
    }
    for (let i = 0; i < arr.length; i++) {
      permute([...arr.slice(0, i), ...arr.slice(i + 1)], [...cur, arr[i]]);
    }
  };
  if (n <= 8) permute(idxs, []);
  else best = idxs; // too many stops: keep as-is
  // current order cost for the savings headline
  const current = stops
    .map((j, i) => ({ i, order: j.sortOrder || 99 }))
    .sort((a, b) => a.order - b.order)
    .map((x) => x.i);
  let curCost = 0;
  let prev = 0;
  for (const k of current) {
    curCost += durations[prev][k + 1] ?? 0;
    prev = k + 1;
  }
  for (let pos = 0; pos < best.length; pos++) {
    await prisma.job.update({ where: { id: stops[best[pos]].id }, data: { sortOrder: pos + 1 } });
  }
  await bumpRunOrderTs();
  const savedMin = Math.max(0, Math.round((curCost - bestCost) / 60));
  // Say so when the router was down, rather than presenting an estimated
  // saving as a measured one. whoName is resolved at the top of the function.
  const basis = estimated ? "estimated distance" : "drive time";
  await pushNotif(
    savedMin > 0 && !estimated
      ? `${whoName}'s run order optimized by drive time: saves about ${savedMin} min behind the wheel today.`
      : `${whoName}'s run order optimized by ${basis}.`,
    toasts
  );
  return { result: { savedMin, estimated } };
}

/* ---------- media library ---------- */

const BLOB_HOST = /^https:\/\/[a-z0-9-]+\.public\.blob\.vercel-storage\.com\//;

async function recordMedia({ media }, ctx) {
  if (!media || typeof media.url !== "string" || !BLOB_HOST.test(media.url)) return {};
  const row = await prisma.media.create({
    data: {
      url: media.url.slice(0, 500),
      type: ["video", "document"].includes(media.type) ? media.type : "image",
      jobId: media.jobId ? String(media.jobId).slice(0, 40) : null,
      note: cleanStr(media.note, 200) || null,
      uploadedBy: ctx.user || null,
    },
  });
  return { result: row.id };
}

async function deleteMedia({ id }) {
  const row = await prisma.media.findUnique({ where: { id: String(id) } });
  if (!row) return {};
  await prisma.media.delete({ where: { id: row.id } });
  if (process.env.BLOB_READ_WRITE_TOKEN) {
    await del(row.url).catch(() => {});
  }
  return {};
}

/* ---------- newsletter / settings ---------- */

async function addNewsletterEmail({ email }, ctx) {
  const e = cleanStr(email, 120).toLowerCase();
  if (!/.+@.+\..+/.test(e)) return {};
  const row = await prisma.newsletterEntry
    .create({
      data: {
        email: e,
        ts: new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: TZ }),
      },
    })
    .catch(() => null); // duplicate signup: keep the original row (and its token)
  if (row && emailEnabled()) {
    const unsubUrl = `${ctx.origin}/unsubscribe/${row.token}`;
    const msg = welcomeEmail({ unsubscribeUrl: unsubUrl });
    await sendEmail({
      to: e,
      ...msg,
      headers: unsubHeaders(`${ctx.origin}/api/unsubscribe?token=${row.token}`),
    }).catch((err) => console.error("welcome email failed:", err?.message));
  }
  return {};
}

// Crew-only. Sends to every subscriber who hasn't unsubscribed, each with
// their own tokened unsubscribe link. Delivery runs through Resend; without
// a key this reports what it would have done and sends nothing.
async function sendNewsletter({ subject, body }, ctx, toasts) {
  const subj = cleanStr(subject, 150);
  const text = cleanStr(body, 8000);
  if (!subj || !text) return {};
  const recipients = await prisma.newsletterEntry.findMany({ where: { unsubscribedAt: null } });
  if (!recipients.length) {
    toasts.push({ kind: "notif", body: "Newsletter list is empty — nothing sent." });
    return { result: 0 };
  }
  if (!emailEnabled()) {
    toasts.push({ kind: "notif", body: "RESEND_API_KEY isn't set — no emails were sent." });
    return { result: 0 };
  }
  const messages = recipients.map((r) => {
    const msg = newsletterEmail({
      subject: subj,
      body: text,
      unsubscribeUrl: `${ctx.origin}/unsubscribe/${r.token}`,
    });
    return { to: r.email, ...msg, headers: unsubHeaders(`${ctx.origin}/api/unsubscribe?token=${r.token}`) };
  });
  const sent = await sendBatch(messages);
  toasts.push({
    kind: "notif",
    body:
      sent === recipients.length
        ? `Newsletter sent to ${sent} subscriber${sent === 1 ? "" : "s"}.`
        : `Newsletter went to ${sent} of ${recipients.length} subscribers — check the server logs.`,
  });
  return { result: sent };
}

export const DEFAULT_SETTINGS = {
  twilioNumber: "(682) 540-5053",
  forwardTo: "Colton's cell",
  aiAnswering: true,
  aiDisclosure: true,
  voice: "Weston (TX male, warm)",
  smsAutoReply: true,
  stripeConnected: false,
  payoutSchedule: "daily",
  financingEnabled: true,
};

async function saveSettings({ patch }) {
  const row = await prisma.setting.findUnique({ where: { key: "app" } });
  const value = { ...DEFAULT_SETTINGS, ...(row?.value || {}), ...(patch || {}) };
  await prisma.setting.upsert({ where: { key: "app" }, update: { value }, create: { key: "app", value } });
  settingsCache = { value: null, at: 0 };
  return {};
}

// Crew management: the owner (or admin) adds a technician here; the new tech
// then does the normal first login — crew passcode + a personal password.
// No delete op on purpose: removing crew is rare enough to handle manually,
// and a stray tap must never orphan a tech's job history.
async function addTech({ username, name }, ctx, toasts) {
  if (!ctx.user) return {};
  const caller = await prisma.user.findUnique({ where: { username: ctx.user }, select: { role: true } });
  if (!caller || caller.role === "tech") {
    toasts.push({ kind: "error", body: "Only the owner can add crew." });
    return {};
  }
  const slug = cleanStr(username, 30).toLowerCase();
  const label = cleanStr(name, 40);
  if (!/^[a-z][a-z0-9-]{1,29}$/.test(slug) || label.length < 2) {
    toasts.push({ kind: "error", body: "Give the tech a name and a short lowercase username." });
    return {};
  }
  const existing = await prisma.user.findUnique({ where: { username: slug } });
  if (existing) {
    toasts.push({ kind: "error", body: `"${slug}" is already on the crew.` });
    return {};
  }
  await prisma.user.create({ data: { username: slug, name: label, role: "tech" } });
  toasts.push({ kind: "success", body: `${label} added. They sign in with the crew passcode to set their password.` });
  return { result: slug };
}

async function completeOnboarding(_args, ctx) {
  if (!ctx.user) return {};
  await prisma.user
    .update({ where: { username: ctx.user }, data: { onboarded: true } })
    .catch(() => {});
  return {};
}

/* ---------- legacy localStorage import ---------- */

async function importLegacy({ blob }, _ctx, toasts) {
  if (!blob || !Array.isArray(blob.jobs)) return {};
  let imported = 0;
  for (const j of blob.jobs.slice(0, 200)) {
    if (!j?.id || !j.customer?.name) continue;
    const exists = await prisma.job.findUnique({ where: { id: j.id } });
    if (exists) continue;
    const customer = await findOrCreateCustomer(j.customer);
    await prisma.job.create({
      data: {
        id: String(j.id).slice(0, 40),
        service: cleanStr(j.service, 80) || "Service call",
        desc: cleanStr(j.desc, 1000),
        status: cleanStr(j.status, 20) || "new",
        source: cleanStr(j.source, 30) || "Call",
        aiAnswered: Boolean(j.aiAnswered),
        urgent: Boolean(j.urgent),
        enroute: Boolean(j.enroute),
        confirmed: Boolean(j.confirmed),
        value: Math.max(0, Number(j.value) || 0),
        materialsCost: Math.max(0, Number(j.materialsCost) || 0),
        assignedTo: j.assignedTo === "danny" ? "luke" : j.assignedTo || null,
        sortOrder: Number(j.order) || null,
        scheduledFor: j.scheduledFor || null,
        requestedWindow: j.requestedWindow || null,
        coords: Array.isArray(j.coords) ? j.coords : null,
        quote: j.quote || null,
        contract: j.contract || null,
        depositInvoice: j.depositInvoice || null,
        invoice: j.invoice || null,
        completion: j.completion || null,
        tracking: j.tracking || null,
        messages: Array.isArray(j.messages) ? j.messages : [],
        customerId: customer.id,
      },
    });
    imported++;
  }
  for (const n of blob.newsletter || []) {
    if (n?.email) {
      await prisma.newsletterEntry
        .create({ data: { email: String(n.email).slice(0, 120), ts: String(n.ts || "") } })
        .catch(() => {});
    }
  }
  if (imported > 0) {
    await pushNotif(`Imported ${imported} job(s) from this device into the shared database.`, toasts);
  }
  return { result: imported };
}

/* ---------- state reads ---------- */

export async function readState(knownRev = null) {
  const revRow = await prisma.setting.findUnique({ where: { key: "rev" } });
  const rev = revRow?.value || 0;
  if (knownRev !== null && String(knownRev) === String(rev)) {
    return { unchanged: true, rev };
  }
  const [jobs, notifications, newsletter, settingsRow, runOrderRow, payments, expenses, customers, media, priceBook, techs] =
    await Promise.all([
      prisma.job.findMany({ include: { customer: true }, orderBy: { createdAt: "desc" } }),
      prisma.notification.findMany({ orderBy: { createdAt: "desc" }, take: 20 }),
      prisma.newsletterEntry.findMany({ orderBy: { createdAt: "desc" } }),
      prisma.setting.findUnique({ where: { key: "app" } }),
      prisma.setting.findUnique({ where: { key: "runOrderTs" } }),
      prisma.payment.findMany({ orderBy: { createdAt: "desc" }, take: 300, include: { job: { include: { customer: true } } } }),
      prisma.expense.findMany({ orderBy: { date: "desc" }, take: 300, include: { job: { include: { customer: true } } } }),
      prisma.customer.findMany({ include: { jobs: true, memberships: true }, orderBy: { createdAt: "desc" } }),
      prisma.media.findMany({ orderBy: { createdAt: "desc" }, take: 300, include: { job: { include: { customer: true } } } }),
      prisma.priceBookItem.findMany({ orderBy: { name: "asc" } }),
      getTechs(),
    ]);
  return {
    rev,
    techs,
    // Tells the crew UI whether texts actually leave the building (Twilio keys
    // set) — the thread compose box only renders when they do.
    smsLive: smsEnabled(),
    taxLive: taxConfigured(),
    // Same idea for taking a card on site: without both Stripe keys the
    // Collect payment button never renders, so a half-configured account
    // cannot strand a tech mid-sale.
    cardLive: cardCollectionConfigured(),
    jobs: jobs.map(shapeJob),
    notifications: notifications.map((n) => ({ body: n.body, ts: n.ts })),
    newsletter: newsletter.map((n) => ({ email: n.email, ts: n.ts, unsubscribed: Boolean(n.unsubscribedAt) })),
    settings: {
      ...DEFAULT_SETTINGS,
      ...(settingsRow?.value || {}),
      // Connection status is operational state, not a user-editable setting.
      stripeConnected: Boolean(process.env.STRIPE_SECRET_KEY),
    },
    runOrderTs: runOrderRow?.value || 0,
    payments: payments.map((p) => ({
      id: p.id,
      jobId: p.jobId,
      customer: p.job?.customer?.name || null,
      kind: p.kind,
      method: p.method,
      // Exact dollars, so the Money ledger and the tech scoreboard do not
      // quietly shed the cents off a taxed sale.
      amount: paymentDollars(p),
      note: p.note,
      recordedBy: p.recordedBy,
      at: p.createdAt,
    })),
    expenses: expenses.map((e) => ({
      id: e.id,
      jobId: e.jobId,
      customer: e.job?.customer?.name || null,
      category: e.category,
      amount: e.amount,
      note: e.note,
      recordedBy: e.recordedBy,
      at: e.date,
    })),
    priceBook: priceBook.map((i) => ({
      id: i.id,
      name: i.name,
      price: i.price,
      description: i.description,
      active: i.active,
    })),
    media: media.map((m) => ({
      id: m.id,
      url: m.url,
      type: m.type,
      jobId: m.jobId,
      customer: m.job?.customer?.name || null,
      note: m.note,
      uploadedBy: m.uploadedBy,
      at: m.createdAt,
    })),
    customers: customers
      .filter((c) => c.jobs.length)
      .map((c) => ({
        id: c.id,
        name: c.name,
        phone: formatPhone(c.phone),
        address: c.address,
        city: c.city,
        email: c.email || null,
        emailConsent: Boolean(c.emailConsent),
        jobCount: c.jobs.length,
        lifetimeValue: c.jobs.filter((j) => j.status === "paid").reduce((s, j) => s + jobTotal(j), 0),
        openValue: c.jobs.filter((j) => j.status !== "paid").reduce((s, j) => s + jobTotal(j), 0),
        membership: (() => {
          const m = c.memberships?.find((x) => x.status === "active");
          return m
            ? { id: m.id, plan: m.plan, pricePerYear: m.pricePerYear, nextVisitDue: m.nextVisitDue }
            : null;
        })(),
        // The full service record, archived jobs included — filing a job off
        // the board is exactly what puts it here. Carries the date so a
        // repeat call can be placed against the last visit.
        jobs: c.jobs
          .sort((a, b) => b.createdAt - a.createdAt)
          .map((j) => ({
            id: j.id,
            service: j.service,
            // Same legacy fold shapeJob does, so history and board agree.
            status: j.status === "quoted" ? "new" : j.status,
            value: jobTotal(j),
            createdAt: j.createdAt,
            archived: Boolean(j.archivedAt),
          })),
      })),
  };
}

// Public read path: resolve by the unguessable public token only, never by
// primary id. This is what closes enumeration of legacy short ids.
export async function readJob(token) {
  const j = await prisma.job.findUnique({
    where: { publicToken: String(token).slice(0, 64) },
    include: { customer: true },
  });
  if (!j) return null;
  const settings = await cachedSettings();
  const job = shapePublicJob(j);
  // Public pages show tech names but never see the crew roster, so resolve
  // the display names server-side.
  job.assignedName = await techNameOf(job.assignedTo);
  if (job.contract?.preparedBy) {
    job.contract = { ...job.contract, preparedByName: await techNameOf(job.contract.preparedBy) };
  }
  return { job, financingEnabled: Boolean(settings.financingEnabled) };
}

/* ---------- dispatch tables ---------- */

export const OPS = {
  moveJob,
  deleteJob,
  saveCardOnFile,
  removeCardOnFile,
  chargeCardOnFile,
  archiveJob,
  unarchiveJob,
  markLost,
  reopenLead,
  setJobTest,
  setLsaLeadId,
  assignJob,
  setSchedule,
  nudgeRunOrder,
  setJobTaxable,
  setJobValue,
  setMaterialsCost,
  setJobCoords,
  onMyWay,
  startJob,
  completeJob,
  updateLiveLocation,
  sendQuote,
  sendQuoteFollowUp,
  setCustomerAddOn,
  approveQuote,
  saveContract,
  sendContract,
  signContract,
  markDepositPaid,
  sendInvoice,
  markPaid,
  createManualJob,
  createBookingJob,
  sendCustomerText,
  addNewsletterEmail,
  sendNewsletter,
  saveSettings,
  addTech,
  savePriceBookItem,
  deletePriceBookItem,
  sellMembership,
  cancelMembership,
  optimizeRunOrder,
  addJobNote,
  recordMedia,
  deleteMedia,
  recordExpense,
  deleteExpense,
  recordPayment,
  completeOnboarding,
  importLegacy,
};

// Ops customer-facing pages may call without a crew session. Everything else
// requires the signed session cookie.
export const PUBLIC_OPS = new Set([
  "setCustomerAddOn",
  "approveQuote",
  "signContract",
  "createBookingJob",
  "addNewsletterEmail",
  "setJobCoords",
]);

// Public ops that target an existing job by `args.id`. For unauthenticated
// callers this id is really the job's public token (all a public page ever
// holds); the /api/actions route resolves it to the real primary id before
// dispatch. createBookingJob (creates a job) and addNewsletterEmail (no job)
// are intentionally excluded.
export const TOKEN_KEYED_PUBLIC_OPS = new Set([
  "setCustomerAddOn",
  "approveQuote",
  "signContract",
  "setJobCoords",
]);
