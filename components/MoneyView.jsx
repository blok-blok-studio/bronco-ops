"use client";

import { useEffect, useState } from "react";
import {
  EXPENSE_CATEGORIES,
  deleteExpense,
  fmtMoney,
  recordExpense,
  recordPayment,
} from "@/lib/actions";

const monthKey = (d) => {
  const dt = new Date(d);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}`;
};
const monthLabel = (key) =>
  new Date(key + "-02").toLocaleDateString("en-US", { month: "short", year: "numeric" });

function Stat({ label, value, sub, tone }) {
  return (
    <div className="rounded-xl border border-white/10 bg-graphite/60 p-3">
      <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">{label}</p>
      <p className={`font-display text-2xl font-bold ${tone || ""}`}>{value}</p>
      {sub && <p className="text-[10px] text-slate-600">{sub}</p>}
    </div>
  );
}

const stripeMoney = (amount, currency = "usd") =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: String(currency).toUpperCase(),
  }).format((Number(amount) || 0) / 100);

const balanceText = (rows) =>
  rows?.length ? rows.map((row) => stripeMoney(row.amount, row.currency)).join(" · ") : "$0.00";

const titleCase = (value) =>
  String(value || "activity")
    .replaceAll("_", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());

function StripeDashboard() {
  const [refresh, setRefresh] = useState(0);
  const [result, setResult] = useState({ loading: true, data: null, error: null });

  useEffect(() => {
    let alive = true;
    fetch(`/api/stripe/dashboard${refresh ? "?refresh=1" : ""}`, { cache: "no-store" })
      .then(async (response) => {
        const body = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(body.error || "Stripe account data is unavailable");
        return body;
      })
      .then((data) => alive && setResult({ loading: false, data, error: null }))
      .catch((error) => alive && setResult({ loading: false, data: null, error: error.message }));
    return () => {
      alive = false;
    };
  }, [refresh]);

  const refreshStripe = () => {
    setResult((current) => ({ ...current, loading: true, error: null }));
    setRefresh((n) => n + 1);
  };

  if (result.loading && !result.data) {
    return (
      <div className="mb-4 rounded-xl border border-white/10 bg-graphite/60 p-5 text-center text-sm text-slate-500">
        Loading Stripe account…
      </div>
    );
  }

  if (result.error) {
    return (
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-400/20 bg-red-400/5 p-4">
        <div>
          <p className="font-semibold text-red-300">Stripe could not load</p>
          <p className="text-xs text-slate-500">{result.error}</p>
        </div>
        <button onClick={refreshStripe} className="rounded-lg bg-white/10 px-3 py-2 text-xs font-bold hover:bg-white/20">
          Try again
        </button>
      </div>
    );
  }

  const data = result.data;
  if (!data?.configured) {
    return (
      <div className="mb-4 rounded-xl border border-amber-300/20 bg-amber-300/5 p-4">
        <p className="font-semibold text-amber-200">Stripe API is ready to connect</p>
        <p className="mt-1 text-xs leading-relaxed text-slate-400">
          Add <code className="text-slate-300">STRIPE_SECRET_KEY</code> to the server environment.
          Balances, fees, activity and payouts will appear here automatically after the next deploy.
        </p>
      </div>
    );
  }

  const recentFees = data.transactions.reduce((total, row) => total + row.fee, 0);
  const feeCurrency = data.transactions.find((row) => row.fee)?.currency || data.available[0]?.currency || "usd";

  return (
    <section className="mb-4 overflow-hidden rounded-xl border border-brand/25 bg-graphite/50">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-graphite px-4 py-3">
        <div className="flex items-center gap-2">
          <h2 className="font-display text-lg font-bold">Stripe account</h2>
          <span className={`rounded px-1.5 py-0.5 text-[9px] font-bold uppercase ${data.livemode ? "bg-brand/20 text-brand-bright" : "bg-amber-300/10 text-amber-200"}`}>
            {data.livemode ? "Live" : "Test mode"}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[10px] text-slate-600">
            Updated {new Date(data.updatedAt).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}
          </span>
          <button
            disabled={result.loading}
            onClick={refreshStripe}
            className="rounded-lg bg-white/10 px-2.5 py-1.5 text-[10px] font-bold hover:bg-white/20 disabled:opacity-50"
          >
            {result.loading ? "Refreshing…" : "Refresh"}
          </button>
          <a href="https://dashboard.stripe.com/" target="_blank" rel="noreferrer" className="rounded-lg bg-white/10 px-2.5 py-1.5 text-[10px] font-bold hover:bg-white/20">
            Open Stripe ↗
          </a>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 p-3 sm:grid-cols-4">
        <Stat label="Available" value={balanceText(data.available)} tone="text-brand-bright" />
        <Stat label="Pending" value={balanceText(data.pending)} tone="text-chrome" />
        <Stat label="Instant available" value={balanceText(data.instantAvailable)} tone="text-chrome" />
        <Stat label="Fees · recent 100" value={stripeMoney(recentFees, feeCurrency)} tone="text-silver" />
      </div>

      <div className="grid border-t border-white/10 lg:grid-cols-2">
        <div className="lg:border-r lg:border-white/10">
          <p className="px-3 py-2 text-[10px] font-semibold uppercase tracking-wider text-slate-500">Stripe activity</p>
          {data.transactions.length === 0 && <p className="p-4 text-center text-xs text-slate-600">No Stripe activity yet.</p>}
          {data.transactions.slice(0, 12).map((row) => (
            <div key={row.id} className="flex items-center justify-between border-t border-white/5 px-3 py-2 text-sm">
              <div className="min-w-0">
                <p className="truncate font-semibold text-chrome">{row.description || titleCase(row.category)}</p>
                <p className="text-[10px] text-slate-600">
                  {new Date(row.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })} · {titleCase(row.category)} · {row.status}
                  {row.fee ? ` · ${stripeMoney(row.fee, row.currency)} fee` : ""}
                </p>
              </div>
              <p className={`shrink-0 font-bold ${row.net >= 0 ? "text-brand-bright" : "text-silver"}`}>
                {row.net > 0 ? "+" : ""}{stripeMoney(row.net, row.currency)}
              </p>
            </div>
          ))}
          {data.hasMoreTransactions && <p className="border-t border-white/5 px-3 py-2 text-center text-[10px] text-slate-600">Showing the newest 100 transactions.</p>}
        </div>

        <div>
          <p className="px-3 py-2 text-[10px] font-semibold uppercase tracking-wider text-slate-500">Payouts to bank</p>
          {data.payouts.length === 0 && <p className="p-4 text-center text-xs text-slate-600">No Stripe payouts yet.</p>}
          {data.payouts.map((payout) => (
            <div key={payout.id} className="flex items-center justify-between border-t border-white/5 px-3 py-2 text-sm">
              <div className="min-w-0">
                <p className="truncate font-semibold text-chrome">{payout.description || (payout.automatic ? "Automatic payout" : "Manual payout")}</p>
                <p className="text-[10px] text-slate-600">
                  Arrives {new Date(payout.arrivalAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })} · {titleCase(payout.status)} · {titleCase(payout.method)}
                </p>
              </div>
              <p className="shrink-0 font-bold text-chrome">{stripeMoney(payout.amount, payout.currency)}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function AddExpense({ jobs }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ category: EXPENSE_CATEGORIES[0], amount: "", note: "", jobId: "" });
  const inputCls =
    "rounded-lg border border-white/10 bg-black/40 px-2.5 py-2 text-sm outline-none placeholder:text-slate-600 focus:border-brand/60";
  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="rounded-lg bg-brand px-3 py-2 text-xs font-bold transition hover:bg-brand-bright"
      >
        + Add expense
      </button>
    );
  }
  return (
    <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
      <div className="flex w-full gap-2 sm:w-auto">
        <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className={inputCls + " min-w-0 flex-1 sm:flex-none"}>
          {EXPENSE_CATEGORIES.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <label className={`flex shrink-0 items-center gap-1 ${inputCls}`}>
          <span className="font-bold text-brand-bright">$</span>
          <input
            value={form.amount}
            onChange={(e) => setForm({ ...form, amount: e.target.value.replace(/[^0-9]/g, "") })}
            inputMode="numeric"
            placeholder="0"
            className="w-16 bg-transparent text-right outline-none"
          />
        </label>
      </div>
      <input
        value={form.note}
        onChange={(e) => setForm({ ...form, note: e.target.value })}
        placeholder="Note (supply house, gas…)"
        className={inputCls + " w-full min-w-0 sm:w-auto sm:flex-1"}
      />
      <select value={form.jobId} onChange={(e) => setForm({ ...form, jobId: e.target.value })} className={inputCls + " w-full sm:w-auto"}>
        <option value="">No job</option>
        {jobs.map((j) => (
          <option key={j.id} value={j.id}>
            {j.customer.name} · {j.service.slice(0, 22)}
          </option>
        ))}
      </select>
      <button
        disabled={!Number(form.amount)}
        onClick={() => {
          recordExpense({ ...form, jobId: form.jobId || null });
          setForm({ category: EXPENSE_CATEGORIES[0], amount: "", note: "", jobId: "" });
          setOpen(false);
        }}
        className="rounded-lg bg-brand px-3 py-2 text-xs font-bold transition hover:bg-brand-bright disabled:opacity-40"
      >
        Save
      </button>
      <button onClick={() => setOpen(false)} className="px-2 text-xs font-semibold text-slate-500 hover:text-white">
        Cancel
      </button>
    </div>
  );
}

function AddPayment({ jobs }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ kind: "other", method: "cash", amount: "", note: "", jobId: "" });
  const inputCls =
    "rounded-lg border border-white/10 bg-black/40 px-2.5 py-2 text-sm outline-none placeholder:text-slate-600 focus:border-brand/60";
  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="rounded-lg bg-white/10 px-3 py-2 text-xs font-bold transition hover:bg-white/20"
      >
        + Record cash/check
      </button>
    );
  }
  return (
    <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
      <div className="flex w-full gap-2 sm:w-auto">
        <select value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })} className={inputCls + " min-w-0 flex-1 sm:flex-none"}>
          <option value="other">Payment</option>
          <option value="refund">Refund</option>
        </select>
        <select value={form.method} onChange={(e) => setForm({ ...form, method: e.target.value })} className={inputCls + " min-w-0 flex-1 sm:flex-none"}>
          <option value="cash">Cash</option>
          <option value="check">Check</option>
          <option value="card">Card</option>
        </select>
        <label className={`flex shrink-0 items-center gap-1 ${inputCls}`}>
          <span className="font-bold text-brand-bright">$</span>
          <input
            value={form.amount}
            onChange={(e) => setForm({ ...form, amount: e.target.value.replace(/[^0-9]/g, "") })}
            inputMode="numeric"
            placeholder="0"
            className="w-16 bg-transparent text-right outline-none"
          />
        </label>
      </div>
      <select value={form.jobId} onChange={(e) => setForm({ ...form, jobId: e.target.value })} className={inputCls + " w-full sm:w-auto"}>
        <option value="">No job</option>
        {jobs.map((j) => (
          <option key={j.id} value={j.id}>
            {j.customer.name} · {j.service.slice(0, 22)}
          </option>
        ))}
      </select>
      <button
        disabled={!Number(form.amount)}
        onClick={() => {
          recordPayment({ ...form, jobId: form.jobId || null });
          setForm({ kind: "other", method: "cash", amount: "", note: "", jobId: "" });
          setOpen(false);
        }}
        className="rounded-lg bg-brand px-3 py-2 text-xs font-bold transition hover:bg-brand-bright disabled:opacity-40"
      >
        Save
      </button>
      <button onClick={() => setOpen(false)} className="px-2 text-xs font-semibold text-slate-500 hover:text-white">
        Cancel
      </button>
    </div>
  );
}

export default function MoneyView({ state }) {
  // Money on a test job (a relay check, a Stripe dry run) is not money.
  const testIds = new Set((state.jobs || []).filter((j) => j.isTest).map((j) => j.id));
  const notTest = (r) => !r.jobId || !testIds.has(r.jobId);
  const payments = (state.payments || []).filter(notTest);
  const expenses = (state.expenses || []).filter(notTest);
  const [nowKey] = useState(() => monthKey(Date.now()));
  const inMonth = (rows) => rows.filter((r) => monthKey(r.at) === nowKey);
  // refunds subtract from money-in
  const sum = (rows) => rows.reduce((s, r) => s + (r.kind === "refund" ? -r.amount : r.amount), 0);
  const collectedMo = sum(inMonth(payments));
  const spentMo = sum(inMonth(expenses));

  const months = {};
  for (const p of payments) {
    const k = monthKey(p.at);
    months[k] = months[k] || { in: 0, out: 0 };
    months[k].in += p.kind === "refund" ? -p.amount : p.amount;
  }
  for (const e of expenses) {
    const k = monthKey(e.at);
    months[k] = months[k] || { in: 0, out: 0 };
    months[k].out += e.amount;
  }

  const activeJobs = state.jobs.filter((j) => j.status !== "paid");

  return (
    <div>
      <StripeDashboard />

      <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-slate-500">Bronco Ops ledger</p>
      <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label="Collected this month" value={fmtMoney(collectedMo)} tone="text-brand-bright" />
        <Stat label="Spent this month" value={fmtMoney(spentMo)} tone="text-silver" />
        <Stat
          label="Net this month"
          value={fmtMoney(collectedMo - spentMo)}
          tone={collectedMo - spentMo >= 0 ? "text-brand-bright" : "text-red-400"}
        />
        <Stat
          label="Outstanding"
          value={fmtMoney(
            state.jobs.reduce(
              (s, j) =>
                s +
                (j.depositInvoice?.status === "pending" ? j.depositInvoice.amount : 0) +
                (j.invoice?.status === "pending" ? j.invoice.amount : 0),
              0
            )
          )}
          sub="invoices waiting on payment"
        />
      </div>

      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-graphite/60 p-3">
        <p className="text-xs leading-snug text-slate-400">
          Stripe card activity is shown live above. This ledger keeps job-attributed payments,
          cash and checks together with expenses for Bronco&rsquo;s operating P&amp;L.
        </p>
        <div className="flex flex-wrap gap-2">
          <AddPayment jobs={activeJobs} />
          <AddExpense jobs={state.jobs} />
          <a
            href="/api/export"
            className="rounded-lg bg-white/10 px-3 py-2 text-xs font-bold transition hover:bg-white/20"
          >
            ⬇ Export CSV
          </a>
        </div>
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        {/* payments ledger */}
        <div className="overflow-hidden rounded-xl border border-white/10">
          <p className="bg-graphite px-3 py-2 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            Money in
          </p>
          {payments.length === 0 && (
            <p className="bg-graphite/50 p-4 text-center text-xs text-slate-600">
              Payments appear here the moment an invoice gets paid.
            </p>
          )}
          {payments.slice(0, 30).map((p) => (
            <div key={p.id} className="flex items-center justify-between border-t border-white/5 bg-graphite/50 px-3 py-2 text-sm">
              <div className="min-w-0">
                <p className="truncate font-semibold text-chrome">
                  {p.customer || p.note || "Payment"}
                  <span className="ml-2 rounded bg-white/10 px-1.5 py-0.5 text-[9px] font-bold uppercase text-silver">
                    {p.kind} · {p.method}
                  </span>
                </p>
                <p className="text-[10px] text-slate-600">
                  {new Date(p.at).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                  {p.recordedBy ? ` · by ${p.recordedBy}` : ""}
                </p>
              </div>
              <p className={`shrink-0 font-bold ${p.kind === "refund" ? "text-red-400" : "text-brand-bright"}`}>
                {p.kind === "refund" ? "-" : ""}
                {fmtMoney(p.amount)}
              </p>
            </div>
          ))}
        </div>

        {/* expenses ledger */}
        <div className="overflow-hidden rounded-xl border border-white/10">
          <p className="bg-graphite px-3 py-2 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            Money out
          </p>
          {expenses.length === 0 && (
            <p className="bg-graphite/50 p-4 text-center text-xs text-slate-600">
              Parts bills, fuel, lead spend: log them here and margins get honest.
            </p>
          )}
          {expenses.slice(0, 30).map((e) => (
            <div key={e.id} className="group flex items-center justify-between border-t border-white/5 bg-graphite/50 px-3 py-2 text-sm">
              <div className="min-w-0">
                <p className="truncate font-semibold text-chrome">
                  {e.category}
                  {e.customer && <span className="text-slate-500"> · {e.customer}</span>}
                </p>
                <p className="truncate text-[10px] text-slate-600">
                  {new Date(e.at).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                  {e.note ? ` · ${e.note}` : ""}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <p className="font-bold text-silver">-{fmtMoney(e.amount)}</p>
                <button
                  onClick={() => deleteExpense(e.id)}
                  className="hidden text-slate-600 hover:text-red-400 group-hover:block pointer-coarse:block"
                  aria-label="Delete expense"
                >
                  ✕
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* monthly P&L */}
      <div className="scroll-thin mt-3 overflow-x-auto rounded-xl border border-white/10">
        <table className="w-full min-w-[420px] text-left text-sm">
          <thead>
            <tr className="bg-graphite text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              <th className="px-3 py-2">Month</th>
              <th className="px-3 py-2 text-right">Collected</th>
              <th className="px-3 py-2 text-right">Spent</th>
              <th className="px-3 py-2 text-right">Net</th>
            </tr>
          </thead>
          <tbody>
            {Object.keys(months)
              .sort()
              .reverse()
              .slice(0, 12)
              .map((k) => (
                <tr key={k} className="border-t border-white/5 bg-graphite/50">
                  <td className="px-3 py-2 font-semibold text-chrome">{monthLabel(k)}</td>
                  <td className="px-3 py-2 text-right text-brand-bright">{fmtMoney(months[k].in)}</td>
                  <td className="px-3 py-2 text-right text-silver">-{fmtMoney(months[k].out)}</td>
                  <td className={`px-3 py-2 text-right font-bold ${months[k].in - months[k].out >= 0 ? "text-brand-bright" : "text-red-400"}`}>
                    {fmtMoney(months[k].in - months[k].out)}
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-center text-[11px] text-slate-700">
        Every Bronco Ops ledger row is server-timestamped and attributed. Stripe&rsquo;s feed remains
        the source of truth for card fees, balance availability and bank payouts.
      </p>
    </div>
  );
}
