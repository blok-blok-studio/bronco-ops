"use client";

import { useState } from "react";
import {
  SERVICE_TYPES,
  TECH_NAMES,
  createManualJob,
  setJobCoords,
} from "@/lib/actions";
import { geocodeAddress } from "@/lib/geo";
import { LEAD_SOURCES } from "@/lib/leads";
import { textablePhone } from "@/lib/validation";
import SchedulePicker from "./SchedulePicker";

const SOURCES = LEAD_SOURCES;

export default function NewJobModal({ jobs = [], onClose }) {
  const [form, setForm] = useState({
    name: "",
    phone: "",
    email: "",
    emailConsent: false,
    address: "",
    city: "",
    service: SERVICE_TYPES[0],
    desc: "",
    source: "Call",
    lsaLeadId: "",
    test: false,
    slot: null,
    assignedTo: null,
    urgent: false,
    textConfirm: true,
  });
  const set = (k) => (e) =>
    setForm({ ...form, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value });

  const ready =
    form.name.trim().length >= 2 &&
    form.phone.replace(/[^0-9]/g, "").length >= 7 &&
    form.address.trim().length >= 4 &&
    form.city.trim().length >= 2;
  // A number with enough digits to pass "ready" can still be one no text
  // will ever reach (nine digits, an extension, a typo). Say so here, where
  // it can be fixed, instead of as "Not delivered" in the thread later.
  const phoneTyped = form.phone.replace(/[^0-9]/g, "").length >= 7;
  const phoneTextable = Boolean(textablePhone(form.phone));

  const inputCls =
    "w-full rounded-lg border border-white/10 bg-black/40 px-2.5 py-2 text-sm outline-none placeholder:text-slate-600 focus:border-brand/60";

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-slide-up safe-bottom max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-2xl border border-white/10 bg-charcoal p-4 sm:rounded-2xl sm:pb-4"
      >
        <div className="mb-3 flex items-start justify-between gap-2">
          <div>
            <h3 className="font-display text-2xl font-bold">New job</h3>
            <p className="text-sm text-slate-400">
              Customer on the phone? Type it up, schedule and assign in one go.
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-2 text-slate-500 hover:bg-white/10 hover:text-white"
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        <div className="space-y-2.5">
          <div className="flex gap-2.5">
            <input value={form.name} onChange={set("name")} placeholder="Customer name" className={inputCls} />
            <input value={form.phone} onChange={set("phone")} placeholder="Mobile number" inputMode="tel" className={inputCls} />
          </div>
          {phoneTyped && !phoneTextable && (
            <p className="rounded-lg border border-amber-400/30 bg-amber-500/10 px-2.5 py-2 text-xs leading-snug text-amber-200">
              That doesn&rsquo;t look like a number we can text (US numbers need all 10 digits, no
              extension). The job still saves, but no confirmation text will reach them.
            </p>
          )}
          <div className="flex gap-2.5">
            <input value={form.address} onChange={set("address")} placeholder="Street address" className={inputCls + " flex-[2]"} />
            <input value={form.city} onChange={set("city")} placeholder="City" className={inputCls + " flex-1"} />
          </div>
          <input
            value={form.email}
            onChange={set("email")}
            placeholder="Email (optional)"
            inputMode="email"
            className={inputCls}
          />
          {/.+@.+\..+/.test(form.email) && (
            <label className="flex items-center gap-2 rounded-lg border border-white/10 bg-black/30 px-2.5 py-2 text-xs text-silver">
              <input
                type="checkbox"
                checked={form.emailConsent}
                onChange={set("emailConsent")}
                className="h-4 w-4 accent-brand"
              />
              Customer said it&rsquo;s OK to email seasonal tips & offers (ask on the call — required
              before any marketing email)
            </label>
          )}
          <div className="flex gap-2.5">
            <select value={form.service} onChange={set("service")} className={inputCls}>
              {SERVICE_TYPES.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
            <select value={form.source} onChange={set("source")} className={inputCls}>
              {SOURCES.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </div>
          {form.source === "Google LSA" && (
            <input
              value={form.lsaLeadId}
              onChange={set("lsaLeadId")}
              placeholder="Google LSA lead ID (optional, from the LSA dashboard)"
              className={inputCls}
            />
          )}
          <textarea
            value={form.desc}
            onChange={set("desc")}
            rows={2}
            placeholder="What's going on? (notes from the call)"
            className={inputCls + " leading-snug"}
          />
          <label className="flex items-center gap-2 rounded-lg border border-white/10 bg-black/30 px-2.5 py-2 text-sm text-silver">
            <input type="checkbox" checked={form.urgent} onChange={set("urgent")} className="h-4 w-4 accent-brand" />
            Urgent
          </label>

          <p className="pt-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Schedule it while they&rsquo;re on the line
            <span className="ml-1 normal-case tracking-normal text-slate-600">
              — what&rsquo;s already booked shows in each window
            </span>
          </p>
          <SchedulePicker
            jobs={jobs}
            value={form.slot}
            onChange={(slot) => setForm({ ...form, slot })}
          />

          <p className="pt-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Assign
          </p>
          <div className="flex gap-1.5">
            {[
              [null, "Unassigned"],
              ...Object.entries(TECH_NAMES),
            ].map(([who, label]) => (
              <button
                key={label}
                onClick={() => setForm({ ...form, assignedTo: who })}
                className={`flex-1 rounded-lg px-2.5 py-2 text-xs font-bold transition ${
                  form.assignedTo === who
                    ? who
                      ? "bg-brand text-white"
                      : "bg-white/15 text-white"
                    : "bg-white/5 text-slate-400 hover:bg-white/10 hover:text-white"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <label className="flex items-center gap-2 rounded-lg border border-white/10 bg-black/30 p-2.5 text-sm text-silver">
            <input
              type="checkbox"
              checked={form.textConfirm && (phoneTextable || !phoneTyped)}
              disabled={phoneTyped && !phoneTextable}
              onChange={set("textConfirm")}
              className="h-4 w-4 accent-brand disabled:opacity-40"
            />
            Text the customer a booking confirmation (only if scheduled)
          </label>
          <label className="flex items-center gap-2 rounded-lg border border-white/10 bg-black/30 p-2.5 text-xs text-slate-400">
            <input type="checkbox" checked={form.test} onChange={set("test")} className="h-4 w-4 accent-amber-400" />
            Test record &middot; stays on the board, left out of Reports and the money numbers
          </label>

          <button
            disabled={!ready}
            onClick={async () => {
              onClose();
              const id = await createManualJob({
                ...form,
                scheduleDate: form.slot?.date || null,
                scheduleWindow: form.slot?.window || null,
              });
              if (id && typeof id === "string") {
                // Resolve the real map position in the background so GPS
                // routing and tracking aim at the actual house.
                const c = await geocodeAddress(form.address, form.city);
                if (c) setJobCoords(id, c);
              }
            }}
            className="w-full rounded-xl bg-brand py-3 text-sm font-bold transition hover:bg-brand-bright disabled:opacity-40"
          >
            Add job to the board
          </button>
        </div>
      </div>
    </div>
  );
}
