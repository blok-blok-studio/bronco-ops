"use client";

import { useState } from "react";
import { addNewsletterEmail } from "@/lib/actions";

export default function ReviewPage() {
  const [email, setEmail] = useState("");
  const [joined, setJoined] = useState(false);

  return (
    <div className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center px-5 py-10 text-center">
      <span className="flex h-14 w-14 items-center justify-center rounded-xl bg-brand font-display text-3xl font-bold">
        B
      </span>
      <h1 className="mt-4 font-display text-4xl font-bold uppercase tracking-wide">
        Thanks for choosing Bronco!
      </h1>
      <p className="mt-2 text-sm text-slate-400">
        Colton & Danny appreciate your business. Folks like you keep this two-man shop running.
      </p>

      {/* newsletter capture */}
      <div className="mt-6 w-full rounded-2xl border border-white/10 bg-graphite p-4">
        {joined ? (
          <p className="animate-pop py-1 text-sm font-semibold text-brand-bright">
            You&rsquo;re on the list ✓. Seasonal tips & priority scheduling, no spam.
          </p>
        ) : (
          <>
            <p className="text-sm font-semibold">Get seasonal maintenance tips</p>
            <p className="mb-2.5 text-xs text-slate-500">
              Freeze warnings, water heater flush reminders & priority scheduling.
            </p>
            <div className="flex gap-2">
              <input
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                type="email"
                placeholder="you@email.com"
                className="min-w-0 flex-1 rounded-xl border border-white/10 bg-black/40 px-3 py-2.5 text-sm outline-none placeholder:text-slate-600 focus:border-brand/60"
              />
              <button
                disabled={!/.+@.+\..+/.test(email)}
                onClick={() => {
                  addNewsletterEmail(email.trim().toLowerCase());
                  setJoined(true);
                }}
                className="rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-black transition hover:bg-chrome disabled:opacity-40"
              >
                Join
              </button>
            </div>
          </>
        )}
      </div>

      {/* google review */}
      <div className="mt-6 w-full">
        <div className="mb-3 flex justify-center gap-1 text-4xl" aria-hidden>
          {[...Array(5)].map((_, i) => (
            <span key={i} className="text-brand-bright" style={{ textShadow: "0 0 18px rgba(33,150,243,.45)" }}>
              ★
            </span>
          ))}
        </div>
        <a
          href="https://www.google.com/maps/search/Bronco+Plumbing+Blue+Mound+TX"
          target="_blank"
          className="block w-full rounded-2xl bg-white py-4 text-base font-bold text-black transition hover:bg-chrome"
        >
          Leave us a Google review
        </a>
        <p className="mt-2 text-[11px] text-slate-600">Takes about 30 seconds and it means the world.</p>
      </div>

      <p className="mt-8 text-xs text-slate-600">
        Bronco Plumbing · (682) 540-5053 · Blue Mound, TX
      </p>
    </div>
  );
}
