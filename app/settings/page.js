"use client";

import { useState } from "react";
import { useStore } from "@/lib/store";
import {
  addTech,
  deletePriceBookItem,
  fmtMoney,
  getSettings,
  savePriceBookItem,
  saveSettings,
} from "@/lib/actions";

const VOICES = [
  "Weston (TX male, warm)",
  "June (TX female, friendly)",
  "Hank (male, no-nonsense)",
  "Marisol (female, bilingual EN/ES)",
];

function Section({ title, badge, children }) {
  return (
    <div className="mb-4 rounded-2xl border border-white/10 bg-graphite p-4">
      <div className="mb-3 flex items-center justify-between">
        <p className="font-display text-lg font-bold uppercase tracking-wide">{title}</p>
        <span className="rounded-md bg-brand/15 px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-brand-bright">
          {badge}
        </span>
      </div>
      {children}
    </div>
  );
}

function Toggle({ label, hint, checked, onChange, locked }) {
  return (
    <label
      className={`flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-black/30 p-3 ${locked ? "opacity-90" : ""}`}
    >
      <span>
        <span className="block text-sm font-semibold text-chrome">{label}</span>
        {hint && <span className="block text-xs leading-snug text-slate-500">{hint}</span>}
      </span>
      <input
        type="checkbox"
        checked={checked}
        disabled={locked}
        onChange={(e) => onChange(e.target.checked)}
        className="h-5 w-5 shrink-0 accent-brand"
      />
    </label>
  );
}

function PriceBook({ items }) {
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const inputCls =
    "rounded-lg border border-white/10 bg-black/40 px-2.5 py-2 text-sm outline-none placeholder:text-slate-600 focus:border-brand/60";
  return (
    <div className="mb-4 rounded-2xl border border-white/10 bg-graphite p-4">
      <div className="mb-3 flex items-center justify-between">
        <p className="font-display text-lg font-bold uppercase tracking-wide">Price book</p>
        <span className="rounded-md bg-brand/15 px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-brand-bright">
          {items.length} items
        </span>
      </div>
      <p className="mb-2 text-xs leading-snug text-slate-500">
        Your flat-rate menu. These show up as one-tap line items in the quote builder, so quoting
        on the porch takes seconds and prices stay consistent.
      </p>
      <div className="space-y-1.5">
        {items.map((i) => (
          <div key={i.id} className="group flex items-center justify-between rounded-lg bg-black/30 px-2.5 py-2 text-sm">
            <span className="min-w-0 truncate text-chrome">{i.name}</span>
            <span className="flex shrink-0 items-center gap-2">
              <span className="font-bold text-brand-bright">{fmtMoney(i.price)}</span>
              <button
                onClick={() => deletePriceBookItem(i.id)}
                className="hidden text-slate-600 hover:text-red-400 group-hover:block pointer-coarse:block"
                aria-label="Delete price book item"
              >
                ✕
              </button>
            </span>
          </div>
        ))}
      </div>
      <div className="mt-2 flex gap-2">
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Service (e.g. 40-gal gas water heater, installed)" className={inputCls + " min-w-0 flex-1"} />
        <label className={`flex items-center gap-1 ${inputCls}`}>
          <span className="font-bold text-brand-bright">$</span>
          <input value={price} onChange={(e) => setPrice(e.target.value.replace(/[^0-9]/g, ""))} inputMode="numeric" placeholder="0" className="w-16 bg-transparent text-right outline-none" />
        </label>
        <button
          disabled={name.trim().length < 2 || !Number(price)}
          onClick={() => {
            savePriceBookItem({ name: name.trim(), price: Number(price) });
            setName("");
            setPrice("");
          }}
          className="rounded-lg bg-brand px-3 py-2 text-xs font-bold transition hover:bg-brand-bright disabled:opacity-40"
        >
          Add
        </button>
      </div>
    </div>
  );
}

function Crew({ techs }) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const inputCls =
    "rounded-lg border border-white/10 bg-black/40 px-2.5 py-2 text-sm outline-none placeholder:text-slate-600 focus:border-brand/60";
  const submit = async () => {
    const label = name.trim();
    if (label.length < 2) return;
    setBusy(true);
    // Username is the first name, lowercased — matches how colton and luke
    // were set up. The server rejects duplicates with a toast.
    await addTech(label.split(/\s+/)[0].toLowerCase().replace(/[^a-z0-9-]/g, ""), label);
    setName("");
    setBusy(false);
  };
  return (
    <Section title="Crew" badge="Logins">
      <div className="space-y-2">
        {techs.map((t) => (
          <div key={t.username} className="flex items-center justify-between rounded-xl border border-white/10 bg-black/30 p-3">
            <span className="text-sm font-semibold text-chrome">{t.name}</span>
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
              {t.role === "owner" ? "Owner" : "Tech"} · signs in as {t.username}
            </span>
          </div>
        ))}
        <div className="flex gap-2 pt-1">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="New tech's first name"
            className={`${inputCls} flex-1`}
          />
          <button
            onClick={submit}
            disabled={name.trim().length < 2 || busy}
            className="rounded-lg bg-brand px-3 py-2 text-xs font-bold transition hover:bg-brand-bright disabled:opacity-40"
          >
            Add tech
          </button>
        </div>
        <p className="text-xs leading-snug text-slate-500">
          A new tech picks their name on the sign-in page, enters the crew passcode once, and sets
          their own password. They only ever see their own jobs.
        </p>
      </div>
    </Section>
  );
}

export default function SettingsPage() {
  const state = useStore();
  if (!state) return <div className="min-h-screen bg-[#0A0A0A]" />;
  const st = getSettings(state);
  const selectCls =
    "w-full rounded-lg border border-white/10 bg-black/40 px-2.5 py-2 text-sm outline-none focus:border-brand/60";

  return (
    <div className="mx-auto max-w-lg px-4 py-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="font-display text-3xl font-bold uppercase tracking-wide">Settings</h1>
          <p className="text-sm text-slate-500">Integrations behind Bronco Ops</p>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="hidden rounded-lg bg-white/5 px-3 py-2 text-xs font-bold text-brand-bright sm:inline">
            {state.user ? `Signed in: ${state.user.name || state.user.username}` : ""}
          </span>
          <button
            onClick={async () => {
              await fetch("/api/logout", { method: "POST" });
              location.href = "/login";
            }}
            className="rounded-lg bg-white/5 px-3 py-2 text-xs font-bold text-silver hover:bg-white/10 hover:text-white"
          >
            Sign out
          </button>
          <a
            href="/"
            className="rounded-lg bg-white/5 px-3 py-2 text-xs font-bold text-silver hover:bg-white/10 hover:text-white"
          >
            ← Board
          </a>
        </div>
      </div>

      {state.user?.role !== "tech" && <Crew techs={state.techs || []} />}

      <PriceBook items={state.priceBook || []} />

      <Section title="Phone & texting" badge="Twilio">
        <div className="space-y-2.5">
          <div className="flex items-center justify-between rounded-xl border border-white/10 bg-black/30 p-3">
            <div>
              <p className="text-sm font-semibold text-chrome">Business number</p>
              <p className="text-xs text-slate-500">
                Local DFW number on Twilio. Customer-facing on the site, truck and Google.
              </p>
            </div>
            <p className="font-display text-lg font-bold text-brand-bright">{st.twilioNumber}</p>
          </div>
          <div className="flex items-center justify-between rounded-xl border border-white/10 bg-black/30 p-3">
            <div>
              <p className="text-sm font-semibold text-chrome">Rings through to</p>
              <p className="text-xs text-slate-500">
                Calls route to the personal cell first. AI picks up only when missed.
              </p>
            </div>
            <p className="text-sm font-bold text-silver">{st.forwardTo}</p>
          </div>
          <Toggle
            label="AI answers missed calls"
            hint="Captures the job details, texts the customer back, drops the lead in New."
            checked={st.aiAnswering}
            onChange={(v) => saveSettings({ aiAnswering: v })}
          />
          <Toggle
            label="AI discloses it's an assistant"
            hint="Always on. The assistant introduces itself as Bronco's AI in the first seconds."
            checked={st.aiDisclosure}
            locked
            onChange={() => {}}
          />
          <Toggle
            label="Auto-reply to texts"
            hint="Answers common questions inside your rules (never quotes prices)."
            checked={st.smsAutoReply}
            onChange={(v) => saveSettings({ smsAutoReply: v })}
          />
        </div>
      </Section>

      <Section title="AI voice" badge="ElevenLabs">
        <p className="mb-2 text-xs leading-snug text-slate-500">
          The voice customers hear when the assistant picks up a missed call.
        </p>
        <select
          value={st.voice}
          onChange={(e) => saveSettings({ voice: e.target.value })}
          className={selectCls}
        >
          {VOICES.map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
        <div className="mt-2 rounded-xl border border-white/10 bg-black/30 p-3">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Opening line
          </p>
          <p className="mt-1 text-sm italic leading-snug text-silver">
            &ldquo;Hi, you&rsquo;ve reached Bronco Plumbing. I&rsquo;m Colton&rsquo;s AI assistant.
            He&rsquo;s on a job right now, but I can get you taken care of. What&rsquo;s going
            on?&rdquo;
          </p>
        </div>
      </Section>

      <Section title="Payments" badge="Stripe">
        <div className="space-y-2.5">
          <div className="flex items-center justify-between rounded-xl border border-white/10 bg-black/30 p-3">
            <div>
              <p className="text-sm font-semibold text-chrome">Account</p>
              <p className="text-xs text-slate-500">Bronco Plumbing LLC · card, ACH, Apple Pay</p>
            </div>
            <span className="rounded-md bg-brand/15 px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-brand-bright">
              {st.stripeConnected ? "Connected" : "Not connected"}
            </span>
          </div>
          <div className="flex items-center justify-between rounded-xl border border-white/10 bg-black/30 p-3">
            <div>
              <p className="text-sm font-semibold text-chrome">Payouts</p>
              <p className="text-xs text-slate-500">Collected money lands in the bank account.</p>
            </div>
            <select
              value={st.payoutSchedule}
              onChange={(e) => saveSettings({ payoutSchedule: e.target.value })}
              className="rounded-lg border border-white/10 bg-black/40 px-2 py-1.5 text-sm outline-none"
            >
              <option value="daily">Daily</option>
              <option value="weekly">Weekly</option>
              <option value="monthly">Monthly</option>
            </select>
          </div>
          <Toggle
            label="Offer financing at checkout"
            hint="Klarna / Affirm style: 4 interest-free payments on invoices over $500."
            checked={st.financingEnabled}
            onChange={(v) => saveSettings({ financingEnabled: v })}
          />
        </div>
      </Section>

      <p className="text-center text-[10px] leading-relaxed text-slate-600">
        These switches drive the app&rsquo;s behavior. Twilio, ElevenLabs and Stripe are
        connected, so those sections affect real texts, calls and payments.
      </p>
    </div>
  );
}
