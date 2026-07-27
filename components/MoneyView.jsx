"use client";

import { useState } from "react";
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
  const payments = state.payments || [];
  const expenses = state.expenses || [];
  const nowKey = monthKey(Date.now());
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
          Card payments record automatically when an invoice is paid. Once Stripe connects, its
          charges, fees and payouts sync into this ledger on their own.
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
        Every row is server-timestamped and attributed. Stripe payouts and fees join this ledger
        automatically once the account connects.
      </p>
    </div>
  );
}
