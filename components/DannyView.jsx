"use client";

import { useEffect, useRef, useState } from "react";
import { completeJob, onMyWay, startJob } from "@/lib/actions";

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
        className="absolute right-2 top-2 rounded-md bg-white/10 px-2 py-1 text-[10px] font-semibold text-zinc-400 hover:text-white"
      >
        Clear
      </button>
      <p className="pointer-events-none absolute bottom-2 left-3 text-[10px] text-zinc-600">
        Customer signs here
      </p>
    </div>
  );
}

function CompleteModal({ job, onClose }) {
  const [photo, setPhoto] = useState(false);
  const [ink, setInk] = useState(false);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center">
      <div className="animate-slide-up w-full max-w-md rounded-t-2xl border border-white/10 bg-zinc-950 p-4 sm:rounded-2xl">
        <h3 className="font-display text-2xl font-bold">Close out the job</h3>
        <p className="mb-3 text-sm text-zinc-400">
          {job.service} · {job.customer.name}
        </p>

        <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
          1. Photo of finished work
        </p>
        {photo ? (
          <div className="mb-3 flex h-32 items-center justify-center rounded-xl bg-gradient-to-br from-zinc-700 via-zinc-800 to-zinc-900 ring-1 ring-emerald-500/40">
            <div className="text-center">
              <p className="text-2xl">📷</p>
              <p className="text-xs font-semibold text-emerald-400">IMG_4213.jpg attached ✓</p>
            </div>
          </div>
        ) : (
          <button
            onClick={() => setPhoto(true)}
            className="mb-3 flex h-32 w-full items-center justify-center rounded-xl border border-dashed border-white/25 text-sm font-semibold text-zinc-400 hover:border-white/50 hover:text-white"
          >
            📷 Take photo
          </button>
        )}

        <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
          2. Customer sign-off
        </p>
        <SignaturePad onInk={setInk} />
        <p className="mt-1.5 text-[11px] text-zinc-500">
          {job.customer.name} confirms: &ldquo;Work completed as described.&rdquo;
        </p>

        <div className="mt-4 flex gap-2">
          <button
            onClick={onClose}
            className="flex-1 rounded-xl bg-white/5 py-3 text-sm font-semibold text-zinc-400 hover:bg-white/10"
          >
            Cancel
          </button>
          <button
            disabled={!photo || !ink}
            onClick={() => {
              completeJob(job.id);
              onClose();
            }}
            className="flex-[2] rounded-xl bg-emerald-600 py-3 text-sm font-bold transition hover:bg-emerald-500 disabled:opacity-40"
          >
            Finish job → notifies Colton
          </button>
        </div>
      </div>
    </div>
  );
}

export default function DannyView({ state }) {
  const [closing, setClosing] = useState(null);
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
    .filter((j) => j.assignedTo === "danny" && ["scheduled", "in_progress", "done"].includes(j.status))
    .sort((a, b) => {
      const rank = { in_progress: 0, scheduled: 1, done: 2 };
      return rank[a.status] - rank[b.status] || (a.order || 99) - (b.order || 99);
    });

  return (
    <div className="mx-auto max-w-md">
      <div className="mb-3 flex items-center justify-between">
        <div>
          <h2 className="font-display text-3xl font-bold">My jobs today</h2>
          <p className="text-sm text-zinc-500">
            {jobs.filter((j) => j.status !== "done").length} to go · run order set by Colton
          </p>
        </div>
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-red-600 text-lg font-bold">
          D
        </span>
      </div>

      {updated && (
        <div className="animate-slide-up mb-3 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm font-semibold text-amber-400">
          Schedule updated by Colton just now
        </div>
      )}

      <div className="space-y-3">
        {jobs.map((j, i) => (
          <div
            key={j.id}
            className={`rounded-2xl border bg-zinc-900 p-4 ${
              j.status === "done"
                ? "border-emerald-500/30 opacity-70"
                : j.enroute || j.status === "in_progress"
                  ? "border-red-500/50"
                  : "border-white/10"
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                  Stop {i + 1}
                  {j.urgent && <span className="ml-2 text-red-500">URGENT</span>}
                </p>
                <h3 className="font-display text-xl font-bold">{j.service}</h3>
                <p className="text-sm text-zinc-300">{j.customer.name}</p>
                <p className="text-sm text-zinc-500">
                  {j.customer.address}, {j.customer.city}
                </p>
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
              <p className="mt-2 rounded-lg bg-black/30 p-2.5 text-sm leading-snug text-zinc-400">
                {j.desc}
              </p>
            )}

            <div className="mt-3">
              {j.status === "done" ? (
                <p className="text-center text-sm font-semibold text-emerald-400">
                  Done ✓ — signed by {j.completion?.signedBy}
                </p>
              ) : j.status === "in_progress" ? (
                <button
                  onClick={() => setClosing(j)}
                  className="w-full rounded-xl bg-emerald-600 py-3.5 text-base font-bold transition hover:bg-emerald-500 active:scale-[0.99]"
                >
                  Job done ✓
                </button>
              ) : j.enroute ? (
                <button
                  onClick={() => startJob(j.id)}
                  className="w-full rounded-xl bg-white py-3.5 text-base font-bold text-black transition hover:bg-zinc-200 active:scale-[0.99]"
                >
                  Arrived — start job
                </button>
              ) : (
                <button
                  onClick={() => onMyWay(j.id)}
                  className="w-full rounded-xl bg-red-600 py-3.5 text-base font-bold transition hover:bg-red-500 active:scale-[0.99]"
                >
                  On my way 🛻 — texts customer + live tracking
                </button>
              )}
            </div>
          </div>
        ))}
        {!jobs.length && (
          <p className="rounded-xl border border-dashed border-white/10 p-8 text-center text-sm text-zinc-600">
            Nothing assigned yet. Colton will send jobs your way.
          </p>
        )}
      </div>

      {closing && <CompleteModal job={closing} onClose={() => setClosing(null)} />}
    </div>
  );
}
