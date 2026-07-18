"use client";

import { useState } from "react";
import { fmtMoney, jobTotal, sendNewsletter } from "@/lib/actions";

function NewsletterComposer({ activeCount }) {
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);

  const send = async () => {
    setSending(true);
    const sent = await sendNewsletter(subject.trim(), body.trim());
    setSending(false);
    if (sent) {
      setSubject("");
      setBody("");
    }
  };

  return (
    <div className="mt-3 border-t border-white/10 pt-3">
      <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
        Send a newsletter
      </p>
      <input
        value={subject}
        onChange={(e) => setSubject(e.target.value)}
        placeholder="Subject line"
        className="w-full rounded-lg bg-black/30 px-2.5 py-2 text-xs text-chrome placeholder:text-slate-600 outline-none focus:ring-1 focus:ring-brand-bright/50"
      />
      <textarea
        value={body}
        onChange={(e) => setBody(e.target.value)}
        placeholder="Write the email. Blank line between paragraphs."
        rows={5}
        className="mt-2 w-full rounded-lg bg-black/30 px-2.5 py-2 text-xs text-chrome placeholder:text-slate-600 outline-none focus:ring-1 focus:ring-brand-bright/50"
      />
      <button
        onClick={send}
        disabled={sending || !subject.trim() || !body.trim() || activeCount === 0}
        className="mt-2 w-full rounded-lg bg-white py-2 text-xs font-bold text-black transition hover:bg-chrome disabled:opacity-40"
      >
        {sending
          ? "Sending…"
          : `Send to ${activeCount} subscriber${activeCount === 1 ? "" : "s"}`}
      </button>
      <p className="mt-1.5 text-[10px] text-slate-600">
        Goes out from newsletter@broncoplumbingdfw.com with a one-tap unsubscribe link. Unsubscribed folks are skipped automatically.
      </p>
    </div>
  );
}

function Stat({ label, value, sub, accent }) {
  return (
    <div className="rounded-xl border border-white/10 bg-graphite/60 p-3">
      <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">{label}</p>
      <p className={`font-display text-2xl font-bold ${accent ? "text-brand-bright" : ""}`}>
        {value}
      </p>
      {sub && <p className="text-[10px] text-slate-600">{sub}</p>}
    </div>
  );
}

export default function ReportsView({ state }) {
  const jobs = state.jobs;
  const paid = jobs.filter((j) => j.status === "paid");
  const bookedPlus = jobs.filter((j) =>
    ["scheduled", "in_progress", "done", "paid"].includes(j.status)
  );
  const collected = paid.reduce((s, j) => s + jobTotal(j), 0);
  const materials = paid.reduce((s, j) => s + (j.materialsCost || 0), 0);
  const margin = collected - materials;
  const avgTicket = paid.length ? Math.round(collected / paid.length) : 0;
  const bookRate = jobs.length ? Math.round((bookedPlus.length / jobs.length) * 100) : 0;
  const closeRate = bookedPlus.length ? Math.round((paid.length / bookedPlus.length) * 100) : 0;

  const sources = {};
  jobs.forEach((j) => {
    const key = j.source || "Call";
    sources[key] = sources[key] || { leads: 0, booked: 0, revenue: 0 };
    sources[key].leads += 1;
    if (["scheduled", "in_progress", "done", "paid"].includes(j.status)) sources[key].booked += 1;
    if (j.status === "paid") sources[key].revenue += jobTotal(j);
  });

  return (
    <div>
      <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label="Avg ticket (paid)" value={fmtMoney(avgTicket)} accent />
        <Stat
          label="Gross margin"
          value={fmtMoney(margin)}
          sub={`${fmtMoney(materials)} materials on paid jobs`}
        />
        <Stat label="Lead → booked" value={`${bookRate}%`} sub={`${bookedPlus.length} of ${jobs.length} leads`} />
        <Stat label="Booked → paid" value={`${closeRate}%`} sub={`${paid.length} paid`} />
      </div>

      <div className="mb-3 overflow-hidden rounded-xl border border-white/10">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="bg-graphite text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              <th className="px-3 py-2">Lead source</th>
              <th className="px-3 py-2 text-right">Leads</th>
              <th className="px-3 py-2 text-right">Booked</th>
              <th className="px-3 py-2 text-right">Win rate</th>
              <th className="px-3 py-2 text-right">Revenue</th>
            </tr>
          </thead>
          <tbody>
            {Object.entries(sources)
              .sort((a, b) => b[1].revenue - a[1].revenue)
              .map(([src, v]) => (
                <tr key={src} className="border-t border-white/5 bg-graphite/50">
                  <td className="px-3 py-2 font-semibold text-chrome">{src}</td>
                  <td className="px-3 py-2 text-right text-silver">{v.leads}</td>
                  <td className="px-3 py-2 text-right text-silver">{v.booked}</td>
                  <td className="px-3 py-2 text-right text-silver">
                    {v.leads ? Math.round((v.booked / v.leads) * 100) : 0}%
                  </td>
                  <td className="px-3 py-2 text-right font-bold text-brand-bright">
                    {fmtMoney(v.revenue)}
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        <Stat
          label="Newsletter list"
          value={(state.newsletter || []).length}
          sub="captured at checkout & review page"
        />
        <Stat
          label="Quotes waiting"
          value={jobs.filter((j) => j.quote?.status === "sent").length}
          sub="sent, not signed yet"
        />
        <Stat
          label="Invoices pending"
          value={
            jobs.filter((j) => j.invoice?.status === "pending").length +
            jobs.filter((j) => j.depositInvoice?.status === "pending").length
          }
          sub="deposits + finals out for payment"
        />
      </div>
      {(state.newsletter || []).length > 0 && (
        <div className="mt-2 rounded-xl border border-white/10 bg-graphite/60 p-3">
          <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            Newsletter subscribers
          </p>
          <ul className="space-y-1">
            {(state.newsletter || []).map((e, i) => (
              <li key={i} className="flex justify-between rounded-lg bg-black/30 px-2.5 py-1.5 text-xs">
                <span className={e.unsubscribed ? "text-slate-600 line-through" : "text-chrome"}>
                  {e.email}
                </span>
                <span className="text-slate-600">{e.unsubscribed ? "unsubscribed" : e.ts}</span>
              </li>
            ))}
          </ul>
          <NewsletterComposer
            activeCount={(state.newsletter || []).filter((e) => !e.unsubscribed).length}
          />
        </div>
      )}
      <p className="mt-2 text-center text-[11px] text-slate-700">
        Live from the board. Every number updates the moment a job moves.
      </p>
    </div>
  );
}
