"use client";

// Customer-page hook: polls a single job (public, the job id is the
// capability). Returns { job, financingEnabled, loading, missing }.

import { useEffect, useState } from "react";

export function useJob(id, pollMs = 8000) {
  const [data, setData] = useState({ job: null, financingEnabled: true, loading: true, missing: false });

  useEffect(() => {
    if (!id) return;
    let alive = true;
    const load = async () => {
      try {
        const res = await fetch(`/api/job/${encodeURIComponent(id)}`, { cache: "no-store" });
        if (!alive) return;
        if (res.status === 404) {
          setData((d) => ({ ...d, job: null, loading: false, missing: true }));
          return;
        }
        if (!res.ok) return;
        const out = await res.json();
        setData({ job: out.job, financingEnabled: out.financingEnabled, loading: false, missing: false });
      } catch {
        // keep last good data
      }
    };
    const tick = () => {
      if (document.hidden) return;
      load();
    };
    load();
    const t = setInterval(tick, pollMs);
    const onRefresh = () => load();
    const onVisible = () => !document.hidden && load();
    window.addEventListener("bronco-refresh", onRefresh);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      alive = false;
      clearInterval(t);
      window.removeEventListener("bronco-refresh", onRefresh);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [id, pollMs]);

  return data;
}
