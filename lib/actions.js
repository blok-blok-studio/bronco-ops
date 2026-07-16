"use client";

import { update } from "./store";

const time = () =>
  new Date().toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });

const origin = () => (typeof location !== "undefined" ? location.origin : "");

export const fmtMoney = (n) => "$" + Number(n || 0).toLocaleString("en-US");

export function toast(detail) {
  window.dispatchEvent(new CustomEvent("bronco-toast", { detail }));
}

export function jobTotal(j) {
  if (j.quote?.lineItems?.length) {
    let t = j.quote.lineItems.reduce((s, li) => s + Number(li.amount || 0), 0);
    if (j.quote.addOn?.enabled) t += Number(j.quote.addOn.amount || 0);
    return t;
  }
  return j.value || 0;
}

function pushSms(s, jobId, body) {
  const j = s.jobs.find((x) => x.id === jobId);
  if (!j) return;
  j.messages = j.messages || [];
  j.messages.push({ from: "bronco", body, ts: time(), auto: true });
  toast({ kind: "sms", to: `${j.customer.name} · ${j.customer.phone}`, body });
}

function pushNotif(s, body) {
  s.notifications = s.notifications || [];
  s.notifications.unshift({ body, ts: time() });
  toast({ kind: "notif", body });
}

/* ---------- board ---------- */

export function setJobCoords(id, coords) {
  update((s) => {
    const j = s.jobs.find((x) => x.id === id);
    if (j && Array.isArray(coords)) j.coords = coords;
  });
}

// Live GPS ping from the assigned tech's phone (browser geolocation).
export function updateLiveLocation(id, loc) {
  update((s) => {
    const j = s.jobs.find((x) => x.id === id);
    if (!j) return;
    j.liveLocation = {
      lat: loc.lat,
      lng: loc.lng,
      heading: Number.isFinite(loc.heading) ? loc.heading : null,
      speed: Number.isFinite(loc.speed) ? loc.speed : null,
      accuracy: loc.accuracy || null,
      ts: Date.now(),
    };
  });
}

export function clearLiveLocation(id) {
  update((s) => {
    const j = s.jobs.find((x) => x.id === id);
    if (j) j.liveLocation = null;
  });
}

export function deleteJob(id) {
  update((s) => {
    s.jobs = s.jobs.filter((x) => x.id !== id);
  });
}

export function moveJob(id, status) {
  update((s) => {
    const j = s.jobs.find((x) => x.id === id);
    if (!j || j.status === status) return;
    j.status = status;
    if (status !== "scheduled") j.enroute = false;
  });
}

export const TECH_NAMES = { danny: "Danny", colton: "Colton" };

export function assignJob(id, who) {
  update((s) => {
    const j = s.jobs.find((x) => x.id === id);
    if (!j || (j.assignedTo || null) === (who || null)) return;
    const prev = j.assignedTo;
    j.assignedTo = who || null;
    j.enroute = false;
    s.runOrderTs = Date.now();
    if (!who) return;
    if (j.status === "new") j.status = "scheduled";
    j.order =
      Math.max(0, ...s.jobs.filter((x) => x.assignedTo === who).map((x) => x.order || 0)) + 1;
    const name = TECH_NAMES[who];
    pushSms(
      s,
      id,
      prev
        ? `Quick update from Bronco Plumbing: ${name} will now be handling your ${j.service.toLowerCase()}. We'll text you the moment he's on the way. Questions? (682) 540-5053.`
        : `You're on the schedule with Bronco Plumbing! ${name} will be handling your ${j.service.toLowerCase()}. We'll text you the moment he's on the way. Questions? (682) 540-5053.`
    );
  });
}

export const SCHEDULE_WINDOWS = ["9-11 AM", "1-3 PM", "4-6 PM"];

export const SCHEDULE_SLOTS = [
  "Today · 1-3 PM",
  "Today · 4-6 PM",
  "Tomorrow · 9-11 AM",
  "Tomorrow · 1-3 PM",
];

export function scheduleDayLabel(i) {
  if (i === 0) return "Today";
  if (i === 1) return "Tomorrow";
  return new Date(Date.now() + i * 86400000).toLocaleDateString("en-US", { weekday: "long" });
}

export function setSchedule(id, label) {
  update((s) => {
    const j = s.jobs.find((x) => x.id === id);
    if (!j || j.scheduledFor === label) return;
    const prev = j.scheduledFor;
    j.scheduledFor = label;
    if (["new", "quoted"].includes(j.status)) j.status = "scheduled";
    pushSms(
      s,
      id,
      prev
        ? `Schedule update from Bronco Plumbing: your ${j.service.toLowerCase()} is now set for ${label}. If that doesn't work, call or text (682) 540-5053 and we'll find a better time.`
        : `You're scheduled with Bronco Plumbing for ${label}. We'll text you when we're on the way. Need to change it? (682) 540-5053.`
    );
  });
}

export function nudgeRunOrder(id, dir) {
  update((s) => {
    const list = s.jobs
      .filter((x) => x.assignedTo === "danny" && ["scheduled", "in_progress"].includes(x.status))
      .sort((a, b) => (a.order || 0) - (b.order || 0));
    const i = list.findIndex((x) => x.id === id);
    const k = i + dir;
    if (i < 0 || k < 0 || k >= list.length) return;
    const a = s.jobs.find((x) => x.id === list[i].id);
    const b = s.jobs.find((x) => x.id === list[k].id);
    [a.order, b.order] = [b.order || 0, a.order || 0];
    s.runOrderTs = Date.now();
  });
}

/* ---------- Danny's status buttons ---------- */

export function onMyWay(id) {
  update((s) => {
    const j = s.jobs.find((x) => x.id === id);
    if (!j) return;
    j.enroute = true;
    j.status = "scheduled";
    j.tracking = { startedAt: Date.now(), durationMin: 14 };
    pushSms(
      s,
      id,
      `Danny from Bronco Plumbing is on the way! Track him live here: ${origin()}/track/${id}`
    );
  });
}

export function startJob(id) {
  update((s) => {
    const j = s.jobs.find((x) => x.id === id);
    if (!j) return;
    j.enroute = false;
    j.status = "in_progress";
    j.liveLocation = null;
  });
}

export function completeJob(id) {
  update((s) => {
    const j = s.jobs.find((x) => x.id === id);
    if (!j) return;
    j.status = "done";
    j.enroute = false;
    j.completion = { photo: true, signedBy: j.customer.name, ts: time() };
    pushSms(
      s,
      id,
      `All wrapped up at your place! Danny finished the ${j.service.toLowerCase()} and left everything clean. Thanks for trusting Bronco Plumbing.`
    );
    pushNotif(s, `Job done: ${j.customer.name} (${j.customer.city}), ready to invoice.`);
  });
}

export function setMaterialsCost(id, value) {
  update((s) => {
    const j = s.jobs.find((x) => x.id === id);
    if (!j) return;
    j.materialsCost = Math.max(0, Number(value) || 0);
  });
}

export function setJobValue(id, value) {
  update((s) => {
    const j = s.jobs.find((x) => x.id === id);
    if (!j) return;
    j.value = Math.max(0, Number(value) || 0);
  });
}

/* ---------- quotes ---------- */

export function saveQuote(id, quote) {
  update((s) => {
    const j = s.jobs.find((x) => x.id === id);
    if (!j) return;
    j.quote = { ...j.quote, ...quote };
  });
}

export function sendQuote(id, quote) {
  update((s) => {
    const j = s.jobs.find((x) => x.id === id);
    if (!j) return;
    const renegotiated = j.quote?.status === "approved";
    j.quote = { ...quote, status: "sent" };
    if (["new"].includes(j.status)) j.status = "quoted";
    pushSms(
      s,
      id,
      renegotiated
        ? `Updated quote from Bronco Plumbing after our conversation. Review and re-approve the new price here: ${origin()}/quote/${id}`
        : `Your quote from Bronco Plumbing is ready. Review and approve here: ${origin()}/quote/${id}`
    );
  });
}

export function sendQuoteFollowUp(id) {
  update((s) => {
    const j = s.jobs.find((x) => x.id === id);
    if (!j?.quote || j.quote.status !== "sent") return;
    j.quote.followUps = (j.quote.followUps || 0) + 1;
    j.quote.lastFollowUp = time();
    pushSms(
      s,
      id,
      `Just checking in from Bronco Plumbing. Your ${j.service.toLowerCase()} quote is ready whenever you are: ${origin()}/quote/${id}. Questions? Call or text (682) 540-5053.`
    );
  });
}

export function setCustomerAddOn(id, enabled) {
  update((s) => {
    const j = s.jobs.find((x) => x.id === id);
    if (j?.quote?.addOn) j.quote.addOn.enabled = enabled;
  });
}

function approveQuoteIn(s, id, signedName) {
  {
    const j = s.jobs.find((x) => x.id === id);
    if (!j?.quote) return;
    const total = jobTotal(j);
    j.quote.status = "approved";
    j.quote.signedBy = signedName;
    j.quote.signedAt = new Date().toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
    j.status = "scheduled";
    if (!j.scheduledFor) j.scheduledFor = "Tomorrow · 9-11 AM";
    pushNotif(s, `${signedName} signed & approved the ${j.service} quote (${fmtMoney(total)}).`);
    if (j.quote.depositPct && j.depositInvoice?.status !== "paid") {
      const dep = Math.round((total * j.quote.depositPct) / 100);
      j.depositInvoice = { amount: dep, status: "pending", ts: time() };
      pushSms(
        s,
        id,
        `You're booked for ${j.scheduledFor}! Your ${j.quote.depositPct}% deposit invoice (${fmtMoney(dep)}) is ready. Pay securely online: ${origin()}/pay/${id}. Balance due on completion.`
      );
    } else {
      pushSms(
        s,
        id,
        `You're booked with Bronco Plumbing for ${j.scheduledFor}! We'll text you a reminder before your appointment and again when Danny is on the way.`
      );
    }
  }
}

export function approveQuote(id, signedName) {
  update((s) => approveQuoteIn(s, id, signedName));
}

export function markDepositPaid(id) {
  update((s) => {
    const j = s.jobs.find((x) => x.id === id);
    if (!j?.depositInvoice) return;
    j.depositInvoice.status = "paid";
    pushNotif(s, `Deposit paid: ${j.customer.name}, ${fmtMoney(j.depositInvoice.amount)}.`);
  });
}

/* ---------- contracts ---------- */

export function contractDefaults(job) {
  return {
    preparedBy: job.assignedTo || "colton",
    scope: [job.service, job.desc].filter(Boolean).join(": "),
    startWindow: job.scheduledFor || "To be scheduled",
    duration: "About half a day",
    materials: "bronco",
    exclusions: "Drywall, paint and finish repair after any access cuts.",
    notes: "",
  };
}

export function saveContract(id, details) {
  update((s) => {
    const j = s.jobs.find((x) => x.id === id);
    if (!j || j.contract?.status === "signed") return;
    j.contract = {
      ...(j.contract || {}),
      ...details,
      status: j.contract?.status || "draft",
      updatedAt: time(),
    };
  });
}

export function sendContract(id, details) {
  update((s) => {
    const j = s.jobs.find((x) => x.id === id);
    if (!j || j.contract?.status === "signed") return;
    j.contract = { ...(j.contract || {}), ...details, status: "sent", sentAt: time() };
    pushSms(
      s,
      id,
      `Your service agreement from Bronco Plumbing is ready. Review and sign here: ${origin()}/contract/${id}`
    );
  });
}

export function signContract(id, signedName) {
  update((s) => {
    const j = s.jobs.find((x) => x.id === id);
    if (!j?.contract || j.contract.status === "signed") return;
    j.contract.status = "signed";
    j.contract.signedBy = signedName;
    j.contract.signedAt = new Date().toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
    pushNotif(s, `${signedName} signed the service agreement for ${j.service}.`);
    // one signature covers both: the agreement also counts as quote approval
    if (j.quote?.lineItems?.length && j.quote.status !== "approved") {
      approveQuoteIn(s, id, signedName);
    }
  });
}

/* ---------- invoices ---------- */

export function sendInvoice(id) {
  update((s) => {
    const j = s.jobs.find((x) => x.id === id);
    if (!j) return;
    const depositPaid = j.depositInvoice?.status === "paid" ? j.depositInvoice.amount : 0;
    const amount = Math.max(0, jobTotal(j) - depositPaid);
    j.invoice = { amount, status: "pending", ts: time() };
    pushSms(
      s,
      id,
      `Here's your invoice from Bronco Plumbing for ${fmtMoney(amount)}. Pay securely online: ${origin()}/pay/${id}`
    );
  });
}

export function markPaid(id) {
  update((s) => {
    const j = s.jobs.find((x) => x.id === id);
    if (!j) return;
    if (j.invoice) j.invoice.status = "paid";
    j.status = "paid";
    pushNotif(s, `Payment received: ${j.customer.name}, ${fmtMoney(j.invoice?.amount || jobTotal(j))}.`);
    pushSms(
      s,
      id,
      `Thanks for choosing Bronco Plumbing! One quick link before we go: leave us a Google review and grab free seasonal tips (freeze warnings, flush reminders) all in one spot. It means the world to Colton & Danny: ${origin()}/review`
    );
  });
}

/* ---------- missed-call demo ---------- */

export const SARAH_ID = "bp-5192";

export const SARAH_TRANSCRIPT = [
  { from: "ai", body: "Hi, you've reached Bronco Plumbing's assistant. Colton's on a job right now, but I can get you taken care of. What's going on?" },
  { from: "caller", body: "My water heater is leaking all over the garage floor" },
  { from: "ai", body: "Sorry to hear that, let's get someone out. Is water actively spraying, or a steady leak?" },
  { from: "caller", body: "Steady leak, but it's getting worse" },
  { from: "ai", body: "Got it. What's the address?" },
  { from: "caller", body: "412 Bluebonnet Dr, Keller" },
  { from: "ai", body: "And the best number for a callback?" },
  { from: "caller", body: "817-555-0142. Can you tell me what this will cost?" },
  { from: "ai", body: "I can't quote pricing. Colton confirms every price personally. I've marked this urgent and he'll text you shortly. If you can reach it safely, shut the cold-water valve on top of the heater." },
];

export function createSarahJob() {
  update((s) => {
    if (s.jobs.some((x) => x.id === SARAH_ID)) return;
    s.jobs.unshift({
      id: SARAH_ID,
      customer: {
        name: "Sarah Mitchell",
        phone: "(817) 555-0142",
        address: "412 Bluebonnet Dr",
        city: "Keller",
      },
      service: "Water Heater Leak",
      desc: "Water heater leaking in the garage. Steady leak, getting worse. Wants ASAP. Intake captured by AI from a missed call at 2:14 PM.",
      value: 0,
      status: "new",
      source: "Missed Call",
      aiAnswered: true,
      urgent: true,
      coords: [32.928, -97.241],
      fresh: true,
      messages: [
        {
          from: "bronco",
          body: "Hi Sarah, this is Bronco Plumbing's assistant. Sorry we missed you! I've got your info and marked your water heater leak urgent. Colton will follow up ASAP.",
          ts: time(),
          auto: true,
        },
      ],
    });
  });
}

export function confirmSarahLead() {
  update((s) => {
    const j = s.jobs.find((x) => x.id === SARAH_ID);
    if (!j || j.confirmed) return;
    j.confirmed = true;
    pushSms(
      s,
      SARAH_ID,
      "Sarah, Colton with Bronco Plumbing. Got your message about the water heater. I'll call you in the next 15 minutes to get you scheduled today."
    );
  });
}

/* ---------- manual intake (customer calls in, Colton types it up) ---------- */

export const SERVICE_TYPES = [
  "Water Heater",
  "Drain Cleaning",
  "Slab Leak",
  "Burst or Leaking Pipe",
  "Toilet or Fixture",
  "Sewer",
  "Gas Line",
  "Something else",
];

export function createManualJob(form) {
  const id = "bp-" + Math.floor(1000 + Math.random() * 9000);
  update((s) => {
    const assignedTo = form.assignedTo || null;
    s.jobs.unshift({
      id,
      customer: {
        name: form.name,
        phone: form.phone,
        address: form.address,
        city: form.city,
      },
      service: form.service,
      desc: form.desc,
      value: Math.max(0, Number(form.value) || 0),
      status: form.window ? "scheduled" : "new",
      source: form.source || "Call",
      urgent: Boolean(form.urgent),
      scheduledFor: form.window || null,
      assignedTo,
      order: assignedTo
        ? Math.max(0, ...s.jobs.filter((x) => x.assignedTo === assignedTo).map((x) => x.order || 0)) + 1
        : undefined,
      coords: [32.86 + Math.random() * 0.08, -97.32 + Math.random() * 0.08],
      fresh: true,
      messages: [],
    });
    if (assignedTo) s.runOrderTs = Date.now();
    pushNotif(s, `New job added: ${form.name} (${form.city}), ${form.service.toLowerCase()}.`);
    if (form.textConfirm && form.window) {
      pushSms(
        s,
        id,
        `You're scheduled with Bronco Plumbing for ${form.window}. We'll text you when we're on the way. Need to change it? (682) 540-5053.`
      );
    }
  });
  return id;
}

/* ---------- online booking (Google Business Profile appointment link) ---------- */

export function createBookingJob(form) {
  const id = "bp-" + Math.floor(1000 + Math.random() * 9000);
  update((s) => {
    s.jobs.unshift({
      id,
      customer: {
        name: form.name,
        phone: form.phone,
        address: form.address,
        city: form.city,
      },
      service: form.service,
      desc: form.desc,
      value: 0,
      status: "new",
      source: "Google",
      urgent: form.urgent,
      requestedWindow: form.window,
      coords: [32.86 + Math.random() * 0.08, -97.32 + Math.random() * 0.08],
      fresh: true,
      messages: [],
    });
    pushNotif(
      s,
      `New booking request from Google: ${form.name} (${form.city}), ${form.service.toLowerCase()}. Wants ${form.window.toLowerCase()}.`
    );
    pushSms(
      s,
      id,
      `Hi ${form.name.split(" ")[0]}, this is Bronco Plumbing. Got your request! Colton will look it over and text you a firm quote shortly. We never price sight-unseen, so the number you get is the number you pay.`
    );
  });
  return id;
}

/* ---------- settings / integrations ---------- */

export const DEFAULT_SETTINGS = {
  twilioNumber: "(682) 540-5053",
  forwardTo: "Colton's cell",
  aiAnswering: true,
  aiDisclosure: true,
  voice: "Weston (TX male, warm)",
  smsAutoReply: true,
  stripeConnected: true,
  payoutSchedule: "daily",
  financingEnabled: true,
};

export function getSettings(state) {
  return { ...DEFAULT_SETTINGS, ...(state?.settings || {}) };
}

export function saveSettings(patch) {
  update((s) => {
    s.settings = { ...DEFAULT_SETTINGS, ...(s.settings || {}), ...patch };
  });
}

/* ---------- review / newsletter ---------- */

export function addNewsletterEmail(email) {
  update((s) => {
    s.newsletter = s.newsletter || [];
    if (s.newsletter.some((e) => e.email === email)) return;
    s.newsletter.unshift({
      email,
      ts: new Date().toLocaleDateString("en-US", { month: "short", day: "numeric" }),
    });
  });
}
