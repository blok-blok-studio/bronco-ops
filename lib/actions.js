"use client";

// Client-side action layer. Every mutation POSTs to /api/actions where the
// real logic runs against Postgres (lib/server/ops.js). Signatures are kept
// identical to the old localStorage version so components didn't change.

export const fmtMoney = (n) => "$" + Number(n || 0).toLocaleString("en-US");

export function toast(detail) {
  window.dispatchEvent(new CustomEvent("bronco-toast", { detail }));
}

// Good/Better/Best aware: a quote either has flat lineItems or tiered
// options; the effective items follow the customer's selection (falling back
// to the recommended tier, then the first).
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

async function call(action, args) {
  try {
    const res = await fetch("/api/actions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, args }),
    });
    if (!res.ok) {
      toast({ kind: "notif", body: "That didn't save. Check your connection and try again." });
      return null;
    }
    const data = await res.json();
    (data.toasts || []).forEach((t) => toast(t));
    window.dispatchEvent(new Event("bronco-refresh"));
    return data.result ?? true;
  } catch {
    toast({ kind: "notif", body: "Offline? That didn't save." });
    return null;
  }
}

/* ---------- board ---------- */

export const moveJob = (id, status) => call("moveJob", { id, status });
export const deleteJob = (id) => call("deleteJob", { id });
export const archiveJob = (id) => call("archiveJob", { id });
export const markLost = (id, reason, note) => call("markLost", { id, reason, note });
export const reopenLead = (id) => call("reopenLead", { id });
export const setJobTest = (id, test) => call("setJobTest", { id, test });
export const setLsaLeadId = (id, lsaLeadId) => call("setLsaLeadId", { id, lsaLeadId });
export const unarchiveJob = (id) => call("unarchiveJob", { id });
export const assignJob = (id, who) => call("assignJob", { id, who });
export const nudgeRunOrder = (id, dir) => call("nudgeRunOrder", { id, dir });
export const setJobValue = (id, value) => call("setJobValue", { id, value });
export const setJobTaxable = (id, taxable) => call("setJobTaxable", { id, taxable });
export const setMaterialsCost = (id, value) => call("setMaterialsCost", { id, value });
export const setJobCoords = (id, coords) => call("setJobCoords", { id, coords });

// Live crew roster, keyed username -> display name. Seeded with the founding
// crew so labels render before the first /api/state response, then replaced
// with the User-table roster on every state load (see setTechRoster in
// store.js). Components read it like a constant; it is deliberately mutable.
export const TECH_NAMES = { colton: "Colton", luke: "Luke" };

export function setTechRoster(techs) {
  if (!Array.isArray(techs) || !techs.length) return;
  for (const k of Object.keys(TECH_NAMES)) delete TECH_NAMES[k];
  for (const t of techs) TECH_NAMES[t.username] = t.name;
}

/* ---------- scheduling ---------- */

// Colton books in two-hour windows, 8 AM to 6 PM.
export const SCHEDULE_WINDOWS = ["8-10 AM", "10 AM-12 PM", "12-2 PM", "2-4 PM", "4-6 PM"];

export function scheduleDate(offsetDays = 0) {
  return new Date(Date.now() + offsetDays * 86400000).toLocaleDateString("en-CA");
}

export function scheduleDayLabel(i) {
  if (i === 0) return "Today";
  if (i === 1) return "Tomorrow";
  return new Date(Date.now() + i * 86400000).toLocaleDateString("en-US", { weekday: "long" });
}

// Quick-pick slots for the public booking page (crew screens use the full
// SchedulePicker instead).
export function buildScheduleSlots() {
  return [
    { date: scheduleDate(0), window: "12-2 PM", label: "Today · 12-2 PM" },
    { date: scheduleDate(0), window: "4-6 PM", label: "Today · 4-6 PM" },
    { date: scheduleDate(1), window: "8-10 AM", label: "Tomorrow · 8-10 AM" },
    { date: scheduleDate(1), window: "12-2 PM", label: "Tomorrow · 12-2 PM" },
  ];
}

export const setSchedule = (id, slot) =>
  call("setSchedule", { id, date: slot.date, window: slot.window });

/* ---------- tech status / GPS ---------- */

export const onMyWay = (id) => call("onMyWay", { id });
export const startJob = (id) => call("startJob", { id });
export const completeJob = (id, closeout) => call("completeJob", { id, ...closeout });
export const updateLiveLocation = (id, loc) => call("updateLiveLocation", { id, loc });

/* ---------- quotes ---------- */

export const sendQuote = (id, quote) => call("sendQuote", { id, quote });
export const sendQuoteFollowUp = (id) => call("sendQuoteFollowUp", { id });
export const setCustomerAddOn = (id, enabled) => call("setCustomerAddOn", { id, enabled });
export const approveQuote = (id, signedName, option) => call("approveQuote", { id, signedName, option });

/* ---------- contracts ---------- */

// Workmanship warranty, per contract. It used to be the words "one year"
// hardcoded into the contract page and the quote page separately, which meant
// a 10-year water heater printed a 1-year warranty two screens apart.
// Anything goes in the field; these are just the ones Colton reaches for.
export const WARRANTY_TERMS = ["1 year", "2 years", "5 years", "10 years", "Lifetime"];

// Nothing here is prose. Colton writes every section himself (decided on the
// 2026-10-07 call: the generated wording was the one thing that sent him back
// to Housecall Pro). Only the facts the job already knows are pre-filled.
export function contractDefaults(job) {
  return {
    preparedBy: job.assignedTo || "colton",
    sections: [],
    startWindow: job.scheduledFor || "",
    duration: "",
    materials: "bronco",
    warrantyTerm: "",
  };
}

export { contractSections, bodyLines, bodyBlocks, hasSectionText } from "./contract-text.js";

// The warranty a customer-facing page should print for a job. Empty when the
// crew left it blank: a typed "10-year" header must never sit above a default
// "1 year" sentence, so there is no fallback any more.
export function warrantyTermOf(job) {
  const t = job?.contract?.warrantyTerm;
  return typeof t === "string" && t.trim() ? t.trim() : "";
}

// "5 years" reads as "for five years from completion", but "Lifetime" does
// not, so the sentence is built here rather than glued together on the page.
// Empty when no term is set.
export function warrantyPhrase(job) {
  const term = warrantyTermOf(job);
  if (!term) return "";
  if (/^lifetime/i.test(term)) return "for the lifetime of the work";
  return `for ${term.toLowerCase()} from completion`;
}

export const saveContract = (id, details) => call("saveContract", { id, details });
export const sendContract = (id, details) => call("sendContract", { id, details });
export const signContract = (id, signedName) => call("signContract", { id, signedName });

/* ---------- invoices / payments ---------- */

export const markDepositPaid = (id, method) => call("markDepositPaid", { id, method });
export const sendInvoice = (id, email) => call("sendInvoice", { id, email });
export const markPaid = (id, method) => call("markPaid", { id, method });

/* ---------- card held as security ---------- */

// Nothing here ever touches a card number: the browser hands Stripe the
// card and hands us back only the PaymentMethod id it minted.
export const saveCardOnFile = (id, paymentMethodId, authorizedBy) =>
  call("saveCardOnFile", { id, paymentMethodId, authorizedBy });
export const removeCardOnFile = (id) => call("removeCardOnFile", { id });
export const chargeCardOnFile = (id) => call("chargeCardOnFile", { id });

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

export const recordExpense = (expense) => call("recordExpense", { expense });
export const deleteExpense = (id) => call("deleteExpense", { id });
export const recordPayment = (payment) => call("recordPayment", { payment });

/* ---------- intake ---------- */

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

export const createManualJob = (form) => call("createManualJob", { form });
export const createBookingJob = (form) => call("createBookingJob", { form });

/* ---------- newsletter / settings ---------- */

export const addNewsletterEmail = (email) => call("addNewsletterEmail", { email });
export const sendNewsletter = (subject, body) => call("sendNewsletter", { subject, body });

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

export function getSettings(state) {
  return { ...DEFAULT_SETTINGS, ...(state?.settings || {}) };
}

export const saveSettings = (patch) => call("saveSettings", { patch });
export const addTech = (username, name) => call("addTech", { username, name });

export const completeOnboarding = () => call("completeOnboarding", {});

/* ---------- media ---------- */

export const recordMedia = (media) => call("recordMedia", { media });

/* ---------- price book / notes ---------- */

export const savePriceBookItem = (item) => call("savePriceBookItem", { item });
export const deletePriceBookItem = (id) => call("deletePriceBookItem", { id });
export const addJobNote = (id, body) => call("addJobNote", { id, body });
export const sendCustomerText = (id, body) => call("sendCustomerText", { id, body });

/* ---------- memberships / run order ---------- */

export const MEMBERSHIP_PLANS = [
  { plan: "Bronco Care Basic", pricePerYear: 99, visitsPerYear: 1 },
  { plan: "Bronco Care Plus", pricePerYear: 199, visitsPerYear: 2 },
];

export const sellMembership = (args) => call("sellMembership", args);
export const cancelMembership = (id) => call("cancelMembership", { id });
export const optimizeRunOrder = (tech) => call("optimizeRunOrder", { tech });
export const deleteMedia = (id) => call("deleteMedia", { id });
