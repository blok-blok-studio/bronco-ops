"use client";

import { use, useState } from "react";

// Landing page for the unsubscribe link in every email. One button, no
// login — the token in the URL is the authorization. Mail clients that
// support one-click never reach this page; it's the fallback for everyone
// else, and a GET here never unsubscribes anyone (scanners prefetch links).
export default function UnsubscribePage({ params }) {
  const { token } = use(params);
  const [state, setState] = useState("ready"); // ready | working | done | error

  const unsubscribe = async () => {
    setState("working");
    try {
      const res = await fetch(`/api/unsubscribe?token=${encodeURIComponent(token)}`, { method: "POST" });
      setState(res.ok ? "done" : "error");
    } catch {
      setState("error");
    }
  };

  return (
    <div className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center px-5 py-10 text-center">
      <img src="/bronco.png" alt="Bronco Plumbing" className="h-14 w-14 rounded-xl shrink-0 bg-white object-contain" />
      {state === "done" ? (
        <>
          <h1 className="mt-4 font-display text-3xl font-bold uppercase tracking-wide">You&rsquo;re unsubscribed ✓</h1>
          <p className="mt-2 text-sm text-slate-400">
            No more newsletter emails. If you ever need a plumber, we&rsquo;re still just a call away.
          </p>
        </>
      ) : (
        <>
          <h1 className="mt-4 font-display text-3xl font-bold uppercase tracking-wide">Leave the list?</h1>
          <p className="mt-2 text-sm text-slate-400">
            Tap below and you won&rsquo;t get another newsletter from Bronco Plumbing.
          </p>
          <button
            onClick={unsubscribe}
            disabled={state === "working"}
            className="mt-6 w-full rounded-2xl bg-white py-4 text-base font-bold text-black transition hover:bg-chrome disabled:opacity-50"
          >
            {state === "working" ? "One sec…" : "Unsubscribe me"}
          </button>
          {state === "error" && (
            <p className="mt-3 text-xs text-red-400">That didn&rsquo;t go through — try again in a moment.</p>
          )}
        </>
      )}
    </div>
  );
}
