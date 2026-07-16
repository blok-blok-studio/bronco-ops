"use client";

import { useState } from "react";
import {
  SERVICE_TYPES,
  TECH_NAMES,
  buildScheduleSlots,
  createManualJob,
  setJobCoords,
} from "@/lib/actions";
import { geocodeAddress } from "@/lib/geo";

const SOURCES = ["Call", "Web Form", "Referral", "Instagram DM", "Google"];

export default function NewJobModal({ onClose, onCreated }) {
  const [form, setForm] = useState({
    name: "",
    phone: "",
    address: "",
    city: "",
    service: SERVICE_TYPES[0],
    desc: "",
    source: "Call",
    value: "",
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

  const inputCls =
    "w-full rounded-lg border border-white/10 bg-black/40 px-2.5 py-2 text-sm outline-none placeholder:text-slate-600 focus:border-brand/60";

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-slide-up max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-2xl border border-white/10 bg-charcoal p-4 sm:rounded-2xl"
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
          <div className="flex gap-2.5">
            <input value={form.address} onChange={set("address")} placeholder="Street address" className={inputCls + " flex-[2]"} />
            <input value={form.city} onChange={set("city")} placeholder="City" className={inputCls + " flex-1"} />
          </div>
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
          <textarea
            value={form.desc}
            onChange={set("desc")}
            rows={2}
            placeholder="What's going on? (notes from the call)"
            className={inputCls + " leading-snug"}
          />
          <div className="flex items-center gap-2.5">
            <label className="flex flex-1 items-center gap-2 rounded-lg border border-white/10 bg-black/30 px-2.5 py-2 text-sm text-silver">
              <span className="text-sm font-bold text-brand-bright">$</span>
              <input
                value={form.value}
                onChange={(e) => setForm({ ...form, value: e.target.value.replace(/[^0-9]/g, "") })}
                inputMode="numeric"
                placeholder="Price point (optional)"
                className="w-full bg-transparent outline-none placeholder:text-slate-600"
              />
            </label>
            <label className="flex items-center gap-2 rounded-lg border border-white/10 bg-black/30 px-2.5 py-2 text-sm text-silver">
              <input type="checkbox" checked={form.urgent} onChange={set("urgent")} className="h-4 w-4 accent-brand" />
              Urgent
            </label>
          </div>

          <p className="pt-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Schedule (optional)
          </p>
          <div className="flex flex-wrap gap-1.5">
            {[null, ...buildScheduleSlots()].map((slot) => (
              <button
                key={slot ? slot.label : "later"}
                onClick={() => setForm({ ...form, slot })}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                  (form.slot?.label || null) === (slot?.label || null)
                    ? "bg-brand text-white"
                    : "bg-white/5 text-slate-400 hover:bg-white/10 hover:text-white"
                }`}
              >
                {slot ? slot.label : "Decide later"}
              </button>
            ))}
          </div>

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
            <input type="checkbox" checked={form.textConfirm} onChange={set("textConfirm")} className="h-4 w-4 accent-brand" />
            Text the customer a booking confirmation (only if scheduled)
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
                onCreated?.(id);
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
