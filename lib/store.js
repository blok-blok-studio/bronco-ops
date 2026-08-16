"use client";

// Crew-side store: polls the shared database via /api/state so every device
// (Colton's phone, Luke's phone, the laptop) sees the same board. Mutations
// go through lib/actions.js -> /api/actions and trigger an immediate refresh.

import { useEffect, useState } from "react";
import { setTechRoster } from "@/lib/actions";

const LEGACY_KEY = "bronco-ops-v1";
const POLL_MS = 8000;

let migrationTried = false;

// One-time: if this browser still has pre-database jobs in localStorage,
// push them into the shared database so nothing Colton typed is lost.
async function migrateLegacy() {
  if (migrationTried) return;
  migrationTried = true;
  try {
    const raw = localStorage.getItem(LEGACY_KEY);
    if (!raw) return;
    const blob = JSON.parse(raw);
    if (!blob?.jobs?.length) {
      localStorage.removeItem(LEGACY_KEY);
      return;
    }
    const res = await fetch("/api/actions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "importLegacy", args: { blob } }),
    });
    if (res.ok) {
      localStorage.removeItem(LEGACY_KEY);
      window.dispatchEvent(new Event("bronco-refresh"));
    }
  } catch {
    // leave the local copy in place; we'll retry next session
    migrationTried = false;
  }
}

export function useStore() {
  const [state, setState] = useState(null);

  useEffect(() => {
    let alive = true;
    let rev = null;
    const load = async (force = false) => {
      // Hidden tabs don't poll: an overnight tab costs zero DB operations.
      if (document.hidden && !force) return;
      try {
        const url = rev !== null && !force ? `/api/state?rev=${encodeURIComponent(rev)}` : "/api/state";
        const res = await fetch(url, { cache: "no-store" });
        if (res.status === 401) {
          location.href = "/login?from=" + encodeURIComponent(location.pathname);
          return;
        }
        if (!res.ok) return;
        const data = await res.json();
        if (!alive) return;
        if (data.unchanged) {
          rev = data.rev;
          return;
        }
        rev = data.rev ?? rev;
        setTechRoster(data.techs);
        setState(data);
      } catch {
        // transient network problem: keep the last good state
      }
    };
    load(true).then(migrateLegacy);
    const t = setInterval(() => load(), POLL_MS);
    const onRefresh = () => load(true);
    const onVisible = () => !document.hidden && load();
    window.addEventListener("bronco-refresh", onRefresh);
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      alive = false;
      clearInterval(t);
      window.removeEventListener("bronco-refresh", onRefresh);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, []);

  return state;
}
