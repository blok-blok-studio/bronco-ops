"use client";

import NewsletterSignup from "@/components/NewsletterSignup";
import { GOOGLE_REVIEW_URL } from "@/components/ReviewQrPopup";

export default function ReviewPage() {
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
      <div className="mt-6 w-full rounded-2xl border border-white/10 bg-graphite p-4 text-left">
        <NewsletterSignup />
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
          href={GOOGLE_REVIEW_URL}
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
