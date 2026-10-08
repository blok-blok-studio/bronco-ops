"use client";

import { useState } from "react";
import { fmtMoney, jobTotal, sendQuote, sendQuoteFollowUp } from "@/lib/actions";

const blankItems = () => [{ desc: "", amount: "" }];
const itemsTotal = (list) => (list || []).reduce((s, li) => s + Number(li.amount || 0), 0);
const cleanItems = (list) => (list || []).filter((li) => li.desc && Number(li.amount) > 0);
const MAX_OPTIONS = 6;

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
            className="px-2 text-slate-600 hover:text-brand-bright"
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
      <p className="text-right text-[11px] text-slate-500">
        Customer sees one flat price — line items are your internal math.
      </p>
    </div>
  );
}

// One column of the customer-facing presentation: title, one big number,
// everything else behind "See more". A confused buyer doesn't buy.
function PreviewColumn({ option, highlight }) {
  const [open, setOpen] = useState(false);
  const items = cleanItems(option.lineItems);
  return (
    <div
      className={`flex min-w-[230px] flex-1 flex-col items-center rounded-3xl border p-6 text-center ${
        highlight ? "border-brand/60 bg-brand/10" : "border-white/10 bg-graphite"
      }`}
    >
      {highlight && (
        <span className="mb-2 rounded bg-brand px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
          Recommended
        </span>
      )}
      <p className="font-display text-2xl font-bold leading-tight">{option.label}</p>
      <p className="mt-3 font-display text-5xl font-bold text-brand-bright">
        {fmtMoney(itemsTotal(items))}
      </p>
      {open ? (
        <div className="mt-4 w-full text-left">
          {option.note && <p className="mb-2 text-sm text-silver">{option.note}</p>}
          <ul className="space-y-1.5">
            {items.map((li, i) => (
              <li key={i} className="flex gap-2 text-sm text-chrome">
                <span className="text-brand-bright">✓</span>
                {li.desc}
              </li>
            ))}
          </ul>
          <button
            onClick={() => setOpen(false)}
            className="mt-3 w-full text-center text-xs font-semibold text-slate-500 hover:text-white"
          >
            See less
          </button>
        </div>
      ) : (
        <button
          onClick={() => setOpen(true)}
          className="mt-4 rounded-lg bg-white/5 px-4 py-2 text-xs font-semibold text-slate-400 transition hover:bg-white/10 hover:text-white"
        >
          See more
        </button>
      )}
    </div>
  );
}

// Full-screen presentation for the iPad on the kitchen counter. Column per
// option, title + price only, details collapsed.
export function QuotePresentation({ options, recommended = null, onClose }) {
  return (
    <div className="fixed inset-0 z-[80] flex flex-col overflow-y-auto bg-[#0A0A0A]">
      <div className="flex items-center justify-between p-4">
        <div className="flex items-center gap-2.5">
          <img
            src="/bronco.png"
            alt="Bronco Plumbing"
            className="h-10 w-10 shrink-0 rounded-lg bg-white object-contain"
          />
          <p className="chrome-text font-display text-xl font-bold uppercase tracking-wider">
            Bronco Plumbing
          </p>
        </div>
        <button
          onClick={onClose}
          className="rounded-lg bg-white/5 px-3 py-2 text-sm font-bold text-slate-400 hover:bg-white/10 hover:text-white"
        >
          ✕ Close
        </button>
      </div>
      <div className="flex flex-1 items-center justify-center p-4 sm:p-8">
        <div className="flex w-full max-w-5xl flex-wrap justify-center gap-4">
          {options.map((o, i) => (
            <PreviewColumn key={i} option={o} highlight={options.length > 1 && recommended === i} />
          ))}
        </div>
      </div>
    </div>
  );
}

// The single quoting module: starts as one price, add options as needed
// (2, 3, 4… — not locked to three), every title fully editable.
export default function QuoteBuilder({ job, priceBook = [] }) {
  const q = job.quote;
  const initOptions = q?.options?.length
    ? q.options.map((o) => ({
        label: o.label || "",
        note: o.note || "",
        lineItems: o.lineItems?.length ? o.lineItems : blankItems(),
      }))
    : [
        {
          label: job.service || "Option 1",
          note: "",
          lineItems: q?.lineItems?.length ? q.lineItems : blankItems(),
        },
      ];
  const [options, setOptions] = useState(initOptions);
  const [tab, setTab] = useState(0);
  const [recommended, setRecommended] = useState(
    Number.isInteger(q?.recommended) ? q.recommended : null
  );
  const [addOn, setAddOn] = useState(
    q?.addOn || { desc: "Water softener flush", amount: 99, enabled: false }
  );
  const [offerAddOn, setOfferAddOn] = useState(Boolean(q?.addOn));
  const [depositOn, setDepositOn] = useState(Boolean(q?.depositPct));
  const [depositPct, setDepositPct] = useState(q?.depositPct || 40);
  const [renegotiating, setRenegotiating] = useState(false);
  const [presenting, setPresenting] = useState(false);

  const setOpt = (i, patch) => setOptions(options.map((o, k) => (k === i ? { ...o, ...patch } : o)));
  const safeTab = Math.min(tab, options.length - 1);

  const cleaned = options
    .map((o, i) => ({
      i,
      label: o.label?.trim() || `Option ${i + 1}`,
      note: o.note?.trim() || null,
      lineItems: cleanItems(o.lineItems),
    }))
    .filter((o) => o.lineItems.length);
  const canSend = cleaned.length >= 1;
  const recIdx = cleaned.findIndex((o) => o.i === recommended);
  const headline =
    cleaned.length > 1 && recIdx >= 0
      ? itemsTotal(cleaned[recIdx].lineItems)
      : itemsTotal((cleaned[0] || options[safeTab]).lineItems);

  const addOption = () => {
    if (options.length >= MAX_OPTIONS) return;
    setOptions([...options, { label: `Option ${options.length + 1}`, note: "", lineItems: blankItems() }]);
    setTab(options.length);
  };

  const removeOption = (i) => {
    if (options.length <= 1) return;
    setOptions(options.filter((_, k) => k !== i));
    if (recommended === i) setRecommended(null);
    else if (recommended > i) setRecommended(recommended - 1);
    setTab(Math.max(0, safeTab - (i <= safeTab ? 1 : 0)));
  };

  const send = () => {
    const payload = {
      options: cleaned.map(({ label, note, lineItems }) => ({ label, note, lineItems })),
      recommended: cleaned.length > 1 && recIdx >= 0 ? recIdx : 0,
      addOn: offerAddOn ? { ...addOn, enabled: false } : null,
      depositPct: depositOn ? Number(depositPct) : 0,
    };
    sendQuote(job.id, payload);
  };

  if (q?.status === "approved" && !renegotiating) {
    const chosen =
      q.options?.length &&
      q.options[
        Math.min(
          Number.isInteger(q.selectedOption) ? q.selectedOption : q.recommended || 0,
          q.options.length - 1
        )
      ];
    return (
      <div className="rounded-xl border border-brand/30 bg-brand/10 p-3">
        <p className="text-sm font-semibold text-brand-bright">
          Work authorization signed ✓
          {chosen && (
            <span className="ml-2 rounded bg-brand/20 px-1.5 py-0.5 text-[10px] font-bold uppercase">
              {chosen.label}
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

      {/* option tabs: one by default, add as many as the job calls for */}
      <div className="scroll-thin flex items-center gap-1.5 overflow-x-auto pb-1">
        {options.map((o, i) => (
          <button
            key={i}
            onClick={() => setTab(i)}
            className={`shrink-0 rounded-lg px-2.5 py-2 text-xs font-bold transition ${
              safeTab === i ? "bg-brand text-white" : "bg-white/5 text-slate-400 hover:text-white"
            }`}
          >
            {recommended === i && options.length > 1 ? "★ " : ""}
            {o.label?.trim() || `Option ${i + 1}`}
            <span className="ml-1.5 text-[10px] font-semibold opacity-80">
              {fmtMoney(itemsTotal(o.lineItems))}
            </span>
          </button>
        ))}
        {options.length < MAX_OPTIONS && (
          <button
            onClick={addOption}
            className="shrink-0 rounded-lg border border-dashed border-white/20 px-2.5 py-2 text-xs font-bold text-slate-400 transition hover:border-white/40 hover:text-white"
          >
            + Add option
          </button>
        )}
      </div>

      <div className="flex gap-2">
        <input
          value={options[safeTab].label}
          onChange={(e) => setOpt(safeTab, { label: e.target.value })}
          placeholder={`Option title (e.g. 6-Year Warranty Water Heater)`}
          className="min-w-0 flex-1 rounded-lg border border-white/10 bg-black/40 px-2.5 py-2 text-sm font-semibold outline-none placeholder:text-slate-600 focus:border-brand/60"
        />
        {options.length > 1 && (
          <button
            onClick={() => removeOption(safeTab)}
            className="rounded-lg bg-white/5 px-2.5 text-xs font-bold text-slate-500 hover:bg-white/10 hover:text-brand-bright"
            aria-label="Remove this option"
          >
            Remove
          </button>
        )}
      </div>
      <textarea
        value={options[safeTab].note}
        onChange={(e) => setOpt(safeTab, { note: e.target.value })}
        rows={4}
        placeholder="Describe this option, optional. Lines starting with * become bullets."
        className="w-full rounded-lg border border-white/10 bg-black/40 px-2.5 py-2 text-sm leading-snug outline-none placeholder:text-slate-600 focus:border-brand/60"
      />
      <LineItemsEditor
        items={options[safeTab].lineItems}
        setItems={(list) => setOpt(safeTab, { lineItems: list })}
        priceBook={priceBook}
      />
      {options.length > 1 && (
        <button
          onClick={() => setRecommended(safeTab)}
          disabled={recommended === safeTab}
          className="text-xs font-semibold text-slate-400 hover:text-white disabled:text-brand-bright"
        >
          {recommended === safeTab
            ? "★ This is the recommended option"
            : "☆ Recommend this option to the customer"}
        </button>
      )}

      <label className="flex items-center gap-2 rounded-lg border border-white/10 bg-black/30 p-2.5 text-sm">
        <input
          type="checkbox"
          checked={offerAddOn}
          onChange={(e) => setOfferAddOn(e.target.checked)}
          className="h-4 w-4 accent-brand"
        />
        <span className="flex-1 text-silver">
          Offer optional add-on: <span className="font-semibold text-white">{addOn.desc}</span>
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
              {fmtMoney(Math.round((headline * Number(depositPct || 0)) / 100))}
            </span>
          </span>
        )}
      </label>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <p className="text-sm text-slate-400">
          {cleaned.length > 1 ? "Recommended total:" : "Quote total:"}{" "}
          <span className="text-base font-bold text-brand-bright">{fmtMoney(headline)}</span>
        </p>
        <div className="flex w-full gap-2 sm:w-auto">
          <button
            onClick={() => setPresenting(true)}
            disabled={!canSend}
            className="rounded-lg bg-white/10 px-3 py-2 text-sm font-bold text-white transition hover:bg-white/20 disabled:opacity-40"
          >
            👁 Preview quote
          </button>
          <button
            onClick={send}
            disabled={!canSend}
            className="flex-1 rounded-lg bg-brand px-4 py-2 text-sm font-bold text-white transition hover:bg-brand-bright disabled:opacity-40 sm:flex-none"
          >
            {renegotiating
              ? "Text updated quote (re-sign)"
              : q?.status === "sent"
                ? "Re-send quote"
                : "Text quote to customer"}
          </button>
        </div>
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

      {presenting && (
        <QuotePresentation
          options={cleaned}
          recommended={recIdx >= 0 ? recIdx : null}
          onClose={() => setPresenting(false)}
        />
      )}
    </div>
  );
}
