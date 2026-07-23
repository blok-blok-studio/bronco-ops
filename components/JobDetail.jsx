"use client";

import { useState } from "react";
import {
  TECH_NAMES,
  buildScheduleSlots,
  assignJob,
  fmtMoney,
  jobTotal,
  deleteJob,
  markDepositPaid,
  markPaid,
  moveJob,
  sendInvoice,
  sendQuote,
  sendQuoteFollowUp,
  setJobValue,
  setMaterialsCost,
  setSchedule,
} from "@/lib/actions";
import { SourceBadge } from "./Board";
import { MEMBERSHIP_PLANS, addJobNote, sellMembership } from "@/lib/actions";
import ContractModal from "./ContractModal";

const STATUSES = [
  ["new", "New"],
  ["quoted", "Quoted"],
  ["scheduled", "Scheduled"],
  ["in_progress", "In Progress"],
  ["done", "Done"],
  ["paid", "Paid"],
];

function PricePoint({ job }) {
  const [val, setVal] = useState(String(job.value || ""));
  const dirty = Number(val || 0) !== (job.value || 0);
  return (
    <div className="mb-2 flex items-center gap-2 rounded-xl border border-white/10 bg-graphite p-3">
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
          Price point
        </p>
        <p className="text-[10px] leading-snug text-slate-600">
          Shown on the board until a quote replaces it. Change it anytime while you negotiate.
        </p>
      </div>
      <span className="text-sm font-bold text-brand-bright">$</span>
      <input
        value={val}
        onChange={(e) => setVal(e.target.value.replace(/[^0-9]/g, ""))}
        inputMode="numeric"
        className="w-20 rounded-lg border border-white/10 bg-black/40 px-2.5 py-2 text-right text-sm font-bold outline-none focus:border-brand/60"
      />
      <button
        disabled={!dirty}
        onClick={() => setJobValue(job.id, val)}
        className="rounded-lg bg-brand px-3 py-2 text-xs font-bold transition hover:bg-brand-bright disabled:opacity-30"
      >
        Set
      </button>
    </div>
  );
}

function MaterialsRow({ job }) {
  const [val, setVal] = useState(String(job.materialsCost || ""));
  const total = jobTotal(job);
  const cost = Number(val || 0);
  const dirty = cost !== (job.materialsCost || 0);
  return (
    <div className="mb-3 flex items-center gap-2 rounded-xl border border-white/10 bg-graphite p-3">
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
          Materials & parts cost
        </p>
        <p className="text-[10px] leading-snug text-slate-600">
          {total > 0 && cost > 0
            ? `Margin on this job: ${fmtMoney(total - cost)} (${Math.round(((total - cost) / total) * 100)}%)`
            : "Feeds the gross margin number in Reports."}
        </p>
      </div>
      <span className="text-sm font-bold text-silver">$</span>
      <input
        value={val}
        onChange={(e) => setVal(e.target.value.replace(/[^0-9]/g, ""))}
        inputMode="numeric"
        className="w-20 rounded-lg border border-white/10 bg-black/40 px-2.5 py-2 text-right text-sm font-bold outline-none focus:border-brand/60"
      />
      <button
        disabled={!dirty}
        onClick={() => setMaterialsCost(job.id, val)}
        className="rounded-lg bg-white/10 px-3 py-2 text-xs font-bold transition hover:bg-white/20 disabled:opacity-30"
      >
        Save
      </button>
    </div>
  );
}

function LineItemsEditor({ items, setItems, priceBook }) {
  const setItem = (i, patch) => setItems(items.map((li, k) => (k === i ? { ...li, ...patch } : li)));
  return (
    <div className="space-y-2">
      {items.map((li, i) => (
        <div key={i} className="flex gap-2">
          <input
            value={li.desc}
            onChange={(e) => setItem(i, { desc: e.target.value })}
            placeholder="Line item (e.g. 50-gal gas water heater, installed)"
            className="min-w-0 flex-1 rounded-lg border border-white/10 bg-black/40 px-2.5 py-2 text-sm outline-none placeholder:text-slate-600 focus:border-brand/50"
          />
          <input
            value={li.amount}
            onChange={(e) => setItem(i, { amount: e.target.value.replace(/[^0-9.]/g, "") })}
            placeholder="$"
            inputMode="decimal"
            className="w-20 rounded-lg border border-white/10 bg-black/40 px-2.5 py-2 text-right text-sm outline-none placeholder:text-slate-600 focus:border-brand/50"
          />
          <button
            onClick={() => setItems(items.filter((_, k) => k !== i))}
            className="px-1 text-slate-600 hover:text-brand-bright"
            aria-label="Remove line item"
          >
            ✕
          </button>
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-2">
        <button
          onClick={() => setItems([...items, { desc: "", amount: "" }])}
          className="text-xs font-semibold text-slate-400 hover:text-white"
        >
          + Add line item
        </button>
        {priceBook.filter((i) => i.active).length > 0 && (
          <select
            value=""
            onChange={(e) => {
              const item = priceBook.find((i) => i.id === e.target.value);
              if (!item) return;
              const blank = (li) => !li.desc && !li.amount;
              setItems([...items.filter((li) => !blank(li)), { desc: item.name, amount: item.price }]);
            }}
            className="rounded-lg border border-brand/40 bg-brand/10 px-2 py-1.5 text-xs font-bold text-brand-bright outline-none"
          >
            <option value="">＋ From price book…</option>
            {priceBook.filter((i) => i.active).map((i) => (
              <option key={i.id} value={i.id}>
                {i.name} · ${i.price.toLocaleString()}
              </option>
            ))}
          </select>
        )}
      </div>
    </div>
  );
}

const GBB_LABELS = ["Good", "Better", "Best"];
const blankItems = () => [{ desc: "", amount: "" }];
const itemsTotal = (list) => list.reduce((s, li) => s + Number(li.amount || 0), 0);
const cleanItems = (list) => list.filter((li) => li.desc && Number(li.amount) > 0);

function QuoteBuilder({ job, priceBook = [] }) {
  const q = job.quote;
  const [mode, setMode] = useState(q?.options?.length ? "gbb" : "single");
  const [items, setItems] = useState(q?.lineItems?.length ? q.lineItems : blankItems());
  const [options, setOptions] = useState(
    GBB_LABELS.map((label, i) => ({
      label,
      note: q?.options?.[i]?.note || "",
      lineItems: q?.options?.[i]?.lineItems?.length ? q.options[i].lineItems : blankItems(),
    }))
  );
  const [tab, setTab] = useState(Number.isInteger(q?.recommended) ? q.recommended : 1);
  const [recommended, setRecommended] = useState(Number.isInteger(q?.recommended) ? q.recommended : 1);
  const [addOn, setAddOn] = useState(
    q?.addOn || { desc: "Water softener flush", amount: 99, enabled: false }
  );
  const [offerAddOn, setOfferAddOn] = useState(Boolean(q?.addOn));
  const [depositOn, setDepositOn] = useState(Boolean(q?.depositPct));
  const [depositPct, setDepositPct] = useState(q?.depositPct || 40);
  const [renegotiating, setRenegotiating] = useState(false);

  const setTabItems = (list) =>
    setOptions(options.map((o, i) => (i === tab ? { ...o, lineItems: list } : o)));

  const cleanedOptions = options
    .map((o) => ({ label: o.label, note: o.note?.trim() || null, lineItems: cleanItems(o.lineItems) }))
    .filter((o) => o.lineItems.length);
  const gbbReady = cleanedOptions.length >= 2;
  const subtotal =
    mode === "single"
      ? itemsTotal(items)
      : itemsTotal(options[Math.min(recommended, options.length - 1)].lineItems);
  const canSend = mode === "single" ? subtotal > 0 : gbbReady;

  const send = () => {
    if (mode === "gbb") {
      const recIdx = Math.min(
        cleanedOptions.findIndex((o) => o.label === GBB_LABELS[recommended]) === -1
          ? 0
          : cleanedOptions.findIndex((o) => o.label === GBB_LABELS[recommended]),
        cleanedOptions.length - 1
      );
      sendQuote(job.id, {
        options: cleanedOptions,
        recommended: recIdx,
        addOn: offerAddOn ? { ...addOn, enabled: false } : null,
        depositPct: depositOn ? Number(depositPct) : 0,
      });
    } else {
      sendQuote(job.id, {
        lineItems: cleanItems(items),
        addOn: offerAddOn ? { ...addOn, enabled: false } : null,
        depositPct: depositOn ? Number(depositPct) : 0,
      });
    }
  };

  if (q?.status === "approved" && !renegotiating) {
    const chosen =
      q.options?.length &&
      q.options[Math.min(Number.isInteger(q.selectedOption) ? q.selectedOption : q.recommended || 0, q.options.length - 1)];
    return (
      <div className="rounded-xl border border-brand/30 bg-brand/10 p-3">
        <p className="text-sm font-semibold text-brand-bright">
          Work authorization signed ✓
          {chosen && (
            <span className="ml-2 rounded bg-brand/20 px-1.5 py-0.5 text-[10px] font-bold uppercase">
              {chosen.label} option
            </span>
          )}
        </p>
        <p className="mt-1 text-xs text-silver">
          Signed by <span className="font-semibold">{q.signedBy}</span> · {q.signedAt}
        </p>
        <div className="mt-1 flex items-center justify-between">
          <p className="text-sm font-bold text-brand-bright">{fmtMoney(jobTotal(job))}</p>
          <button
            onClick={() => setRenegotiating(true)}
            className="rounded-lg bg-white/10 px-3 py-1.5 text-xs font-bold hover:bg-white/20"
          >
            Renegotiate price
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {renegotiating && (
        <div className="flex items-center justify-between rounded-lg border border-silver/25 bg-silver/10 p-2.5 text-xs text-silver">
          <span>
            Renegotiating a signed quote. Sending asks {job.customer.name.split(" ")[0]} to re-sign
            at the new price.
          </span>
          <button
            onClick={() => setRenegotiating(false)}
            className="ml-2 shrink-0 font-bold hover:text-white"
          >
            Cancel
          </button>
        </div>
      )}

      {/* mode toggle */}
      <div className="flex gap-1.5 rounded-lg bg-white/5 p-1">
        {[
          ["single", "Single price"],
          ["gbb", "Good / Better / Best"],
        ].map(([m, label]) => (
          <button
            key={m}
            onClick={() => setMode(m)}
            className={`flex-1 rounded-md px-2 py-1.5 text-xs font-bold transition ${
              mode === m ? "bg-brand text-white" : "text-slate-400 hover:text-white"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {mode === "single" ? (
        <LineItemsEditor items={items} setItems={setItems} priceBook={priceBook} />
      ) : (
        <>
          <div className="flex gap-1.5">
            {options.map((o, i) => (
              <button
                key={o.label}
                onClick={() => setTab(i)}
                className={`flex-1 rounded-lg px-2 py-2 text-xs font-bold transition ${
                  tab === i ? "bg-brand text-white" : "bg-white/5 text-slate-400 hover:text-white"
                }`}
              >
                {recommended === i ? "★ " : ""}
                {o.label}
                <span className="block text-[10px] font-semibold opacity-80">
                  {fmtMoney(itemsTotal(o.lineItems))}
                </span>
              </button>
            ))}
          </div>
          <input
            value={options[tab].note}
            onChange={(e) =>
              setOptions(options.map((o, i) => (i === tab ? { ...o, note: e.target.value } : o)))
            }
            placeholder={`What makes ${options[tab].label} different? (e.g. includes 1-yr warranty)`}
            className="w-full rounded-lg border border-white/10 bg-black/40 px-2.5 py-2 text-sm outline-none placeholder:text-slate-600 focus:border-brand/60"
          />
          <LineItemsEditor
            items={options[tab].lineItems}
            setItems={setTabItems}
            priceBook={priceBook}
          />
          <button
            onClick={() => setRecommended(tab)}
            disabled={recommended === tab}
            className="text-xs font-semibold text-slate-400 hover:text-white disabled:text-brand-bright"
          >
            {recommended === tab
              ? "★ This is the recommended option"
              : "☆ Recommend this option to the customer"}
          </button>
          {!gbbReady && (
            <p className="text-[11px] text-slate-600">
              Fill at least two options (Good and Better) to send a tiered quote.
            </p>
          )}
        </>
      )}

      <label className="flex items-center gap-2 rounded-lg border border-white/10 bg-black/30 p-2.5 text-sm">
        <input
          type="checkbox"
          checked={offerAddOn}
          onChange={(e) => setOfferAddOn(e.target.checked)}
          className="h-4 w-4 accent-brand"
        />
        <span className="flex-1 text-silver">
          Offer optional add-on:{" "}
          <span className="font-semibold text-white">{addOn.desc}</span>
        </span>
        <span className="text-brand-bright">+{fmtMoney(addOn.amount)}</span>
      </label>

      <label className="flex items-center gap-2 rounded-lg border border-white/10 bg-black/30 p-2.5 text-sm">
        <input
          type="checkbox"
          checked={depositOn}
          onChange={(e) => setDepositOn(e.target.checked)}
          className="h-4 w-4 accent-brand"
        />
        <span className="flex-1 text-silver">Require deposit at approval</span>
        {depositOn && (
          <span className="flex items-center gap-1">
            <input
              value={depositPct}
              onChange={(e) => setDepositPct(e.target.value.replace(/[^0-9]/g, ""))}
              inputMode="numeric"
              className="w-12 rounded-md border border-white/10 bg-black/40 px-1.5 py-1 text-right text-sm outline-none"
            />
            <span className="text-slate-500">%</span>
            <span className="ml-1 font-semibold text-silver">
              {fmtMoney(Math.round((subtotal * Number(depositPct || 0)) / 100))}
            </span>
          </span>
        )}
      </label>

      <div className="flex items-center justify-between pt-1">
        <p className="text-sm text-slate-400">
          {mode === "gbb" ? "Recommended total:" : "Quote total:"}{" "}
          <span className="text-base font-bold text-brand-bright">{fmtMoney(subtotal)}</span>
        </p>
        <button
          onClick={send}
          disabled={!canSend}
          className="rounded-lg bg-brand px-4 py-2 text-sm font-bold text-white transition hover:bg-brand-bright disabled:opacity-40"
        >
          {renegotiating
            ? "Text updated quote (re-sign)"
            : q?.status === "sent"
              ? "Re-send quote"
              : "Text quote to customer"}
        </button>
      </div>
      {q?.status === "sent" && (
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs text-silver">
            Quote sent, waiting on signature.
            <span className="block text-[10px] text-slate-600">
              Auto follow-up texts at 48h and day 5 if no answer.
              {q.followUps ? ` Sent ${q.followUps}, last at ${q.lastFollowUp}.` : ""}
            </span>
          </p>
          <button
            onClick={() => sendQuoteFollowUp(job.id)}
            className="shrink-0 rounded-lg bg-white/5 px-2.5 py-1.5 text-[11px] font-bold text-slate-400 hover:bg-white/10 hover:text-white"
          >
            Send follow-up now
          </button>
        </div>
      )}
    </div>
  );
}

function JobNotes({ job }) {
  const [draft, setDraft] = useState("");
  const notes = job.notes || [];
  return (
    <div className="mb-3 rounded-xl border border-white/10 bg-graphite p-3">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
        Crew notes <span className="normal-case tracking-normal text-slate-600">(customers never see these)</span>
      </p>
      {notes.map((n, i) => (
        <p key={i} className="mt-1.5 text-sm leading-snug text-silver">
          {n.body}
          <span className="ml-1 text-[10px] text-slate-600">· {n.by}, {n.ts}</span>
        </p>
      ))}
      <div className="mt-2 flex gap-2">
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && draft.trim()) {
              addJobNote(job.id, draft.trim());
              setDraft("");
            }
          }}
          placeholder="Gate code, what you found, anything the crew should know…"
          className="min-w-0 flex-1 rounded-lg border border-white/10 bg-black/40 px-2.5 py-2 text-sm outline-none placeholder:text-slate-600 focus:border-brand/60"
        />
        <button
          disabled={!draft.trim()}
          onClick={() => {
            addJobNote(job.id, draft.trim());
            setDraft("");
          }}
          className="rounded-lg bg-white/10 px-3 py-2 text-xs font-bold hover:bg-white/20 disabled:opacity-30"
        >
          Add
        </button>
      </div>
    </div>
  );
}

function MembershipPitch({ job, customers }) {
  const cust = (customers || []).find((c) => c.phone === job.customer.phone);
  if (!cust) return null;
  if (cust.membership) {
    return (
      <div className="mb-3 flex items-center justify-between rounded-xl border border-brand/30 bg-brand/10 p-3 text-sm">
        <span className="text-silver">
          <span className="font-bold text-brand-bright">{cust.membership.plan}</span> member ·
          next visit{" "}
          {new Date(cust.membership.nextVisitDue).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
        </span>
      </div>
    );
  }
  return (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-graphite p-3">
      <p className="text-xs leading-snug text-slate-400">
        Not a member yet. Sell the plan on the porch: seasonal visits included, priority
        scheduling, keeps them yours.
      </p>
      <div className="flex gap-1.5">
        {MEMBERSHIP_PLANS.map((m) => (
          <button
            key={m.plan}
            onClick={() => sellMembership({ jobId: job.id, plan: m.plan })}
            className="rounded-lg bg-brand px-2.5 py-1.5 text-[11px] font-bold transition hover:bg-brand-bright"
          >
            {m.plan.replace("Bronco Care ", "")} · ${m.pricePerYear}/yr
          </button>
        ))}
      </div>
    </div>
  );
}

export default function JobDetail({ job, priceBook = [], customers = [], onClose }) {
  const [showContract, setShowContract] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  if (!job) return null;
  const total = jobTotal(job);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-slide-up max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-2xl border border-white/10 bg-charcoal p-4 sm:rounded-2xl"
      >
        {/* header */}
        <div className="mb-3 flex items-start justify-between gap-2">
          <div>
            <h2 className="font-display text-2xl font-bold">{job.customer.name}</h2>
            <p className="text-sm text-slate-400">
              {job.customer.address} · {job.customer.city}
            </p>
            <a href={`tel:${job.customer.phone}`} className="text-sm text-brand-bright">
              {job.customer.phone}
            </a>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-2 text-slate-500 hover:bg-white/10 hover:text-white"
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        <div className="mb-3 flex flex-wrap items-center gap-1.5">
          <SourceBadge job={job} />
          {job.urgent && (
            <span className="rounded-md bg-brand px-1.5 py-0.5 text-[10px] font-bold text-white">
              URGENT
            </span>
          )}
        </div>

        <div className="mb-3 rounded-xl border border-white/10 bg-graphite p-3">
          <p className="text-sm font-semibold">{job.service}</p>
          <p className="mt-1 text-sm leading-snug text-slate-400">{job.desc}</p>
        </div>

        {/* crew notes */}
        <JobNotes job={job} />

        {/* status */}
        <div className="mb-3">
          <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Status
          </p>
          <div className="flex flex-wrap gap-1.5">
            {STATUSES.map(([key, label]) => (
              <button
                key={key}
                onClick={() => moveJob(job.id, key)}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                  job.status === key
                    ? "bg-brand text-white"
                    : "bg-white/5 text-slate-400 hover:bg-white/10 hover:text-white"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* assignment */}
        <div className="mb-3">
          <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Assigned to
          </p>
          <div className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-graphite p-2">
            {[
              [null, "Unassigned"],
              ...Object.entries(TECH_NAMES),
            ].map(([who, label]) => {
              const active = (job.assignedTo || null) === who;
              return (
                <button
                  key={label}
                  onClick={() => assignJob(job.id, who)}
                  className={`flex-1 rounded-lg px-2.5 py-2 text-xs font-bold transition ${
                    active
                      ? who
                        ? "bg-brand text-white"
                        : "bg-white/15 text-white"
                      : "bg-white/5 text-slate-400 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  {who && (
                    <span className="mr-1.5 inline-flex h-4 w-4 items-center justify-center rounded-full bg-white/20 text-[9px]">
                      {label[0]}
                    </span>
                  )}
                  {label}
                </button>
              );
            })}
            {job.enroute && (
              <span className="rounded-md bg-brand px-1.5 py-0.5 text-[10px] font-bold">
                EN ROUTE
              </span>
            )}
          </div>
          <p className="mt-1 text-[10px] text-slate-600">
            Assigning or reassigning texts the customer a booking update automatically.
          </p>
        </div>

        {/* schedule */}
        <div className="mb-3">
          <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Schedule
            {job.scheduledFor && (
              <span className="ml-2 normal-case tracking-normal text-brand-bright">
                📅 {job.scheduledFor}
              </span>
            )}
          </p>
          <div className="flex flex-wrap gap-1.5">
            {buildScheduleSlots().map((slot) => {
              const active =
                job.scheduledDate === slot.date && job.scheduledWindow === slot.window;
              return (
                <button
                  key={slot.label}
                  onClick={() => setSchedule(job.id, slot)}
                  className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                    active
                      ? "bg-brand text-white"
                      : "bg-white/5 text-slate-400 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  {slot.label}
                </button>
              );
            })}
            <input
              type="date"
              min={new Date().toLocaleDateString("en-CA")}
              value={job.scheduledDate || ""}
              onChange={(e) =>
                e.target.value &&
                setSchedule(job.id, { date: e.target.value, window: job.scheduledWindow || "9-11 AM" })
              }
              className="rounded-lg border border-white/10 bg-black/40 px-2 py-1.5 text-xs text-silver outline-none [color-scheme:dark] focus:border-brand/60"
            />
          </div>
          <p className="mb-3 mt-1 text-[10px] text-slate-600">
            Picking or changing a window texts the customer automatically.
            {job.requestedWindow && !job.scheduledFor && (
              <span className="ml-1 font-semibold text-silver">
                Customer asked for {job.requestedWindow}.
              </span>
            )}
          </p>
        </div>

        {/* quote */}
        <div className="mb-3">
          <div className="mb-1.5 flex items-center justify-between">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Quote & work authorization
            </p>
            {job.quote?.status === "sent" && (
              <a
                href={`/quote/${job.publicToken}`}
                target="_blank"
                className="text-xs font-semibold text-brand-bright hover:text-white"
              >
                Open customer link ↗
              </a>
            )}
          </div>
          {!(job.quote && (job.quote.lineItems?.length || job.quote.options?.length)) && <PricePoint job={job} />}
          <QuoteBuilder key={job.quote?.status || "draft"} job={job} priceBook={priceBook} />
        </div>

        {/* contract */}
        <div className="mb-3">
          <div className="mb-1.5 flex items-center justify-between">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Service agreement
            </p>
            {job.contract && (
              <a
                href={`/contract/${job.publicToken}`}
                target="_blank"
                className="text-xs font-semibold text-brand-bright hover:text-white"
              >
                Open contract ↗
              </a>
            )}
          </div>
          {job.contract?.status === "signed" ? (
            <div className="rounded-xl border border-brand/30 bg-brand/10 p-3">
              <p className="text-sm font-semibold text-brand-bright">Contract signed ✓</p>
              <p className="mt-1 text-xs text-silver">
                Signed by <span className="font-semibold">{job.contract.signedBy}</span> ·{" "}
                {job.contract.signedAt}
              </p>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-graphite p-3">
              <p className="text-xs leading-snug text-slate-400">
                {job.contract?.status === "sent"
                  ? "Sent, waiting on the customer's signature."
                  : job.contract
                    ? "Draft saved, not sent yet."
                    : "The legal structure is pre-built. AI drafts it, you tweak the small details."}
              </p>
              <button
                onClick={() => setShowContract(true)}
                className="shrink-0 rounded-lg bg-white/10 px-3 py-1.5 text-xs font-bold hover:bg-white/20"
              >
                {job.contract ? "Edit contract" : "✦ Generate contract"}
              </button>
            </div>
          )}
        </div>

        {/* deposit */}
        {job.depositInvoice && (
          <div className="mb-3 flex items-center justify-between rounded-xl border border-white/10 bg-graphite p-3 text-sm">
            <span className="text-silver">
              Deposit invoice ·{" "}
              <span className="font-bold text-white">{fmtMoney(job.depositInvoice.amount)}</span>
            </span>
            {job.depositInvoice.status === "paid" ? (
              <span className="font-semibold text-brand-bright">Paid ✓</span>
            ) : (
              <span className="flex items-center gap-2">
                <a
                  href={`/pay/${job.publicToken}`}
                  target="_blank"
                  className="text-xs font-semibold text-brand-bright hover:text-white"
                >
                  Payment link ↗
                </a>
                <button
                  onClick={() => markDepositPaid(job.id)}
                  className="rounded-lg bg-brand px-3 py-1.5 text-xs font-bold hover:bg-brand-bright"
                >
                  Mark paid (Stripe)
                </button>
              </span>
            )}
          </div>
        )}

        {/* membership */}
        <MembershipPitch job={job} customers={customers} />

        {/* tracking */}
        <a
          href={`/track/${job.publicToken}`}
          target="_blank"
          className={`mb-3 block rounded-xl border p-3 text-sm font-semibold ${
            job.enroute || (job.status === "in_progress" && job.assignedTo)
              ? "animate-enroute border-brand/40 bg-brand/10 text-brand-bright hover:bg-brand/20"
              : "border-white/10 bg-white/5 text-slate-400 hover:bg-white/10 hover:text-white"
          }`}
        >
          🛻 Track me{" "}
          {job.enroute
            ? `· ${TECH_NAMES[job.assignedTo] || "the tech"} is en route now ↗`
            : job.status === "in_progress" && job.assignedTo
              ? `· ${TECH_NAMES[job.assignedTo]} is on the job now ↗`
              : "· customer tracking page ↗"}
        </a>

        {/* job costs */}
        <MaterialsRow job={job} />

        {/* completion */}
        {job.completion && (
          <div className="mb-3 rounded-xl border border-white/10 bg-graphite p-3">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Job completion
            </p>
            <div className="mt-2 flex items-center gap-3">
              {job.completion.photoUrl ? (
                <a href={job.completion.photoUrl} target="_blank" className="block h-14 w-20 overflow-hidden rounded-lg">
                  <img src={job.completion.photoUrl} alt="Finished work" className="h-full w-full object-cover" />
                </a>
              ) : (
                <div className="flex h-14 w-20 items-center justify-center rounded-lg bg-gradient-to-br from-slate-700 to-slate-800 text-[10px] text-slate-400">
                  no photo
                </div>
              )}
              <div className="text-sm">
                <p className="text-silver">
                  Signed: <span className="font-semibold text-white">{job.completion.signedBy}</span>
                </p>
                <p className="text-xs text-slate-500">
                  &ldquo;Work completed as described&rdquo; · {job.completion.ts}
                </p>
                {(job.completion.checklist || []).map((c) => (
                  <p key={c} className="text-[10px] text-brand-bright">✓ {c}</p>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* invoice */}
        {["done", "paid"].includes(job.status) && (
          <div className="mb-3">
            {!job.invoice ? (
              <button
                onClick={() => sendInvoice(job.id)}
                className="w-full rounded-xl bg-brand px-4 py-3 text-sm font-bold transition hover:bg-brand-bright"
              >
                Send invoice · {fmtMoney(Math.max(0, total - (job.depositInvoice?.status === "paid" ? job.depositInvoice.amount : 0)))}
              </button>
            ) : job.invoice.status === "pending" ? (
              <div className="flex items-center justify-between rounded-xl border border-silver/25 bg-silver/10 p-3 text-sm">
                <span className="text-silver">
                  Invoice sent · <span className="font-bold">{fmtMoney(job.invoice.amount)}</span> · pending
                </span>
                <span className="flex items-center gap-2">
                  <a
                    href={`/pay/${job.publicToken}`}
                    target="_blank"
                    className="text-xs font-semibold text-brand-bright hover:text-white"
                  >
                    Payment link ↗
                  </a>
                  <button
                    onClick={() => markPaid(job.id)}
                    className="rounded-lg bg-brand px-3 py-1.5 text-xs font-bold hover:bg-brand-bright"
                  >
                    Mark paid (Stripe)
                  </button>
                </span>
              </div>
            ) : (
              <div className="rounded-xl border border-brand/30 bg-brand/10 p-3 text-sm font-semibold text-brand-bright">
                Paid {fmtMoney(job.invoice.amount)} ✓, review request texted automatically
              </div>
            )}
          </div>
        )}

        {/* messages */}
        <div>
          <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Text thread · {job.customer.phone}
          </p>
          <div className="space-y-1.5 rounded-xl border border-white/10 bg-graphite p-3">
            {(job.messages || []).length === 0 && (
              <p className="text-xs text-slate-600">No messages yet.</p>
            )}
            {(job.messages || []).map((m, i) => (
              <div key={i} className={`flex ${m.from === "bronco" ? "justify-end" : "justify-start"}`}>
                <div
                  className={`max-w-[85%] rounded-2xl px-3 py-1.5 text-xs leading-snug ${
                    m.from === "bronco" ? "bg-brand/90 text-white" : "bg-white/10 text-chrome"
                  }`}
                >
                  {m.body}
                  <div className={`mt-0.5 text-[9px] ${m.from === "bronco" ? "text-white/75" : "text-slate-500"}`}>
                    {m.auto ? "Auto · " : ""}
                    {m.ts}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* delete */}
        <div className="mt-4 border-t border-white/10 pt-3">
          {confirmDelete ? (
            <div className="flex items-center gap-2">
              <button
                onClick={() => {
                  deleteJob(job.id);
                  onClose();
                }}
                className="flex-1 rounded-lg bg-red-600 py-2.5 text-xs font-bold text-white hover:bg-red-500"
              >
                Yes, delete {job.customer.name}&rsquo;s job permanently
              </button>
              <button
                onClick={() => setConfirmDelete(false)}
                className="flex-1 rounded-lg bg-white/10 py-2.5 text-xs font-semibold hover:bg-white/20"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              onClick={() => setConfirmDelete(true)}
              className="w-full rounded-lg border border-white/10 py-2.5 text-xs font-semibold text-slate-500 hover:border-red-500/40 hover:text-red-400"
            >
              Delete this job from the board
            </button>
          )}
        </div>
      </div>
      {showContract && <ContractModal job={job} onClose={() => setShowContract(false)} />}
    </div>
  );
}
