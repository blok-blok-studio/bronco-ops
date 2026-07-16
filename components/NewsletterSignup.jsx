"use client";

import { useState } from "react";
import { addNewsletterEmail } from "@/lib/actions";

export default function NewsletterSignup() {
  const [email, setEmail] = useState("");
  const [joined, setJoined] = useState(false);

  if (joined) {
    return (
      <p className="animate-pop py-1 text-center text-sm font-semibold text-brand-bright">
        You&rsquo;re on the list ✓ Watch for a welcome email. Every email has a one-tap
        unsubscribe, so leaving is as easy as joining.
      </p>
    );
  }

  return (
    <>
      <p className="text-sm font-semibold">Want us to keep an eye on your plumbing?</p>
      <p className="mb-2.5 text-xs text-slate-500">
        Freeze warnings before a hard front, water heater flush reminders & first dibs on the
        schedule.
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
          className="rounded-xl bg-brand px-4 py-2.5 text-sm font-bold text-white transition hover:bg-brand-bright disabled:opacity-40"
        >
          Count me in
        </button>
      </div>
      <p className="mt-2 text-[10px] leading-relaxed text-slate-600">
        Tapping the button means you&rsquo;re okay with Bronco Plumbing emailing you now and then.
        It&rsquo;s seasonal tips and scheduling heads-ups from Colton, never a flood of ads, and you
        can unsubscribe anytime with one tap at the bottom of any email.
      </p>
    </>
  );
}
