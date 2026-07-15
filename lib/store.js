"use client";

import { useEffect, useState } from "react";
import seed from "@/data/seed.json";

const KEY = "bronco-ops-v1";

export function loadState() {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    localStorage.removeItem(KEY);
  }
  const s = JSON.parse(JSON.stringify(seed));
  // Pre-set one job mid-route so the tracking page can be opened instantly.
  const enroute = s.jobs.find((j) => j.id === "bp-3307");
  if (enroute) {
    enroute.tracking = { startedAt: Date.now() - 6.5 * 60 * 1000, durationMin: 14 };
  }
  localStorage.setItem(KEY, JSON.stringify(s));
  return s;
}

function persist(s) {
  localStorage.setItem(KEY, JSON.stringify(s));
  window.dispatchEvent(new Event("bronco-store"));
}

export function update(fn) {
  const s = loadState();
  if (!s) return;
  fn(s);
  persist(s);
}

export function useStore() {
  const [state, setState] = useState(null);
  useEffect(() => {
    const sync = () => setState(loadState());
    sync();
    // "storage" fires in OTHER tabs; "bronco-store" covers this tab.
    window.addEventListener("storage", sync);
    window.addEventListener("bronco-store", sync);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener("bronco-store", sync);
    };
  }, []);
  return state;
}

export function resetDemo() {
  localStorage.removeItem(KEY);
  location.reload();
}
