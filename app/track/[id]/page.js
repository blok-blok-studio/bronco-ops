"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "next/navigation";
import dynamic from "next/dynamic";
import { useJob } from "@/lib/useJob";
import { SHOP, buildRoute, fetchRoadRoute, haversineM } from "@/lib/geo";

const TrackMap = dynamic(() => import("@/components/TrackMap"), { ssr: false });

const LIVE_FRESH_MS = 120000; // GPS pings older than 2 min = signal lost
const REROUTE_MOVE_M = 150; // re-route after this much real movement
const REROUTE_MAX_AGE_MS = 45000; // or at least every 45s (traffic changes)

// Live road route + ETA from the tech's real phone position, recomputed as
// he moves. No live-traffic feed (OSRM is open source), but constant
// re-routing from the real position means sitting in traffic freezes
// progress and the arrival estimate extends instead of counting down.
function useLiveRoute(live, dest) {
  const [road, setRoad] = useState(null);
  const lastRef = useRef({ origin: null, at: 0 });

  useEffect(() => {
    if (!live || !dest) return;
    const origin = [live.lat, live.lng];
    const { origin: prev, at } = lastRef.current;
    const moved = prev ? haversineM(prev, origin) : Infinity;
    const stale = Date.now() - at > REROUTE_MAX_AGE_MS;
    if (moved < REROUTE_MOVE_M && !stale) return;
    lastRef.current = { origin, at: Date.now() };
    let alive = true;
    fetchRoadRoute(origin, dest)
      .then((r) => alive && setRoad(r))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [live, dest]);

  return road;
}

// The drive from the shop to the customer, fetched once when the job's
// coordinates are known. Unlike useLiveRoute this does not re-run as the truck
// moves — it is the "before he sets off" view.
function useShopRoute(dest) {
  const [route, setRoute] = useState(null);
  const key = dest ? `${dest[0]},${dest[1]}` : null;

  useEffect(() => {
    if (!key) {
      setRoute(null);
      return;
    }
    let alive = true;
    fetchRoadRoute(SHOP, key.split(",").map(Number))
      .then((r) => alive && setRoute(r))
      .catch(() => {
        // Router unavailable. simRoute falls back to the synthetic path.
      });
    return () => {
      alive = false;
    };
  }, [key]);

  return route;
}

function Brand() {
  return (
    <div className="flex items-center gap-2">
      <img src="/bronco.png" alt="Bronco Plumbing" className="h-8 w-8 rounded-lg shrink-0 bg-white object-contain" />
      <div className="leading-none">
        <p className="chrome-text font-display text-base font-bold uppercase tracking-wider">Bronco Plumbing</p>
        <p className="text-[10px] text-slate-400">(682) 540-5053 · Blue Mound, TX</p>
      </div>
    </div>
  );
}

export default function TrackPage() {
  const { id } = useParams();
  const { job, loading } = useJob(id, 2500);
  const [, tick] = useState(0);

  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, []);

  // Shop-to-door road route, fetched once. Before the tech's phone starts
  // reporting there is no GPS to route from, and the page used to draw
  // buildRoute's axis-aligned grid — a dotted right angle across the map that
  // reads as a placeholder, because it is one. This draws the real roads for
  // that stretch too, and only falls back to the sketch if the router is down.
  const shopRoute = useShopRoute(job?.coords);
  const simRoute = useMemo(
    () => shopRoute?.coords || (job?.coords ? buildRoute(SHOP, job.coords) : null),
    [shopRoute, job?.coords]
  );

  // Real GPS from the assigned tech's phone, when fresh.
  const liveRaw = job?.liveLocation;
  const liveFresh = liveRaw && Date.now() - liveRaw.ts < LIVE_FRESH_MS;
  const live = liveFresh ? liveRaw : null;
  const liveStale = Boolean(liveRaw && !liveFresh && job?.enroute);
  const road = useLiveRoute(live, job?.coords);

  if (loading) return <div className="min-h-screen bg-[#0A0A0A]" />;

  if (!job) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <p className="text-slate-500">Tracking link not found.</p>
      </div>
    );
  }

  const tr = job.tracking;
  const elapsed = tr ? (Date.now() - tr.startedAt) / 60000 : 0;
  // markEnroute writes a flat 14-minute estimate, since the server has no idea
  // how far the house actually is. Once the road route is in we know the real
  // drive time, so both the countdown and the speed the truck moves along the
  // line come from that instead.
  const plannedMin = shopRoute ? shopRoute.durationSec / 60 : tr?.durationMin;
  const progress = tr && plannedMin ? Math.min(1, elapsed / plannedMin) : 0;

  // Live mode: ETA and distance come from the road route computed off the
  // real phone position. Fallback: the original timed simulation.
  const liveMode = Boolean(live && road);
  const etaMin = liveMode
    ? Math.max(1, Math.ceil(road.durationSec / 60))
    : tr && plannedMin
      ? Math.max(0, Math.ceil(plannedMin - elapsed))
      : null;
  const distanceMi = liveMode
    ? (road.distanceM / 1609.34).toFixed(1)
    : shopRoute
      ? (shopRoute.distanceM / 1609.34).toFixed(1)
      : null;
  const nearArrival = liveMode && road.distanceM < 120;
  const arrived = nearArrival || (!liveMode && tr && progress >= 1);
  const finished = ["done", "paid"].includes(job.status);
  const working = job.status === "in_progress";
  const mapRoute = liveMode ? road.coords : simRoute;

  return (
    <div className="relative h-dvh w-full overflow-hidden bg-[#0A0A0A]">
      {tr && mapRoute ? (
        <div className="absolute inset-0">
          <TrackMap
            route={mapRoute}
            position={live ? [live.lat, live.lng] : null}
            simProgress={progress}
            headingDeg={live?.heading ?? null}
          />
        </div>
      ) : (
        <div className="absolute inset-0 flex items-center justify-center">
          <p className="max-w-xs text-center text-sm text-slate-500">
            We&rsquo;ll activate live tracking here the moment your tech heads your way.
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
              {job.assignedName ? job.assignedName.charAt(0).toUpperCase() : "B"}
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-semibold">
                {job.assignedName ? `${job.assignedName} · ` : ""}Bronco Plumbing
              </p>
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
                  <p className="text-[10px] uppercase tracking-wider text-slate-500">
                    {liveMode
                      ? `ETA · ${distanceMi} mi · live GPS`
                      : distanceMi
                        ? `ETA · ${distanceMi} mi`
                        : "ETA"}
                  </p>
                </>
              ) : (
                <p className="text-sm text-slate-500">Scheduled</p>
              )}
            </div>
          </div>

          <div className="mt-3 rounded-xl bg-white/5 px-3 py-2 text-sm text-silver">
            {job.service} · {job.customer.address}, {job.customer.city}
          </div>

          {liveStale && (
            <p className="mt-2 rounded-lg bg-silver/10 px-3 py-1.5 text-xs text-silver">
              GPS signal lost for a moment. The arrival estimate resumes when the truck is back
              in coverage.
            </p>
          )}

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
