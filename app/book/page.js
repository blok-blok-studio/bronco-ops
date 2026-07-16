"use client";

import { useState } from "react";
import { SCHEDULE_SLOTS, createBookingJob, setJobCoords } from "@/lib/actions";
import { geocodeAddress } from "@/lib/geo";
import { useStore } from "@/lib/store";

const SERVICES = [
  "Water Heater",
  "Drain Cleaning",
  "Slab Leak",
  "Burst or Leaking Pipe",
  "Toilet or Fixture",
  "Gas Line",
  "Something else",
];

export default function BookPage() {
  const state = useStore();
  const [form, setForm] = useState({
    name: "",
    phone: "",
    address: "",
    city: "",
    service: SERVICES[0],
    desc: "",
    window: SCHEDULE_SLOTS[0],
    urgent: false,
  });
  const [done, setDone] = useState(false);
  const set = (k) => (e) =>
    setForm({ ...form, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value });

  const ready =
    form.name.trim().length >= 2 &&
    form.phone.replace(/[^0-9]/g, "").length >= 7 &&
    form.address.trim().length >= 4 &&
    form.city.trim().length >= 2 &&
    form.desc.trim().length >= 5;

  if (!state) return <div className="min-h-screen bg-[#0A0A0A]" />;

  const inputCls =
    "w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2.5 text-sm outline-none placeholder:text-slate-600 focus:border-brand/60";

  return (
    <div className="mx-auto max-w-md px-4 py-8">
      <div className="mb-5 flex items-center gap-2.5">
        <img src="/bronco.png" alt="Bronco Plumbing" className="h-10 w-10 rounded-lg shrink-0 bg-white object-contain" />
        <div className="leading-tight">
          <p className="chrome-text font-display text-xl font-bold uppercase tracking-wider">
            Bronco Plumbing
          </p>
          <p className="text-xs text-slate-500">(682) 540-5053 · Blue Mound, TX · Lic. M-40213</p>
        </div>
      </div>

      {done ? (
        <div className="animate-pop rounded-2xl border border-brand/40 bg-brand/10 p-6 text-center">
          <p className="animate-check inline-block text-4xl">✅</p>
          <p className="mt-2 font-display text-2xl font-bold text-brand-bright">
            One tap to send it
          </p>
          <p className="mt-2 text-sm leading-relaxed text-silver">
            Your request is written up. Tap the button and hit send, and it lands straight on
            Colton&rsquo;s phone. He&rsquo;ll text you a firm quote, usually within the hour during
            business hours, and your {form.window.toLowerCase()} window gets locked in.
          </p>
          <a
            href={`sms:+16825405053?&body=${encodeURIComponent(
              `New job request from ${form.name}\n${form.service}${form.urgent ? " (URGENT)" : ""}\n${form.desc}\nAddress: ${form.address}, ${form.city}\nCallback: ${form.phone}\nPreferred window: ${form.window}`
            )}`}
            className="mt-4 block w-full rounded-xl bg-brand py-3.5 text-base font-bold text-white transition hover:bg-brand-bright"
          >
            Send my request by text
          </a>
          <p className="mt-2 text-xs text-slate-500">
            Rather talk? Call{" "}
            <a href="tel:+16825405053" className="font-semibold text-brand-bright">
              (682) 540-5053
            </a>{" "}
            and mention what you typed here.
          </p>
        </div>
      ) : (
        <>
          <h1 className="font-display text-3xl font-bold">Book a plumber</h1>
          <p className="mt-1 text-sm leading-snug text-slate-400">
            Tell us what&rsquo;s going on and when works for you. Colton texts you a firm quote
            before any work is scheduled, no sight-unseen pricing, no surprises.
          </p>

          <div className="mt-5 space-y-2.5">
            <input value={form.name} onChange={set("name")} placeholder="Your name" className={inputCls} />
            <input value={form.phone} onChange={set("phone")} placeholder="Mobile number (for your quote)" inputMode="tel" className={inputCls} />
            <div className="flex gap-2.5">
              <input value={form.address} onChange={set("address")} placeholder="Street address" className={inputCls + " flex-[2]"} />
              <input value={form.city} onChange={set("city")} placeholder="City" className={inputCls + " flex-1"} />
            </div>
            <select value={form.service} onChange={set("service")} className={inputCls}>
              {SERVICES.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
            <textarea
              value={form.desc}
              onChange={set("desc")}
              rows={3}
              placeholder="What's going on? (e.g. water heater leaking in the garage, getting worse)"
              className={inputCls + " leading-snug"}
            />
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Preferred window
            </label>
            <div className="flex flex-wrap gap-1.5">
              {SCHEDULE_SLOTS.map((slot) => (
                <button
                  key={slot}
                  onClick={() => setForm({ ...form, window: slot })}
                  className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                    form.window === slot
                      ? "bg-brand text-white"
                      : "bg-white/5 text-slate-400 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  {slot}
                </button>
              ))}
            </div>
            <label className="flex items-center gap-2 rounded-xl border border-white/10 bg-black/30 p-2.5 text-sm text-silver">
              <input type="checkbox" checked={form.urgent} onChange={set("urgent")} className="h-4 w-4 accent-brand" />
              This is urgent (active leak, no water, no hot water)
            </label>
            <button
              disabled={!ready}
              onClick={() => {
                const id = createBookingJob(form);
                geocodeAddress(form.address, form.city).then(
                  (c) => c && setJobCoords(id, c)
                );
                setDone(true);
              }}
              className="w-full rounded-xl bg-brand py-3.5 text-base font-bold transition hover:bg-brand-bright disabled:opacity-40"
            >
              Request my quote & window
            </button>
            <p className="text-center text-[10px] leading-relaxed text-slate-600">
              Submitting sends your request straight to Colton&rsquo;s board. You&rsquo;ll get a
              text confirmation right away and your quote by text. No spam, ever.
            </p>
          </div>
        </>
      )}
    </div>
  );
}
