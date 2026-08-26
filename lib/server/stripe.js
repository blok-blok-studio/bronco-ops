import "server-only";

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

function stripeKey() {
  return process.env.STRIPE_SECRET_KEY?.trim() || "";
}

export function stripeConfigured() {
  return Boolean(stripeKey());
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
