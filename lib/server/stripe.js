import "server-only";
import { normalizeEmail } from "../validation";

const STRIPE_API = "https://api.stripe.com/v1";
const CACHE_MS = 60_000;

let dashboardCache = { data: null, at: 0 };

export class StripeDashboardError extends Error {
  constructor(message, status = 502) {
    super(message);
    this.name = "StripeDashboardError";
    this.status = status;
  }
}

export class StripeInvoiceError extends Error {
  constructor(message, status = 502) {
    super(message);
    this.name = "StripeInvoiceError";
    this.status = status;
  }
}

function stripeKey() {
  return process.env.STRIPE_SECRET_KEY?.trim() || "";
}

export function stripeConfigured() {
  return Boolean(stripeKey());
}

function stripeInvoiceKey() {
  return process.env.STRIPE_INVOICE_SECRET_KEY?.trim() || "";
}

export function stripeInvoiceConfigured() {
  return Boolean(stripeInvoiceKey());
}

// A Stripe TaxRate id (txr_…) created once in the dashboard. Tax is applied
// only when this is set AND the individual job is flagged taxable, so an
// unset variable is a hard off switch for every job at once — same shape as
// the Twilio, Resend and ElevenLabs kill switches.
//
// Deliberately a fixed rate rather than Stripe Tax (automatic_tax): that bills
// 0.5% per transaction and needs a full address to be accurate, and Bronco
// only stores line1 and city. Without a postal code, DFW's per-city and
// special-district rates would be guesswork.
export function stripeTaxRateId() {
  return process.env.STRIPE_TAX_RATE_ID?.trim() || "";
}

export function taxConfigured() {
  return Boolean(stripeTaxRateId());
}

async function stripePost(path, params, idempotencyKey) {
  const key = stripeInvoiceKey();
  if (!key) throw new StripeInvoiceError("Stripe invoicing is not configured", 503);

  const body = new URLSearchParams();
  for (const [name, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") body.set(name, String(value));
  }

  let response;
  try {
    response = await fetch(`${STRIPE_API}${path}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/x-www-form-urlencoded",
        ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}),
      },
      body,
      cache: "no-store",
      signal: AbortSignal.timeout(12_000),
    });
  } catch (error) {
    throw new StripeInvoiceError(
      error?.name === "TimeoutError" ? "Stripe timed out" : "Stripe is unavailable"
    );
  }

  const out = await response.json().catch(() => ({}));
  if (!response.ok) {
    console.error("Stripe invoice request failed", {
      path,
      status: response.status,
      type: out?.error?.type,
      code: out?.error?.code,
      param: out?.error?.param,
      message:
        typeof out?.error?.message === "string"
          ? out.error.message.slice(0, 500)
          : undefined,
      requestId: response.headers.get("request-id"),
    });
    throw new StripeInvoiceError(
      response.status === 401 || response.status === 403
        ? "Stripe rejected the invoicing API key or its permissions"
        : "Stripe could not create the invoice",
      response.status === 401 || response.status === 403 ? 503 : 502
    );
  }
  return out;
}

export function createStripeCustomer(customer) {
  return stripePost(
    "/customers",
    {
      name: customer.name,
      email: customer.email,
      phone: customer.phone,
      "address[line1]": customer.address,
      "address[city]": customer.city,
      "address[country]": "US",
      description: "Bronco Ops customer",
      "metadata[bronco_customer_id]": customer.id,
    },
    `bronco-customer-${customer.id}`
  );
}

export function updateStripeCustomer(customerId, customer) {
  return stripePost(`/customers/${encodeURIComponent(customerId)}`, {
    name: customer.name,
    email: customer.email,
    phone: customer.phone,
    "address[line1]": customer.address,
    "address[city]": customer.city,
    "address[country]": "US",
    description: "Bronco Ops customer",
    "metadata[bronco_customer_id]": customer.id,
  });
}

export function createStripeInvoice({ customerId, job, kind, amount, version }) {
  const label = kind === "deposit" ? "Deposit invoice" : "Final invoice";
  // Both conditions have to hold. A job flagged taxable on an account with no
  // rate configured is charged untaxed rather than erroring, which keeps the
  // failure mode "same as today" instead of "invoice won't send".
  const taxRate = job.taxable ? stripeTaxRateId() : "";
  // send_invoice is what lets Stripe email the hosted link, and Stripe refuses
  // to create one for a customer with no email. A card taken in person, or
  // one held on file, never sends anything, so those customers get a
  // charge_automatically invoice instead: same PaymentIntent, same
  // invoice.paid, nothing emailed. auto_advance stays off either way so
  // Stripe never tries to collect on its own.
  const emailed = Boolean(normalizeEmail(job.customer?.email));
  return stripePost(
    "/invoices",
    {
      customer: customerId,
      ...(emailed
        ? {
            collection_method: "send_invoice",
            days_until_due: process.env.STRIPE_INVOICE_DAYS_UNTIL_DUE || "7",
          }
        : { collection_method: "charge_automatically" }),
      auto_advance: "false",
      ...(taxRate ? { "default_tax_rates[0]": taxRate } : {}),
      description: `${label} · ${job.service}`.slice(0, 500),
      footer: "Thank you for choosing Bronco Plumbing. Questions? Call (682) 540-5053.",
      "metadata[bronco_job_id]": job.id,
      "metadata[bronco_public_token]": job.publicToken,
      "metadata[bronco_payment_kind]": kind,
      "metadata[bronco_amount_dollars]": amount,
      "metadata[bronco_invoice_version]": version,
    },
    `bronco-invoice-${job.id}-${kind}-${version}`
  );
}

export function createStripeInvoiceItem({ customerId, invoiceId, job, kind, amount, version }) {
  const prefix = kind === "deposit" ? "Deposit" : "Final balance";
  const detail = [job.service, job.desc].filter(Boolean).join(" — ");
  return stripePost(
    "/invoiceitems",
    {
      customer: customerId,
      invoice: invoiceId,
      amount: Math.round(amount * 100),
      currency: "usd",
      description: `${prefix}: ${detail}`.slice(0, 500),
      "metadata[bronco_job_id]": job.id,
      "metadata[bronco_payment_kind]": kind,
    },
    `bronco-invoice-item-${job.id}-${kind}-${version}`
  );
}

// Finalizing is also where Stripe creates the invoice's PaymentIntent, and
// confirmation_secret is that intent's client secret. Expanding it here means
// the in-person card form can be handed the secret without a second round
// trip, and paying through it settles THIS invoice — so invoice.paid stays
// the only event that marks a job paid and nothing can double-count a sale.
export function finalizeStripeInvoice({ invoiceId, jobId, kind, version }) {
  return stripePost(
    `/invoices/${encodeURIComponent(invoiceId)}/finalize`,
    { auto_advance: "false", "expand[0]": "confirmation_secret" },
    `bronco-invoice-finalize-${jobId}-${kind}-${version}`
  );
}

// For an invoice finalized before this shipped, or one whose stored secret we
// no longer trust: re-read it. Uses the invoicing key, not the read-only
// dashboard key, because that one has no invoice permissions.
async function stripeInvoiceGet(path, params = {}) {
  const key = stripeInvoiceKey();
  if (!key) throw new StripeInvoiceError("Stripe invoicing is not configured", 503);

  const url = new URL(`${STRIPE_API}${path}`);
  for (const [name, value] of Object.entries(params)) {
    if (value !== undefined && value !== null) url.searchParams.set(name, String(value));
  }

  let response;
  try {
    response = await fetch(url, {
      headers: { Authorization: `Bearer ${key}` },
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
  } catch (error) {
    throw new StripeInvoiceError(
      error?.name === "TimeoutError" ? "Stripe timed out" : "Stripe is unavailable"
    );
  }

  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    console.error("Stripe invoice read failed", {
      path,
      status: response.status,
      type: body?.error?.type,
      code: body?.error?.code,
      requestId: response.headers.get("request-id"),
    });
    throw new StripeInvoiceError(
      response.status === 401 || response.status === 403
        ? "Stripe rejected the invoicing API key or its permissions"
        : "Stripe could not read the invoice",
      response.status === 401 || response.status === 403 ? 503 : 502
    );
  }
  return body;
}

export function retrieveStripeInvoice(invoiceId) {
  return stripeInvoiceGet(`/invoices/${encodeURIComponent(invoiceId)}`, {
    "expand[]": "confirmation_secret",
  });
}

// Stripe returns the secret nested; keep the digging in one place.
export function confirmationSecretOf(invoice) {
  const secret = invoice?.confirmation_secret?.client_secret;
  return typeof secret === "string" && secret ? secret : null;
}

// A publishable key is safe in the browser, and its absence is the kill
// switch for the whole in-person card form: no key, no button.
export function stripePublishableKey() {
  return process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY?.trim() || "";
}

export function cardCollectionConfigured() {
  return Boolean(stripeInvoiceKey() && stripePublishableKey());
}

export function voidStripeInvoice({ invoiceId, jobId, kind }) {
  return stripePost(
    `/invoices/${encodeURIComponent(invoiceId)}/void`,
    {},
    `bronco-invoice-void-${jobId}-${kind}-${invoiceId}`
  );
}

// Keeping a card as security, without charging it yet. A SetupIntent collects
// the card and the customer's permission to use it later; because it is
// created against the Stripe Customer, the resulting PaymentMethod attaches to
// them automatically and is there when the job is finished.
//
// usage=off_session is the important part: it records that the charge will
// happen when the customer is not sitting in front of the form, which is
// exactly the situation this exists for.
export function createStripeSetupIntent({ customerId, jobId }) {
  return stripePost(
    "/setup_intents",
    {
      customer: customerId,
      usage: "off_session",
      "payment_method_types[0]": "card",
      "metadata[bronco_job_id]": jobId,
    },
    // Not idempotent across attempts on purpose: a customer whose first card
    // is declined has to be able to try another one.
    undefined
  );
}

export function retrieveStripePaymentMethod(paymentMethodId) {
  return stripeInvoiceGet(`/payment_methods/${encodeURIComponent(paymentMethodId)}`);
}

// Detaching is what actually revokes a card. Forgetting it on our side alone
// would leave it attached to the customer and still chargeable.
export function detachStripePaymentMethod(paymentMethodId) {
  return stripePost(`/payment_methods/${encodeURIComponent(paymentMethodId)}/detach`, {});
}

// Charge the card we kept. Paying the invoice rather than charging the card
// directly keeps invoice.paid as the one event that records a sale, so a card
// on file cannot double-count against the customer paying the texted link.
export function payStripeInvoiceWithMethod({ invoiceId, paymentMethodId, jobId }) {
  return stripePost(
    `/invoices/${encodeURIComponent(invoiceId)}/pay`,
    { payment_method: paymentMethodId, off_session: "true" },
    `bronco-invoice-pay-${jobId}-${invoiceId}-${paymentMethodId}`
  );
}

async function stripeGet(path, params = {}) {
  const key = stripeKey();
  if (!key) throw new StripeDashboardError("Stripe is not configured", 503);

  const url = new URL(`${STRIPE_API}${path}`);
  for (const [name, value] of Object.entries(params)) {
    if (value !== undefined && value !== null) url.searchParams.set(name, String(value));
  }

  let response;
  try {
    response = await fetch(url, {
      headers: { Authorization: `Bearer ${key}` },
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
  } catch (error) {
    throw new StripeDashboardError(
      error?.name === "TimeoutError" ? "Stripe timed out" : "Stripe is unavailable"
    );
  }

  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    console.error("Stripe dashboard request failed", {
      path,
      status: response.status,
      type: body?.error?.type,
      requestId: response.headers.get("request-id"),
    });
    throw new StripeDashboardError(
      response.status === 401 || response.status === 403
        ? "Stripe rejected the configured API key"
        : "Stripe could not load the account data",
      response.status === 401 || response.status === 403 ? 503 : 502
    );
  }
  return body;
}

function moneyRow(row) {
  return {
    amount: Number(row?.amount) || 0,
    currency: String(row?.currency || "usd").toLowerCase(),
  };
}

function transactionRow(row) {
  return {
    id: row.id,
    amount: Number(row.amount) || 0,
    fee: Number(row.fee) || 0,
    net: Number(row.net) || 0,
    currency: String(row.currency || "usd").toLowerCase(),
    description: row.description || null,
    category: row.reporting_category || row.type || "other",
    status: row.status || "unknown",
    createdAt: new Date(Number(row.created) * 1000).toISOString(),
    availableAt: new Date(Number(row.available_on || row.created) * 1000).toISOString(),
  };
}

function payoutRow(row) {
  return {
    id: row.id,
    amount: Number(row.amount) || 0,
    currency: String(row.currency || "usd").toLowerCase(),
    status: row.status || "unknown",
    method: row.method || "standard",
    automatic: Boolean(row.automatic),
    description: row.description || row.statement_descriptor || null,
    createdAt: new Date(Number(row.created) * 1000).toISOString(),
    arrivalAt: new Date(Number(row.arrival_date || row.created) * 1000).toISOString(),
  };
}

export async function getStripeDashboard({ fresh = false } = {}) {
  if (!stripeConfigured()) return { configured: false };
  if (!fresh && dashboardCache.data && Date.now() - dashboardCache.at < CACHE_MS) {
    return dashboardCache.data;
  }

  const [balance, transactions, payouts] = await Promise.all([
    stripeGet("/balance"),
    stripeGet("/balance_transactions", { limit: 100 }),
    stripeGet("/payouts", { limit: 12 }),
  ]);

  const data = {
    configured: true,
    livemode: Boolean(balance.livemode),
    available: (balance.available || []).map(moneyRow),
    pending: (balance.pending || []).map(moneyRow),
    instantAvailable: (balance.instant_available || []).map(moneyRow),
    transactions: (transactions.data || []).map(transactionRow),
    payouts: (payouts.data || []).map(payoutRow),
    hasMoreTransactions: Boolean(transactions.has_more),
    updatedAt: new Date().toISOString(),
  };

  dashboardCache = { data, at: Date.now() };
  return data;
}
