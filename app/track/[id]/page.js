"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import dynamic from "next/dynamic";
import { useStore } from "@/lib/store";
import { SHOP, buildRoute } from "@/lib/geo";

const TrackMap = dynamic(() => import("@/components/TrackMap"), { ssr: false });

function Brand() {
  return (
    <div className="flex items-center gap-2">
      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand font-display text-lg font-bold">
        B
      </span>
      <div className="leading-none">
        <p className="chrome-text font-display text-base font-bold uppercase tracking-wider">Bronco Plumbing</p>
        <p className="text-[10px] text-slate-400">(682) 540-5053 · Blue Mound, TX</p>
      </div>
    </div>
  );
}

export default function TrackPage() {
  const { id } = useParams();
  const state = useStore();
  const [, tick] = useState(0);

  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, []);

  const job = state?.jobs.find((j) => j.id === id);
  const route = useMemo(
    () => (job?.coords ? buildRoute(SHOP, job.coords) : null),
    [job?.coords]
  );

  if (!state) return <div className="min-h-screen bg-[#0A0A0A]" />;

  if (!job) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <p className="text-slate-500">Tracking link not found.</p>
      </div>
    );
  }

  const tr = job.tracking;
  const elapsed = tr ? (Date.now() - tr.startedAt) / 60000 : 0;
  const progress = tr ? Math.min(1, elapsed / tr.durationMin) : 0;
  const etaMin = tr ? Math.max(0, Math.ceil(tr.durationMin - elapsed)) : null;
  const arrived = tr && progress >= 1;
  const finished = ["done", "paid"].includes(job.status);
  const working = job.status === "in_progress";

  return (
    <div className="relative h-dvh w-full overflow-hidden bg-[#0A0A0A]">
      {tr && route ? (
        <div className="absolute inset-0">
          <TrackMap route={route} progress={progress} />
        </div>
      ) : (
        <div className="absolute inset-0 flex items-center justify-center">
          <p className="max-w-xs text-center text-sm text-slate-500">
            We&rsquo;ll activate live tracking here the moment Danny heads your way.
          </p>
        </div>
      )}

      {/* top brand pill */}
      <div className="absolute left-3 right-3 top-3 z-[500] flex justify-center">
        <div className="rounded-2xl border border-white/10 bg-[#0A0A0A]/90 px-4 py-2 backdrop-blur">
          <Brand />
        </div>
      </div>

      {/* bottom card */}
      <div className="absolute inset-x-0 bottom-0 z-[500] p-3">
        <div className="mx-auto max-w-md rounded-3xl border border-white/10 bg-charcoal/95 p-4 shadow-2xl backdrop-blur">
          <div className="flex items-center gap-3">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-brand text-xl font-bold">
              D
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-semibold">Danny · Bronco Plumbing</p>
              <p className="text-xs text-slate-500">Licensed & insured · Lic. M-40213</p>
            </div>
            <div className="text-right">
              {finished ? (
                <p className="font-display text-xl font-bold text-brand-bright">Done ✓</p>
              ) : working ? (
                <p className="font-display text-xl font-bold text-brand-bright">On the job</p>
              ) : arrived ? (
                <p className="font-display text-xl font-bold text-brand-bright">Arrived ✓</p>
              ) : tr ? (
                <>
                  <p className="font-display text-3xl font-bold leading-none text-white">
                    {etaMin} <span className="text-base text-slate-400">min</span>
                  </p>
                  <p className="text-[10px] uppercase tracking-wider text-slate-500">ETA</p>
                </>
              ) : (
                <p className="text-sm text-slate-500">Scheduled</p>
              )}
            </div>
          </div>

          <div className="mt-3 rounded-xl bg-white/5 px-3 py-2 text-sm text-silver">
            {job.service} · {job.customer.address}, {job.customer.city}
          </div>

          {/* progress ladder */}
          <div className="mt-3 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider">
            {["On the way", "Working", "Done"].map((label, i) => {
              const active =
                (i === 0 && tr && !working && !["done", "paid"].includes(job.status)) ||
                (i === 1 && job.status === "in_progress") ||
                (i === 2 && ["done", "paid"].includes(job.status));
              const done =
                (i === 0 && (working || ["done", "paid"].includes(job.status))) ||
                (i === 1 && ["done", "paid"].includes(job.status));
              return (
                <div key={label} className="flex flex-1 items-center gap-1.5">
                  <span
                    className={`h-2 w-2 shrink-0 rounded-full ${
                      active ? "animate-pulse bg-brand-bright" : done ? "bg-brand-bright" : "bg-white/15"
                    }`}
                  />
                  <span className={active ? "text-white" : done ? "text-brand-bright" : "text-slate-600"}>
                    {label}
                  </span>
                  {i < 2 && <span className="h-px flex-1 bg-white/10" />}
                </div>
              );
            })}
          </div>

          <a
            href="tel:+16825405053"
            className="mt-3 block w-full rounded-xl bg-white py-3 text-center text-sm font-bold text-black transition hover:bg-chrome"
          >
            Call Bronco Plumbing
          </a>
        </div>
      </div>
    </div>
  );
}
