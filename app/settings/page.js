"use client";

import { useStore } from "@/lib/store";
import { getSettings, saveSettings } from "@/lib/actions";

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

export default function SettingsPage() {
  const state = useStore();
  if (!state) return <div className="min-h-screen bg-[#0A0A0A]" />;
  const st = getSettings(state);
  const selectCls =
    "w-full rounded-lg border border-white/10 bg-black/40 px-2.5 py-2 text-sm outline-none focus:border-brand/60";

  return (
    <div className="mx-auto max-w-lg px-4 py-6">
      <div className="mb-5 flex items-center justify-between">
        <div>
          <h1 className="font-display text-3xl font-bold uppercase tracking-wide">Settings</h1>
          <p className="text-sm text-slate-500">Integrations behind Bronco Ops</p>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="rounded-lg bg-white/5 px-3 py-2 text-xs font-bold text-brand-bright">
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
        Demo: these switches drive the app&rsquo;s behavior but no external account is touched. In
        production each section connects to the real Twilio, ElevenLabs and Stripe accounts with
        API keys.
      </p>
    </div>
  );
}
