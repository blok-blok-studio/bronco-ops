"use client";

import { useState } from "react";
import { fmtMoney } from "@/lib/actions";

const STATUS_LABEL = {
  new: "New",
  scheduled: "Scheduled",
  in_progress: "In progress",
  done: "Done",
  paid: "Paid",
};

// Jobs here go back to the beginning, including the ones the nightly sweep
// filed off the board, so the date is what tells a repeat call apart from
// last winter's.
function jobDate(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    ...(sameYear ? {} : { year: "numeric" }),
  });
}

export default function CustomersView({ state, onOpen }) {
  const [openId, setOpenId] = useState(null);
  const [q, setQ] = useState("");
  const customers = (state.customers || []).filter((c) => {
    const s = q.trim().toLowerCase();
    if (!s) return true;
    // Search the work too, not just the person: "water heater" should find
    // every customer who has ever had one done.
    const services = (c.jobs || []).map((j) => j.service).join(" ");
    return `${c.name} ${c.phone} ${c.address} ${c.city} ${services}`.toLowerCase().includes(s);
  });

  return (
    <div className="mx-auto max-w-3xl">
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Search name, phone, address, service…"
        className="mb-3 w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2.5 text-sm outline-none placeholder:text-slate-600 focus:border-brand/60"
      />
      <div className="space-y-2">
        {customers.map((c) => (
          <div key={c.id} className="rounded-xl border border-white/10 bg-graphite">
            <button
              onClick={() => setOpenId(openId === c.id ? null : c.id)}
              className="flex w-full items-center justify-between gap-2 p-3 text-left"
            >
              <div className="min-w-0">
                <p className="truncate font-semibold text-white">
                  {c.name}
                  {c.jobCount > 1 && (
                    <span className="ml-2 rounded bg-brand/15 px-1.5 py-0.5 text-[9px] font-bold uppercase text-brand-bright">
                      Repeat · {c.jobCount} jobs
                    </span>
                  )}
                  {c.membership && (
                    <span className="ml-2 rounded bg-brand px-1.5 py-0.5 text-[9px] font-bold uppercase text-white">
                      ★ {c.membership.plan.replace("Bronco Care ", "")} member
                    </span>
                  )}
                </p>
                <p className="truncate text-xs text-slate-500">
                  {c.phone} · {c.address}, {c.city}
                </p>
                {c.email && (
                  <p className="truncate text-xs text-slate-500">
                    {c.email}
                    {c.emailConsent && (
                      <span className="ml-1.5 rounded bg-brand/15 px-1 py-0.5 text-[9px] font-bold uppercase text-brand-bright">
                        OK to email
                      </span>
                    )}
                  </p>
                )}
              </div>
              <div className="shrink-0 text-right">
                <p className="font-display text-lg font-bold text-brand-bright">
                  {fmtMoney(c.lifetimeValue)}
                </p>
                <p className="text-[10px] text-slate-600">
                  lifetime{c.openValue > 0 ? ` · ${fmtMoney(c.openValue)} open` : ""}
                </p>
              </div>
            </button>
            {openId === c.id && (
              <div className="border-t border-white/5 p-2">
                {c.jobs.map((j) => (
                  <button
                    key={j.id}
                    onClick={() => onOpen(j.id)}
                    className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-sm hover:bg-white/5"
                  >
                    <span className="min-w-0 truncate text-left text-silver">
                      {j.service}
                      {jobDate(j.createdAt) && (
                        <span className="ml-2 text-[10px] text-slate-600">{jobDate(j.createdAt)}</span>
                      )}
                    </span>
                    <span className="ml-2 flex shrink-0 items-center gap-2">
                      {j.archived && (
                        <span
                          title="Filed off the board"
                          className="rounded bg-white/5 px-1.5 py-0.5 text-[9px] font-bold uppercase text-slate-500"
                        >
                          Filed
                        </span>
                      )}
                      <span
                        className={`rounded px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                          j.status === "paid" ? "bg-brand/15 text-brand-bright" : "bg-white/10 text-silver"
                        }`}
                      >
                        {STATUS_LABEL[j.status] || j.status}
                      </span>
                      <span className="font-bold text-chrome">{fmtMoney(j.value)}</span>
                    </span>
                  </button>
                ))}
                <a
                  href={`tel:${c.phone}`}
                  className="mt-1 block rounded-lg bg-white/5 py-2 text-center text-xs font-bold text-silver hover:bg-white/10 hover:text-white"
                >
                  📞 Call {c.name.split(" ")[0]}
                </a>
              </div>
            )}
          </div>
        ))}
        {!customers.length && (
          <p className="rounded-xl border border-dashed border-white/10 p-8 text-center text-sm text-slate-600">
            No customers match.
          </p>
        )}
      </div>
    </div>
  );
}
