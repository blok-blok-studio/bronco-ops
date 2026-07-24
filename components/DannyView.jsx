"use client";

import { useEffect, useRef, useState } from "react";
import { addJobNote, completeJob, onMyWay, startJob, updateLiveLocation, TECH_NAMES } from "@/lib/actions";
import { haversineM } from "@/lib/geo";
import { uploadMedia } from "@/lib/media";
import ContractModal from "./ContractModal";

// While a job is en route, stream this phone's real GPS into the job so the
// customer's tracking page follows the actual truck. Throttled to a write
// every ~5s or 20m of movement.
function useLiveGps(enrouteJobId) {
  const [status, setStatus] = useState("off"); // off | on | denied | unsupported
  const lastRef = useRef({ at: 0, pos: null });

  useEffect(() => {
    if (!enrouteJobId) {
      setStatus("off");
      return;
    }
    if (!navigator.geolocation) {
      setStatus("unsupported");
      return;
    }
    const watch = navigator.geolocation.watchPosition(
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
    return () => navigator.geolocation.clearWatch(watch);
  }, [enrouteJobId]);

  return status;
}

function SignaturePad({ onInk }) {
  const canvasRef = useRef(null);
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

function CompleteModal({ job, onClose }) {
  const [photoUrl, setPhotoUrl] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState(false);
  const [ink, setInk] = useState(false);
  const [checks, setChecks] = useState(CLOSEOUT_CHECKLIST.map(() => false));
  const allChecked = checks.every(Boolean);
  const fileRef = useRef(null);

  const onFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setUploadError(false);
    try {
      const { url } = await uploadMedia(file, { jobId: job.id, note: `Close-out: ${job.service}` });
      setPhotoUrl(url);
    } catch {
      setUploadError(true);
    }
    setUploading(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center">
      <div className="animate-slide-up w-full max-w-md rounded-t-2xl border border-white/10 bg-charcoal p-4 sm:rounded-2xl">
        <h3 className="font-display text-2xl font-bold">Close out the job</h3>
        <p className="mb-3 text-sm text-slate-400">
          {job.service} · {job.customer.name}
        </p>

        <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
          1. Photo of finished work
        </p>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={onFile}
          className="hidden"
        />
        {photoUrl ? (
          <button
            onClick={() => fileRef.current?.click()}
            className="mb-3 block h-36 w-full overflow-hidden rounded-xl ring-1 ring-brand/40"
          >
            <img src={photoUrl} alt="Finished work" className="h-full w-full object-cover" />
          </button>
        ) : (
          <button
            onClick={() => fileRef.current?.click()}
            disabled={uploading}
            className="mb-3 flex h-32 w-full items-center justify-center rounded-xl border border-dashed border-white/25 text-sm font-semibold text-slate-400 hover:border-white/50 hover:text-white disabled:opacity-60"
          >
            {uploading ? "Uploading…" : "📷 Take photo of the finished work"}
          </button>
        )}
        {uploadError && (
          <p className="mb-2 text-xs font-semibold text-brand-bright">
            Upload failed. Check signal and try again.
          </p>
        )}

        <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
          2. Close-out checklist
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

        <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
          3. Customer sign-off
        </p>
        <SignaturePad onInk={setInk} />
        <p className="mt-1.5 text-[11px] text-slate-500">
          {job.customer.name} confirms: &ldquo;Work completed as described.&rdquo;
        </p>

        <div className="mt-4 flex gap-2">
          <button
            onClick={onClose}
            className="flex-1 rounded-xl bg-white/5 py-3 text-sm font-semibold text-slate-400 hover:bg-white/10"
          >
            Cancel
          </button>
          <button
            disabled={!photoUrl || !ink || !allChecked}
            onClick={() => {
              completeJob(job.id, photoUrl, CLOSEOUT_CHECKLIST);
              onClose();
            }}
            className="flex-[2] rounded-xl bg-brand py-3 text-sm font-bold transition hover:bg-brand-bright disabled:opacity-40"
          >
            Finish job → close out
          </button>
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
  const [closing, setClosing] = useState(null);
  const [contractJobId, setContractJobId] = useState(null);
  const [updated, setUpdated] = useState(false);
  const seenTs = useRef(null);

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
    .filter((j) => j.assignedTo === tech && ["scheduled", "in_progress", "done"].includes(j.status))
    .sort((a, b) => {
      const rank = { in_progress: 0, scheduled: 1, done: 2 };
      return rank[a.status] - rank[b.status] || (a.order || 99) - (b.order || 99);
    });

  const enrouteJob = jobs.find((j) => j.enroute);
  const gpsStatus = useLiveGps(enrouteJob?.id || null);

  return (
    <div className="mx-auto max-w-md">
      <div className="mb-3 flex items-center justify-between">
        <div>
          <h2 className="font-display text-3xl font-bold">My jobs today</h2>
          <p className="text-sm text-slate-500">
            {jobs.filter((j) => j.status !== "done").length} to go
            {tech === "colton" ? "" : " · run order set by Colton"}
          </p>
        </div>
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-brand text-lg font-bold">
          {name[0]}
        </span>
      </div>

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
          {gpsStatus === "on"
            ? `📡 Live GPS on. ${enrouteJob.customer.name.split(" ")[0]}'s tracking map is following this phone.`
            : gpsStatus === "denied"
              ? "Location permission is blocked. Allow location for this site so the customer's map can follow the truck."
              : gpsStatus === "unsupported"
                ? "This browser has no GPS. The customer sees the estimated route instead."
                : "📡 Starting GPS…"}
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
                <h3 className="font-display text-xl font-bold">{j.service}</h3>
                <p className="text-sm text-silver">{j.customer.name}</p>
                <p className="text-sm text-slate-500">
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
              <p className="mt-2 rounded-lg bg-black/30 p-2.5 text-sm leading-snug text-slate-400">
                {j.desc}
              </p>
            )}
            {(j.notes || []).length > 0 && (
              <div className="mt-2 rounded-lg border border-silver/20 bg-silver/5 p-2.5">
                {(j.notes || []).map((n, i) => (
                  <p key={i} className="text-xs leading-snug text-silver">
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
              {j.status !== "done" && (
                <button
                  onClick={() => setContractJobId(j.id)}
                  className="mt-2 w-full rounded-xl bg-white/5 py-2.5 text-sm font-semibold text-slate-400 transition hover:bg-white/10 hover:text-white"
                >
                  {j.contract?.status === "signed"
                    ? "📄 Contract signed ✓"
                    : j.contract
                      ? "📄 Contract (edit or send)"
                      : "✦ Generate contract on site"}
                </button>
              )}
            </div>
          </div>
        ))}
        {!jobs.length && (
          <p className="rounded-xl border border-dashed border-white/10 p-8 text-center text-sm text-slate-600">
            Nothing assigned yet. Colton will send jobs your way.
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
    </div>
  );
}
