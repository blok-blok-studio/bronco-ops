"use client";

import { useEffect, useRef, useState } from "react";
import {
  addJobNote,
  completeJob,
  fmtMoney,
  jobTotal,
  markPaid,
  onMyWay,
  startJob,
  updateLiveLocation,
  TECH_NAMES,
} from "@/lib/actions";
import { haversineM } from "@/lib/geo";
import { uploadMedia } from "@/lib/media";
import { periodOptions, techMetrics } from "@/lib/metrics";
import CardOnFile from "./CardOnFile";
import CardPayment from "./CardPayment";
import ContractModal from "./ContractModal";
import InvoiceSender from "./InvoiceSender";
import QuoteBuilder from "./QuoteBuilder";

// While a job is en route, stream this phone's real GPS into the job so the
// customer's tracking page follows the actual truck. Throttled to a write
// every ~5s or 20m of movement.
// Keeps the customer's map fed while the tech drives.
//
// watchPosition only fires while the page is visible. A phone that locks, or
// an app switched away from, stops reporting within seconds — and a driving
// technician pockets his phone. So on its own this feature freezes the
// customer's map into "signal lost" for most of the actual journey.
//
// Two things keep it alive:
//   Screen Wake Lock  holds the screen on while a job is enroute, which is
//                     what keeps the page visible and the watch firing. The
//                     lock is released by the browser whenever the page
//                     hides, so it has to be re-taken on every return.
//   Visibility restart  iOS may tear the watch down while backgrounded and
//                     not resume it. Rebuilding the watch on return is
//                     cheaper than trusting it survived.
//
// Neither can survive a locked phone — no web API can. The banner below
// tells the tech that in plain words rather than claiming more than we do.
function useLiveGps(enrouteJobId) {
  const [status, setStatus] = useState("off"); // off | on | denied | unsupported
  const [screenHeld, setScreenHeld] = useState(false);
  const lastRef = useRef({ at: 0, pos: null });

  useEffect(() => {
    if (!enrouteJobId) {
      setStatus("off");
      setScreenHeld(false);
      return;
    }
    if (!navigator.geolocation) {
      setStatus("unsupported");
      return;
    }

    let watch = null;
    let sentinel = null;
    let cancelled = false;

    const startWatch = () => {
      if (watch !== null) navigator.geolocation.clearWatch(watch);
      watch = navigator.geolocation.watchPosition(
        (pos) => {
          setStatus("on");
          const p = [pos.coords.latitude, pos.coords.longitude];
          const { at, pos: prev } = lastRef.current;
          const moved = prev ? haversineM(prev, p) : Infinity;
          if (Date.now() - at < 5000 && moved < 20) return;
          lastRef.current = { at: Date.now(), pos: p };
          updateLiveLocation(enrouteJobId, {
            lat: p[0],
            lng: p[1],
            heading: pos.coords.heading,
            speed: pos.coords.speed,
            accuracy: pos.coords.accuracy,
          });
        },
        (err) => setStatus(err.code === 1 ? "denied" : "off"),
        { enableHighAccuracy: true, maximumAge: 3000, timeout: 15000 }
      );
    };

    const acquireLock = async () => {
      if (!("wakeLock" in navigator) || document.visibilityState !== "visible") return;
      try {
        sentinel = await navigator.wakeLock.request("screen");
        if (cancelled) {
          sentinel.release().catch(() => {});
          sentinel = null;
          return;
        }
        setScreenHeld(true);
        sentinel.addEventListener("release", () => setScreenHeld(false));
      } catch {
        // Denied, unsupported, or the tab lost focus mid-request. Tracking
        // still works whenever the screen happens to be on.
        setScreenHeld(false);
      }
    };

    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      startWatch();
      acquireLock();
    };

    startWatch();
    acquireLock();
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisible);
      if (watch !== null) navigator.geolocation.clearWatch(watch);
      if (sentinel) sentinel.release().catch(() => {});
    };
  }, [enrouteJobId]);

  return { status, screenHeld };
}

// The parent owns the canvas ref: the drawn signature is uploaded with the
// close-out, so the ink has to outlive this component's own state.
function SignaturePad({ onInk, canvasRef }) {
  const drawing = useRef(false);

  useEffect(() => {
    const c = canvasRef.current;
    const scale = window.devicePixelRatio || 1;
    c.width = c.offsetWidth * scale;
    c.height = c.offsetHeight * scale;
    const ctx = c.getContext("2d");
    ctx.scale(scale, scale);
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 2.2;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
  }, []);

  const pos = (e) => {
    const r = canvasRef.current.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };

  return (
    <div className="relative">
      <canvas
        ref={canvasRef}
        className="h-32 w-full touch-none rounded-xl border border-dashed border-white/25 bg-black/40"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          drawing.current = true;
          const ctx = canvasRef.current.getContext("2d");
          ctx.beginPath();
          ctx.moveTo(...pos(e));
        }}
        onPointerMove={(e) => {
          if (!drawing.current) return;
          const ctx = canvasRef.current.getContext("2d");
          ctx.lineTo(...pos(e));
          ctx.stroke();
          onInk(true);
        }}
        onPointerUp={() => (drawing.current = false)}
      />
      <button
        onClick={() => {
          const c = canvasRef.current;
          c.getContext("2d").clearRect(0, 0, c.width, c.height);
          onInk(false);
        }}
        className="absolute right-2 top-2 rounded-md bg-white/10 px-2 py-1 text-[10px] font-semibold text-slate-400 hover:text-white"
      >
        Clear
      </button>
      <p className="pointer-events-none absolute bottom-2 left-3 text-[10px] text-slate-600">
        Customer signs here
      </p>
    </div>
  );
}

const CLOSEOUT_CHECKLIST = [
  "Work tested and running right",
  "Water/gas back on, no leaks",
  "Work area cleaned, old parts hauled",
  "Customer walked through the work",
];

const REQUIRED_PHOTOS = 4;

// Two-step closeout. Step 1 is the tech's private screen: required photos,
// optional video, self-accountability checklist. Step 2 is what the customer
// sees: just a signature box and the satisfaction statement — none of the
// internal checklist ever shows on their screen.
function CompleteModal({ job, onClose }) {
  const [step, setStep] = useState(1);
  const [photos, setPhotos] = useState([]);
  const [videoUrl, setVideoUrl] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState(false);
  const [ink, setInk] = useState(false);
  const [checks, setChecks] = useState(CLOSEOUT_CHECKLIST.map(() => false));
  const photoRef = useRef(null);
  const videoRef = useRef(null);
  const sigRef = useRef(null);
  const [finishing, setFinishing] = useState(false);

  const upload = async (file, note) => {
    const { url } = await uploadMedia(file, { jobId: job.id, note });
    return url;
  };

  const onPhotos = async (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    setUploading(true);
    setUploadError(false);
    try {
      for (const f of files) {
        const url = await upload(f, `Close-out photo: ${job.service}`);
        setPhotos((p) => [...p, url]);
      }
    } catch {
      setUploadError(true);
    }
    setUploading(false);
    e.target.value = "";
  };

  // The pad draws white ink on a transparent bitmap, which would be invisible
  // anywhere with a light background. Compositing it onto white with the
  // "difference" blend flips the strokes to black and leaves the untouched
  // pixels white, so what gets filed is an ordinary black-on-white signature.
  const signatureFile = async () => {
    const c = sigRef.current;
    if (!c) return null;
    const out = document.createElement("canvas");
    out.width = c.width;
    out.height = c.height;
    const octx = out.getContext("2d");
    octx.fillStyle = "#ffffff";
    octx.fillRect(0, 0, out.width, out.height);
    octx.globalCompositeOperation = "difference";
    octx.drawImage(c, 0, 0);
    const blob = await new Promise((r) => out.toBlob(r, "image/png"));
    return blob ? new File([blob], "signature.png", { type: "image/png" }) : null;
  };

  const onVideo = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setUploadError(false);
    try {
      setVideoUrl(await upload(file, `Close-out video: ${job.service}`));
    } catch {
      setUploadError(true);
    }
    setUploading(false);
    e.target.value = "";
  };

  if (step === 2) {
    return (
      <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/85 backdrop-blur-sm sm:items-center">
        <div className="animate-slide-up safe-bottom max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-2xl border border-white/10 bg-charcoal p-5 sm:rounded-2xl sm:pb-5">
          <div className="mb-4 flex items-center gap-2.5">
            <img src="/bronco.png" alt="Bronco Plumbing" className="h-9 w-9 shrink-0 rounded-lg bg-white object-contain" />
            <p className="chrome-text font-display text-lg font-bold uppercase tracking-wider">
              Bronco Plumbing
            </p>
          </div>
          <h3 className="font-display text-2xl font-bold">One last thing, {job.customer.name.split(" ")[0]}</h3>
          <p className="mb-4 mt-1 text-sm text-slate-400">
            {job.service} · finished{" "}
            {new Date().toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
          </p>
          <SignaturePad onInk={setInk} canvasRef={sigRef} />
          <p className="mt-2 text-xs leading-relaxed text-slate-400">
            By signing, you confirm the job has been completed and you are satisfied with the
            work. Your signature is timestamped and kept with the job record.
          </p>
          <div className="mt-4 flex gap-2">
            <button
              onClick={() => setStep(1)}
              className="flex-1 rounded-xl bg-white/5 py-3 text-sm font-semibold text-slate-400 hover:bg-white/10"
            >
              ← Back
            </button>
            <button
              disabled={!ink || finishing}
              onClick={async () => {
                setFinishing(true);
                // A blob outage must not strand a tech on the customer's
                // doorstep with a job it will not let them close, so the
                // signature upload is best-effort and the close-out is not.
                let signatureUrl = null;
                try {
                  const file = await signatureFile();
                  if (file) signatureUrl = (await uploadMedia(file, { jobId: job.id, note: `Signature: ${job.service}` })).url;
                } catch {
                  signatureUrl = null;
                }
                completeJob(job.id, {
                  photoUrls: photos,
                  videoUrl,
                  signatureUrl,
                  checklist: CLOSEOUT_CHECKLIST.filter((_, i) => checks[i]),
                });
                onClose();
              }}
              className="flex-[2] rounded-xl bg-brand py-3 text-sm font-bold transition hover:bg-brand-bright disabled:opacity-40"
            >
              {finishing ? "Saving…" : "Sign & finish job ✓"}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center">
      <div className="animate-slide-up safe-bottom max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-2xl border border-white/10 bg-charcoal p-4 sm:rounded-2xl sm:pb-4">
        <h3 className="font-display text-2xl font-bold">Close out the job</h3>
        <p className="mb-3 text-sm text-slate-400">
          {job.service} · {job.customer.name} · this screen is yours, the customer signs on the
          next one
        </p>

        <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
          1. Photos of the finished work ({photos.length}/{REQUIRED_PHOTOS} required)
        </p>
        <input ref={photoRef} type="file" accept="image/*" capture="environment" multiple onChange={onPhotos} className="hidden" />
        <input ref={videoRef} type="file" accept="video/*" capture="environment" onChange={onVideo} className="hidden" />
        <div className="mb-2 grid grid-cols-4 gap-1.5">
          {photos.map((u, i) => (
            <button
              key={i}
              onClick={() => setPhotos(photos.filter((_, k) => k !== i))}
              className="relative h-16 overflow-hidden rounded-lg ring-1 ring-brand/40"
              aria-label="Remove photo"
            >
              <img src={u} alt={`Finished work ${i + 1}`} className="h-full w-full object-cover" />
              <span className="absolute right-0.5 top-0.5 rounded bg-black/70 px-1 text-[10px]">✕</span>
            </button>
          ))}
          {Array.from({ length: Math.max(0, REQUIRED_PHOTOS - photos.length) }).map((_, i) => (
            <button
              key={`empty-${i}`}
              onClick={() => photoRef.current?.click()}
              disabled={uploading}
              className="flex h-16 items-center justify-center rounded-lg border border-dashed border-white/25 text-lg text-slate-500 hover:border-white/50 hover:text-white disabled:opacity-60"
            >
              📷
            </button>
          ))}
        </div>
        <div className="mb-3 flex gap-2">
          <button
            onClick={() => photoRef.current?.click()}
            disabled={uploading}
            className="flex-1 rounded-lg bg-white/5 py-2 text-xs font-semibold text-slate-400 hover:bg-white/10 hover:text-white disabled:opacity-60"
          >
            {uploading ? "Uploading…" : "📷 Add photo"}
          </button>
          <button
            onClick={() => videoRef.current?.click()}
            disabled={uploading}
            className={`flex-1 rounded-lg py-2 text-xs font-semibold disabled:opacity-60 ${
              videoUrl
                ? "bg-brand/15 text-brand-bright"
                : "bg-white/5 text-slate-400 hover:bg-white/10 hover:text-white"
            }`}
          >
            {videoUrl ? "🎥 Video added ✓" : "🎥 Add video (optional)"}
          </button>
        </div>
        {uploadError && (
          <p className="mb-2 text-xs font-semibold text-brand-bright">
            Upload failed. Check signal and try again.
          </p>
        )}

        <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
          2. Close-out checklist
          <span className="ml-1 normal-case tracking-normal text-slate-600">
            — for you, not the customer. What you check is logged.
          </span>
        </p>
        <div className="mb-3 space-y-1.5">
          {CLOSEOUT_CHECKLIST.map((item, i) => (
            <label
              key={item}
              className="flex items-center gap-2 rounded-lg border border-white/10 bg-black/30 px-2.5 py-2 text-sm text-silver"
            >
              <input
                type="checkbox"
                checked={checks[i]}
                onChange={(e) => setChecks(checks.map((c, k) => (k === i ? e.target.checked : c)))}
                className="h-4 w-4 accent-brand"
              />
              {item}
            </label>
          ))}
        </div>

        <div className="flex gap-2">
          <button
            onClick={onClose}
            className="flex-1 rounded-xl bg-white/5 py-3 text-sm font-semibold text-slate-400 hover:bg-white/10"
          >
            Cancel
          </button>
          <button
            disabled={photos.length < REQUIRED_PHOTOS || uploading}
            onClick={() => setStep(2)}
            className="flex-[2] rounded-xl bg-brand py-3 text-sm font-bold transition hover:bg-brand-bright disabled:opacity-40"
          >
            Next → hand it to the customer
          </button>
        </div>
      </div>
    </div>
  );
}

// On-site quoting + collection for the tech: same unified quote module the
// office uses (with the full-screen customer preview), plus the money buttons.
function TechQuoteModal({ job, priceBook, cardLive, onClose }) {
  const total = jobTotal(job);
  const paid = job.status === "paid" || job.invoice?.status === "paid";
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-slide-up safe-bottom max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-2xl border border-white/10 bg-charcoal p-4 sm:rounded-2xl sm:pb-4"
      >
        <div className="mb-3 flex items-start justify-between gap-2">
          <div>
            <h3 className="font-display text-2xl font-bold">Quote & collect</h3>
            <p className="text-sm text-slate-400">
              {job.service} · {job.customer.name}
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

        <QuoteBuilder job={job} priceBook={priceBook} />

        <div className="mt-4 border-t border-white/10 pt-3">
          <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Collect payment
          </p>
          {paid ? (
            <p className="rounded-xl border border-brand/30 bg-brand/10 p-3 text-sm font-semibold text-brand-bright">
              Paid {fmtMoney(job.invoice?.amount || total)} ✓
            </p>
          ) : (
            <div className="space-y-2">
              {/* Card first: the whole point is not leaving without the
                  money. Texting the invoice is the fallback, and "Collected
                  on site" stays for cash and checks. */}
              {cardLive && <CardPayment job={job} amount={total} />}
              {/* And for work that isn't done yet: hold the card up front so
                  the job can't be taken for free. */}
              {cardLive && <CardOnFile job={job} amount={total} />}
              <InvoiceSender job={job} initialEmail={job.customer.email} />
              <button
                onClick={() => markPaid(job.id, "on-site")}
                disabled={total <= 0}
                className="w-full rounded-xl bg-brand py-2.5 text-xs font-bold hover:bg-brand-bright disabled:opacity-40"
              >
                Cash or check on site · {fmtMoney(total)} ✓
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// The tech's own scoreboard: conversion rate, sold revenue, collected
// revenue. Resets each month, with year-to-date and archived months behind
// the period picker.
function TechStats({ jobs, payments, tech }) {
  const options = periodOptions(jobs, payments);
  const [periodKey, setPeriodKey] = useState(options[0].key);
  const period = options.find((o) => o.key === periodKey) || options[0];
  const m = techMetrics(jobs, payments, tech, period);
  return (
    <div className="mb-3">
      <div className="mb-1.5 flex items-center justify-between">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
          Your numbers
        </p>
        <select
          value={period.key}
          onChange={(e) => setPeriodKey(e.target.value)}
          className="rounded-lg border border-white/10 bg-black/40 px-2 py-1 text-xs text-silver outline-none focus:border-brand/60"
        >
          {options.map((o) => (
            <option key={o.key} value={o.key}>
              {o.label}
            </option>
          ))}
        </select>
      </div>
      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-xl border border-white/10 bg-graphite/60 p-3">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            Conversion
          </p>
          <p className="font-display text-2xl font-bold text-brand-bright">
            {m.conversion === null ? "—" : `${m.conversion}%`}
          </p>
          <p className="text-[10px] text-slate-600">{m.won} sold of {m.ran} run</p>
        </div>
        <div className="rounded-xl border border-white/10 bg-graphite/60 p-3">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Sold</p>
          <p className="font-display text-2xl font-bold">{fmtMoney(m.sold)}</p>
          <p className="text-[10px] text-slate-600">signed work</p>
        </div>
        <div className="rounded-xl border border-white/10 bg-graphite/60 p-3">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            Collected
          </p>
          <p className="font-display text-2xl font-bold">{fmtMoney(m.collected)}</p>
          <p className="text-[10px] text-slate-600">money in the door</p>
        </div>
      </div>
    </div>
  );
}

function NoteQuickAdd({ jobId }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="mt-1.5 text-[11px] font-semibold text-slate-500 hover:text-white"
      >
        + Crew note
      </button>
    );
  }
  return (
    <div className="mt-1.5 flex gap-2">
      <input
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        autoFocus
        placeholder="Note for the crew…"
        className="min-w-0 flex-1 rounded-lg border border-white/10 bg-black/40 px-2.5 py-2 text-sm outline-none placeholder:text-slate-600 focus:border-brand/60"
      />
      <button
        disabled={!draft.trim()}
        onClick={() => {
          addJobNote(jobId, draft.trim());
          setDraft("");
          setOpen(false);
        }}
        className="rounded-lg bg-white/10 px-3 py-2 text-xs font-bold hover:bg-white/20 disabled:opacity-30"
      >
        Save
      </button>
    </div>
  );
}

export default function DannyView({ state, tech = "luke" }) {
  const name = TECH_NAMES[tech] || tech;
  const owner = state.techs?.find((t) => t.role === "owner");
  const ownerName = owner?.name || "Colton";
  const isOwner = tech === (owner?.username || "colton");
  const [closing, setClosing] = useState(null);
  const [contractJobId, setContractJobId] = useState(null);
  const [quoteJobId, setQuoteJobId] = useState(null);
  const [updated, setUpdated] = useState(false);
  const seenTs = useRef(null);
  // Test records never reach a tech's numbers; lost leads are not jobs.
  const mine = state.jobs.filter((j) => j.assignedTo === tech && !j.isTest && !j.lostAt);
  const testIds = new Set(state.jobs.filter((j) => j.isTest).map((j) => j.id));
  const realPayments = (state.payments || []).filter((p) => !p.jobId || !testIds.has(p.jobId));

  useEffect(() => {
    if (seenTs.current === null) {
      seenTs.current = state.runOrderTs || 0;
      return;
    }
    if ((state.runOrderTs || 0) > seenTs.current) {
      seenTs.current = state.runOrderTs;
      setUpdated(true);
      const t = setTimeout(() => setUpdated(false), 5000);
      return () => clearTimeout(t);
    }
  }, [state.runOrderTs]);

  const jobs = state.jobs
    .filter((j) => j.assignedTo === tech && !j.lostAt && ["scheduled", "in_progress", "done"].includes(j.status))
    .sort((a, b) => {
      const rank = { in_progress: 0, scheduled: 1, done: 2 };
      return rank[a.status] - rank[b.status] || (a.order || 99) - (b.order || 99);
    });

  const enrouteJob = jobs.find((j) => j.enroute);
  const { status: gpsStatus, screenHeld } = useLiveGps(enrouteJob?.id || null);

  return (
    <div className="mx-auto max-w-md">
      <div className="mb-3 flex items-center justify-between">
        <div>
          <h2 className="font-display text-3xl font-bold">My jobs today</h2>
          <p className="text-sm text-slate-500">
            {jobs.filter((j) => j.status !== "done").length} to go
            {isOwner ? "" : ` · run order set by ${ownerName}`}
          </p>
        </div>
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-brand text-lg font-bold">
          {name[0]}
        </span>
      </div>

      <TechStats jobs={mine} payments={realPayments} tech={tech} />

      {updated && (
        <div className="animate-slide-up mb-3 rounded-xl border border-silver/40 bg-silver/10 px-3 py-2 text-sm font-semibold text-silver">
          Schedule updated just now
        </div>
      )}

      {enrouteJob && (
        <div
          className={`mb-3 rounded-xl border px-3 py-2 text-xs font-semibold ${
            gpsStatus === "on"
              ? "border-brand/40 bg-brand/10 text-brand-bright"
              : gpsStatus === "denied"
                ? "border-silver/40 bg-silver/10 text-silver"
                : "border-white/10 bg-white/5 text-slate-400"
          }`}
        >
          {gpsStatus === "on" ? (
            <>
              📡 Live GPS on. {enrouteJob.customer.name.split(" ")[0]}&rsquo;s map is following
              this phone.
              <span className="mt-1 block font-normal opacity-80">
                {screenHeld
                  ? "Screen is being kept awake so tracking keeps running. Leave this open while you drive."
                  : "Keep this screen open while you drive — tracking pauses if the phone locks."}
              </span>
            </>
          ) : gpsStatus === "denied" ? (
            "Location permission is blocked. Allow location for this site so the customer's map can follow the truck."
          ) : gpsStatus === "unsupported" ? (
            "This browser has no GPS. The customer sees the estimated route instead."
          ) : (
            "📡 Starting GPS…"
          )}
        </div>
      )}

      <div className="space-y-3">
        {jobs.map((j, i) => (
          <div
            key={j.id}
            className={`rounded-2xl border bg-graphite p-4 ${
              j.status === "done"
                ? "border-brand/30 opacity-70"
                : j.enroute || j.status === "in_progress"
                  ? "border-brand/50"
                  : "border-white/10"
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Stop {i + 1}
                  {j.urgent && <span className="ml-2 text-brand-bright">URGENT</span>}
                </p>
                <h3 className="font-display text-xl font-bold break-words">{j.service}</h3>
                <p className="text-sm text-silver break-words">{j.customer.name}</p>
                <p className="text-sm text-slate-500 break-words">
                  {j.customer.address}, {j.customer.city}
                </p>
                {j.scheduledFor && (
                  <p className="mt-0.5 text-xs font-semibold text-brand-bright">
                    📅 {j.scheduledFor}
                  </p>
                )}
              </div>
              <a
                href={`tel:${j.customer.phone}`}
                className="rounded-full bg-white/10 p-2.5 text-sm hover:bg-white/20"
                aria-label={`Call ${j.customer.name}`}
              >
                📞
              </a>
            </div>

            {j.desc && (
              <p className="mt-2 rounded-lg bg-black/30 p-2.5 text-sm leading-snug text-slate-400 break-words whitespace-pre-wrap">
                {j.desc}
              </p>
            )}
            {(j.notes || []).length > 0 && (
              <div className="mt-2 rounded-lg border border-silver/20 bg-silver/5 p-2.5">
                {(j.notes || []).map((n, i) => (
                  <p key={i} className="text-xs leading-snug text-silver break-words whitespace-pre-wrap">
                    📌 {n.body} <span className="text-[10px] text-slate-600">· {n.by}</span>
                  </p>
                ))}
              </div>
            )}
            <NoteQuickAdd jobId={j.id} />

            <div className="mt-3">
              {j.status === "done" ? (
                <p className="text-center text-sm font-semibold text-brand-bright">
                  Done ✓, signed by {j.completion?.signedBy}
                </p>
              ) : j.status === "in_progress" ? (
                <button
                  onClick={() => setClosing(j)}
                  className="w-full rounded-xl bg-brand py-3.5 text-base font-bold transition hover:bg-brand-bright active:scale-[0.99]"
                >
                  Job done ✓
                </button>
              ) : j.enroute ? (
                <button
                  onClick={() => startJob(j.id)}
                  className="w-full rounded-xl bg-white py-3.5 text-base font-bold text-black transition hover:bg-chrome active:scale-[0.99]"
                >
                  Arrived, start job
                </button>
              ) : (
                <button
                  onClick={() => onMyWay(j.id)}
                  className="w-full rounded-xl bg-brand py-3.5 text-base font-bold transition hover:bg-brand-bright active:scale-[0.99]"
                >
                  On my way 🛻 (texts customer + live tracking)
                </button>
              )}
              <button
                onClick={() => setQuoteJobId(j.id)}
                className="mt-2 w-full rounded-xl bg-white/5 py-2.5 text-sm font-semibold text-slate-400 transition hover:bg-white/10 hover:text-white"
              >
                {j.quote?.status === "approved"
                  ? "💵 Quote signed ✓ · collect"
                  : j.quote
                    ? "💵 Quote & collect (sent)"
                    : "💵 Quote & collect on site"}
              </button>
              {j.status !== "done" && (
                <button
                  onClick={() => setContractJobId(j.id)}
                  className="mt-2 w-full rounded-xl bg-white/5 py-2.5 text-sm font-semibold text-slate-400 transition hover:bg-white/10 hover:text-white"
                >
                  {j.contract?.status === "signed"
                    ? "📄 Contract signed ✓"
                    : j.contract
                      ? "📄 Contract (edit or send)"
                      : "📄 Write contract on site"}
                </button>
              )}
            </div>
          </div>
        ))}
        {!jobs.length && (
          <p className="rounded-xl border border-dashed border-white/10 p-8 text-center text-sm text-slate-600">
            Nothing assigned yet. {ownerName} will send jobs your way.
          </p>
        )}
      </div>

      {closing && <CompleteModal job={closing} onClose={() => setClosing(null)} />}
      {contractJobId && (
        <ContractModal
          job={state.jobs.find((j) => j.id === contractJobId)}
          onClose={() => setContractJobId(null)}
        />
      )}
      {quoteJobId && (
        <TechQuoteModal
          job={state.jobs.find((j) => j.id === quoteJobId)}
          priceBook={state.priceBook || []}
          cardLive={Boolean(state.cardLive)}
          onClose={() => setQuoteJobId(null)}
        />
      )}
    </div>
  );
}
