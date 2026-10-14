"use client";

import { useState } from "react";
import {
  TECH_NAMES,
  assignJob,
  fmtMoney,
  jobTotal,
  deleteJob,
  archiveJob,
  unarchiveJob,
  markLost,
  reopenLead,
  setJobTest,
  setLsaLeadId,
  markDepositPaid,
  markPaid,
  moveJob,
  setJobTaxable,
  setJobValue,
  setMaterialsCost,
  setSchedule,
} from "@/lib/actions";
import { SourceBadge } from "./Board";
import { LOST_REASONS } from "@/lib/leads";
import { MEMBERSHIP_PLANS, addJobNote, sellMembership, sendCustomerText } from "@/lib/actions";
import ContractModal from "./ContractModal";
import CardOnFile from "./CardOnFile";
import CardPayment from "./CardPayment";
import InvoiceSender from "./InvoiceSender";
import QuoteBuilder from "./QuoteBuilder";
import SchedulePicker from "./SchedulePicker";

const STATUSES = [
  ["new", "New"],
  ["scheduled", "Scheduled"],
  ["in_progress", "In Progress"],
  ["done", "Done"],
  ["paid", "Paid"],
];

// Where the lead came from, in detail: the Google LSA lead id (editable, so
// one copied from the LSA dashboard after the fact still lands) and the
// test-record switch. Only renders what applies, so a plain phone call shows
// nothing extra.
function LeadDetails({ job }) {
  const [lsa, setLsa] = useState(job.lsaLeadId || "");
  const showLsa = job.source === "Google LSA" || Boolean(job.lsaLeadId);
  const dirty = lsa.trim() !== (job.lsaLeadId || "");
  return (
    <div className="mb-3 space-y-2">
      {showLsa && (
        <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-graphite p-2.5">
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Google LSA lead ID
            </p>
            <input
              value={lsa}
              onChange={(e) => setLsa(e.target.value)}
              placeholder="Paste from the LSA dashboard"
              className="mt-0.5 w-full bg-transparent text-sm font-semibold text-chrome outline-none placeholder:font-normal placeholder:text-slate-600"
            />
          </div>
          {dirty && (
            <button
              onClick={() => setLsaLeadId(job.id, lsa.trim())}
              className="shrink-0 rounded-lg bg-white/10 px-2.5 py-1.5 text-xs font-bold hover:bg-white/20"
            >
              Save
            </button>
          )}
        </div>
      )}
      <label className="flex items-start gap-2 rounded-xl border border-white/10 bg-graphite px-2.5 py-2 text-xs text-slate-400">
        <input
          type="checkbox"
          checked={Boolean(job.isTest)}
          onChange={(e) => setJobTest(job.id, e.target.checked)}
          className="mt-0.5 h-4 w-4 shrink-0 accent-amber-400"
        />
        <span>
          <span className="font-semibold text-silver">Test record</span>
          <span className="block text-[10px] leading-snug text-slate-500">
            Stays on the board and works like any job, but is left out of Reports, the tech
            scoreboards and the money export.
          </span>
        </span>
      </label>
    </div>
  );
}

// An inquiry that is not going to become work. Keeps the job (every lead
// counts in Reports, with the reason) and takes it off the board, the way
// archiving does for a paid job. Reversible.
function LostControls({ job, onClose }) {
  const [picking, setPicking] = useState(false);
  const [reason, setReason] = useState(LOST_REASONS[0]);
  const [note, setNote] = useState("");
  if (job.lostAt) {
    return (
      <div className="mt-4 border-t border-white/10 pt-3">
        <div className="rounded-xl border border-red-400/30 bg-red-500/10 p-3">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-red-300">Lost lead</p>
          <p className="mt-0.5 text-sm font-semibold text-chrome">{job.lostReason}</p>
          {job.lostNote && <p className="mt-0.5 text-xs text-slate-400 break-words">{job.lostNote}</p>}
          <p className="mt-0.5 text-[10px] text-slate-500">
            {new Date(job.lostAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
          </p>
        </div>
        <button
          onClick={() => reopenLead(job.id)}
          className="mt-2 w-full rounded-lg border border-brand/30 py-2.5 text-xs font-semibold text-brand-bright hover:bg-brand/10"
        >
          Reopen &middot; put it back in New
        </button>
      </div>
    );
  }
  if (!["new", "scheduled"].includes(job.status)) return null;
  return (
    <div className="mt-4 border-t border-white/10 pt-3">
      {picking ? (
        <div className="space-y-2 rounded-xl border border-white/10 bg-graphite p-3">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Why did we lose it?
          </p>
          <div className="flex flex-wrap gap-1.5">
            {LOST_REASONS.map((r) => (
              <button
                key={r}
                onClick={() => setReason(r)}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                  reason === r ? "bg-red-500/80 text-white" : "bg-white/5 text-slate-400 hover:bg-white/10 hover:text-white"
                }`}
              >
                {r}
              </button>
            ))}
          </div>
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={reason === "Other" ? "What happened? (required)" : "Anything worth remembering? (optional)"}
            className="w-full rounded-lg bg-black/30 px-2.5 py-2 text-xs text-chrome placeholder:text-slate-600 outline-none focus:ring-1 focus:ring-brand-bright/50"
          />
          <div className="flex gap-2">
            <button
              disabled={reason === "Other" && !note.trim()}
              onClick={() => {
                markLost(job.id, reason, note.trim());
                onClose();
              }}
              className="flex-1 rounded-lg bg-red-600 py-2.5 text-xs font-bold text-white hover:bg-red-500 disabled:opacity-40"
            >
              Mark lost
            </button>
            <button
              onClick={() => setPicking(false)}
              className="flex-1 rounded-lg bg-white/10 py-2.5 text-xs font-semibold hover:bg-white/20"
            >
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <button
          onClick={() => setPicking(true)}
          className="w-full rounded-lg border border-white/10 py-2.5 text-xs font-semibold text-slate-500 hover:border-red-400/40 hover:text-red-300"
        >
          Didn&rsquo;t book &middot; mark this lead lost
        </button>
      )}
    </div>
  );
}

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

function JobNotes({ job }) {
  const [draft, setDraft] = useState("");
  const notes = job.notes || [];
  return (
    <div className="mb-3 rounded-xl border border-white/10 bg-graphite p-3">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
        Crew notes <span className="normal-case tracking-normal text-slate-600">(customers never see these)</span>
      </p>
      {notes.map((n, i) => (
        <p key={i} className="mt-1.5 text-sm leading-snug text-silver break-words whitespace-pre-wrap">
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

// Older messages only stored a clock time (ts); newer ones carry an ISO `at`
// so threads spanning days stay readable.
function msgTime(m) {
  if (!m.at) return m.ts;
  const d = new Date(m.at);
  if (d.toDateString() === new Date().toDateString()) return m.ts;
  return `${d.toLocaleDateString("en-US", { month: "short", day: "numeric" })} · ${m.ts}`;
}

function TextComposer({ job }) {
  const [draft, setDraft] = useState("");
  const send = () => {
    if (!draft.trim()) return;
    sendCustomerText(job.id, draft.trim());
    setDraft("");
  };
  return (
    <div className="mt-2 flex gap-2">
      <input
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") send();
        }}
        placeholder={`Text ${job.customer.name.split(" ")[0]} from the company number…`}
        className="min-w-0 flex-1 rounded-lg border border-white/10 bg-black/40 px-2.5 py-2 text-sm outline-none placeholder:text-slate-600 focus:border-brand/60"
      />
      <button
        disabled={!draft.trim()}
        onClick={send}
        className="rounded-lg bg-brand/90 px-3 py-2 text-xs font-bold text-white hover:bg-brand disabled:opacity-30"
      >
        Send
      </button>
    </div>
  );
}

// Sales tax is per job because Texas treats new construction and
// repair/remodel work differently, and lump-sum and separated contracts
// differently again. Which bucket a job falls in is Colton's call with his
// accountant, so the app asks rather than assumes.
function TaxToggle({ job }) {
  const issued = Boolean(job.invoice || job.depositInvoice);
  return (
    <div className="mb-3 rounded-xl border border-white/10 bg-graphite p-3">
      <label className="flex items-start gap-2.5">
        <input
          type="checkbox"
          checked={Boolean(job.taxable)}
          onChange={(e) => setJobTaxable(job.id, e.target.checked)}
          className="mt-0.5 h-4 w-4 shrink-0 accent-[#1e88e5]"
        />
        <span className="min-w-0">
          <span className="text-sm font-semibold">Add sales tax to invoices</span>
          <span className="mt-0.5 block text-[10px] leading-snug text-slate-500">
            {job.taxable
              ? "Tax is added at the configured rate when this job is invoiced."
              : "Off. The customer is charged exactly the quoted amount."}
          </span>
          {issued && (
            <span className="mt-1 block text-[10px] font-semibold leading-snug text-amber-300">
              An invoice has already been sent. It keeps the tax treatment it was sent with —
              changing this affects the next invoice, not that one.
            </span>
          )}
        </span>
      </label>
    </div>
  );
}

export default function JobDetail({ job, priceBook = [], customers = [], jobs = [], smsLive = false, taxLive = false, cardLive = false, onClose }) {
  const [showContract, setShowContract] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  if (!job) return null;
  const total = jobTotal(job);
  const customerEmail =
    job.customer.email ||
    customers.find((customer) => customer.phone === job.customer.phone)?.email;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-slide-up safe-bottom max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-2xl border border-white/10 bg-charcoal p-4 sm:rounded-2xl sm:pb-4"
      >
        {/* header */}
        <div className="mb-3 flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 className="font-display text-2xl font-bold break-words">{job.customer.name}</h2>
            <p className="text-sm text-slate-400 break-words">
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

        <LeadDetails job={job} />

        <div className="mb-3 rounded-xl border border-white/10 bg-graphite p-3">
          <p className="text-sm font-semibold break-words">{job.service}</p>
          <p className="mt-1 text-sm leading-snug text-slate-400 break-words whitespace-pre-wrap">{job.desc}</p>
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
          <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-white/10 bg-graphite p-2">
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
          <SchedulePicker
            jobs={jobs}
            excludeJobId={job.id}
            allowNone={false}
            value={
              job.scheduledDate
                ? { date: job.scheduledDate, window: job.scheduledWindow, label: job.scheduledFor }
                : null
            }
            onChange={(slot) => slot && setSchedule(job.id, slot)}
          />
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
              {/* Crew-only. Stripped from the public contract page, because a
                  shared link is not proof it is still in the signer's hands. */}
              {(job.contract.signedIp || job.contract.signedUserAgent) && (
                <p className="mt-1 break-words text-[10px] leading-relaxed text-slate-500">
                  {job.contract.signedIp && <>From {job.contract.signedIp}</>}
                  {job.contract.signedIp && job.contract.signedUserAgent && " · "}
                  {job.contract.signedUserAgent}
                </p>
              )}
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-graphite p-3">
              <p className="text-xs leading-snug text-slate-400">
                {job.contract?.status === "sent"
                  ? "Sent, waiting on the customer's signature."
                  : job.contract
                    ? "Draft saved, not sent yet."
                    : "Write the contract, text it, the customer signs online."}
              </p>
              <button
                onClick={() => setShowContract(true)}
                className="shrink-0 rounded-lg bg-white/10 px-3 py-1.5 text-xs font-bold hover:bg-white/20"
              >
                {job.contract ? "Edit contract" : "Write contract"}
              </button>
            </div>
          )}
        </div>

        {/* deposit */}
        {job.depositInvoice && (
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-graphite p-3 text-sm">
            <span className="text-silver">
              Deposit invoice ·{" "}
              <span className="font-bold text-white">{fmtMoney(job.depositInvoice.amount)}</span>
            </span>
            {job.depositInvoice.status === "paid" ? (
              <span className="font-semibold text-brand-bright">Paid ✓</span>
            ) : (
              <span className="flex items-center gap-2">
                <a
                  href={job.depositInvoice.hostedUrl || `/pay/${job.publicToken}`}
                  target="_blank"
                  className="text-xs font-semibold text-brand-bright hover:text-white"
                >
                  Payment link ↗
                </a>
                <button
                  onClick={() => markDepositPaid(job.id, "manual")}
                  className="rounded-lg bg-brand px-3 py-1.5 text-xs font-bold hover:bg-brand-bright"
                >
                  Mark paid manually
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

        {/* Only shown once a tax rate exists in Stripe — without one the
            toggle would be a switch that does nothing. */}
        {taxLive && <TaxToggle job={job} />}

        {/* completion */}
        {job.completion && (
          <div className="mb-3 rounded-xl border border-white/10 bg-graphite p-3">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Job completion
            </p>
            {(job.completion.photoUrls?.length || job.completion.photoUrl) && (
              <div className="scroll-thin mt-2 flex gap-2 overflow-x-auto pb-1">
                {(job.completion.photoUrls?.length
                  ? job.completion.photoUrls
                  : [job.completion.photoUrl]
                ).map((u, i) => (
                  <a key={i} href={u} target="_blank" className="block h-14 w-20 shrink-0 overflow-hidden rounded-lg">
                    <img src={u} alt={`Finished work ${i + 1}`} className="h-full w-full object-cover" />
                  </a>
                ))}
                {job.completion.videoUrl && (
                  <a
                    href={job.completion.videoUrl}
                    target="_blank"
                    className="flex h-14 w-20 shrink-0 items-center justify-center rounded-lg bg-black/50 text-xs font-bold text-brand-bright"
                  >
                    ▶ Video
                  </a>
                )}
              </div>
            )}
            <div className="mt-2 text-sm">
              {job.completion.signatureUrl && (
                <a href={job.completion.signatureUrl} target="_blank" className="mb-2 block">
                  <img
                    src={job.completion.signatureUrl}
                    alt={`${job.completion.signedBy}'s signature`}
                    className="h-16 w-full rounded-lg bg-white object-contain p-1"
                  />
                </a>
              )}
              <p className="text-silver">
                Signed: <span className="font-semibold text-white">{job.completion.signedBy}</span>
              </p>
              <p className="text-xs text-slate-500">
                &ldquo;{job.completion.disclaimer || "Work completed as described"}&rdquo; · {job.completion.ts}
              </p>
              {(job.completion.checklist || []).map((c) => (
                <p key={c} className="text-[10px] text-brand-bright">✓ {c}</p>
              ))}
            </div>
          </div>
        )}

        {/* card held as security — available before the work is done, which
            is the only time holding one is any use */}
        {cardLive && job.status !== "paid" && (
          <div className="mb-3">
            <CardOnFile job={job} amount={jobTotal(job)} />
          </div>
        )}

        {/* invoice */}
        {["done", "paid"].includes(job.status) && (
          <div className="mb-3">
            {!job.invoice || (job.invoice.status === "pending" && !job.invoice.hostedUrl) ? (
              <InvoiceSender job={job} initialEmail={customerEmail} />
            ) : job.invoice.status === "pending" ? (
              <div className="space-y-2">
                {cardLive && (
                  <CardPayment job={job} amount={job.invoice.amount} label="💳 Take a card now" />
                )}
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-silver/25 bg-silver/10 p-3 text-sm">
                <span className="text-silver">
                  Invoice sent · <span className="font-bold">{fmtMoney(job.invoice.amount)}</span> · pending
                </span>
                <span className="flex items-center gap-2">
                  <a
                    href={job.invoice.hostedUrl || `/pay/${job.publicToken}`}
                    target="_blank"
                    className="text-xs font-semibold text-brand-bright hover:text-white"
                  >
                    Payment link ↗
                  </a>
                  <button
                    onClick={() => markPaid(job.id, "manual")}
                    className="rounded-lg bg-brand px-3 py-1.5 text-xs font-bold hover:bg-brand-bright"
                  >
                    Mark paid manually
                  </button>
                </span>
                </div>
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
                  className={`min-w-0 max-w-[85%] rounded-2xl px-3 py-1.5 text-xs leading-snug [overflow-wrap:anywhere] ${
                    m.from === "bronco" ? "bg-brand/90 text-white" : "bg-white/10 text-chrome"
                  }`}
                >
                  {m.body}
                  {(m.media || []).map((url, k) => (
                    <a
                      key={k}
                      href={url}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-1 block text-[11px] font-semibold underline"
                    >
                      📷 Photo {m.media.length > 1 ? k + 1 : ""}
                    </a>
                  ))}
                  <div className={`mt-0.5 text-[9px] ${m.from === "bronco" ? "text-white/75" : "text-slate-500"}`}>
                    {m.auto ? "Auto · " : ""}
                    {msgTime(m)}
                    {m.failed ? (
                      <span className="ml-1 font-bold text-red-300">
                        · Not delivered{m.failureReason ? ` · ${m.failureReason}` : ""}
                      </span>
                    ) : m.optedOut ? (
                      <span className="ml-1 font-bold text-amber-300">· Opted out — not sent</span>
                    ) : m.delivered ? (
                      " ✓"
                    ) : null}
                  </div>
                </div>
              </div>
            ))}
          </div>
          {smsLive && <TextComposer job={job} />}
        </div>

        {/* lost lead — reversible, keeps the inquiry counted */}
        <LostControls job={job} onClose={onClose} />

        {/* archive — reversible, unlike the delete below it */}
        <div className="mt-4 border-t border-white/10 pt-3">
          {job.archivedAt ? (
            <button
              onClick={() => unarchiveJob(job.id)}
              className="w-full rounded-lg border border-brand/30 py-2.5 text-xs font-semibold text-brand-bright hover:bg-brand/10"
            >
              Filed off the board · put it back
            </button>
          ) : (
            job.status === "paid" && (
              <button
                onClick={() => {
                  archiveJob(job.id);
                  onClose();
                }}
                className="w-full rounded-lg border border-white/10 py-2.5 text-xs font-semibold text-slate-500 hover:border-white/25 hover:text-silver"
              >
                File it now · keeps it in {job.customer.name.split(" ")[0]}&rsquo;s history
              </button>
            )
          )}
        </div>

        {/* delete */}
        <div className="mt-3 border-t border-white/10 pt-3">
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
