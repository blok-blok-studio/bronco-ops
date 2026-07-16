"use client";

import { useEffect, useState } from "react";
import { useStore } from "@/lib/store";
import { completeOnboarding } from "@/lib/actions";

// Role-tailored first-login walkthrough. Shown after a user sets their
// password; finishing it flips User.onboarded so it never nags again.

const STEPS = {
  owner: [
    {
      icon: "🗂",
      title: "Your board runs the business",
      body: "Every lead lands here: calls you type up with + New job, and requests from the online booking page. Drag cards between columns, tap one for quotes, contracts, invoices and the text thread.",
    },
    {
      icon: "🗓",
      title: "Calendar & Reports, one tap away",
      body: "Switch views at the top. Drag a job onto an arrival window and the customer gets the confirmation text automatically. Reports shows revenue, margins and which lead source actually earns.",
    },
    {
      icon: "✍️",
      title: "Quote it, paper it, get paid",
      body: "Build a quote on the job and text it. Big job? Generate the service agreement, tweak the details, send. One signature approves the price, books the window and creates the deposit invoice.",
    },
    {
      icon: "⭐",
      title: "Reviews & the list",
      body: "Every paid job texts the review link automatically, and the ★ Review QR button in the header pops a scannable code for the driveway ask. Emails collected there build your repeat-business list.",
    },
  ],
  tech: [
    {
      icon: "📋",
      title: "Your day, in run order",
      body: "Tap your name in the header to see your stops for the day, in the order Colton set. It updates live when the schedule changes, no call needed.",
    },
    {
      icon: "🛻",
      title: "One tap: On my way",
      body: "It texts the customer a live tracking link and starts sharing this phone's GPS so they watch the truck coming. Allow location when the phone asks, that's what drives the map.",
    },
    {
      icon: "📄",
      title: "Paperwork on the porch",
      body: "Generate the service agreement right from the job, check the details, text it. The customer signs on their phone before you pick up a wrench.",
    },
    {
      icon: "✅",
      title: "Close it out clean",
      body: "Job done: photo of the work plus the customer's signature, right on your phone. Colton gets notified and the invoice is ready to send.",
    },
  ],
  admin: [
    {
      icon: "⚙️",
      title: "Integrations live in Settings",
      body: "Twilio number and AI answering, ElevenLabs voice, Stripe payouts and financing. The gear icon in the header. Every switch drives real app behavior.",
    },
    {
      icon: "🧾",
      title: "Audit trail is on",
      body: "Every crew action writes who did what, to which job, server-timestamped. Signed quotes and agreements carry typed-name signatures with timestamps for the paper trail.",
    },
    {
      icon: "📈",
      title: "Reports & the funnel",
      body: "Lead-to-booked and booked-to-paid rates, revenue by source, gross margin off materials costs, newsletter growth. All live from the board.",
    },
    {
      icon: "🚀",
      title: "The roadmap",
      body: "PRODUCTION.md in the repo tracks what's real and what's next: Stripe live checkout, Twilio calls and texts, the AI receptionist. SECURITY.md has the security posture.",
    },
  ],
};

const ROLE_INTRO = {
  owner: "This is your command center. Four things to know:",
  tech: "Your whole day fits in one screen. Four things to know:",
  admin: "You keep the machine running. Four things to know:",
};

export default function WelcomePage() {
  const state = useStore();
  const [i, setI] = useState(0);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    if (state?.user?.onboarded) location.href = "/";
  }, [state?.user?.onboarded]);

  if (!state?.user) return <div className="min-h-screen bg-[#0A0A0A]" />;
  const role = state.user.role || "tech";
  const steps = STEPS[role] || STEPS.tech;
  const step = steps[i];
  const last = i === steps.length - 1;

  const finish = async () => {
    setLeaving(true);
    await completeOnboarding();
    location.href = "/";
  };

  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-sm text-center">
        <img
          src="/bronco.png"
          alt="Bronco Plumbing"
          className="mx-auto h-16 w-16 rounded-2xl bg-white object-contain"
        />
        <h1 className="mt-3 font-display text-3xl font-bold">
          Welcome, {state.user.name}!
        </h1>
        <p className="mt-1 text-sm text-slate-500">{ROLE_INTRO[role] || ROLE_INTRO.tech}</p>

        <div className="animate-pop mt-5 rounded-2xl border border-white/10 bg-graphite p-6" key={i}>
          <p className="text-4xl">{step.icon}</p>
          <p className="mt-2 font-display text-xl font-bold">{step.title}</p>
          <p className="mt-2 text-sm leading-relaxed text-silver">{step.body}</p>
        </div>

        <div className="mt-4 flex justify-center gap-1.5">
          {steps.map((_, k) => (
            <button
              key={k}
              onClick={() => setI(k)}
              aria-label={`Step ${k + 1}`}
              className={`h-2 rounded-full transition-all ${k === i ? "w-6 bg-brand" : "w-2 bg-white/15"}`}
            />
          ))}
        </div>

        <button
          onClick={() => (last ? finish() : setI(i + 1))}
          disabled={leaving}
          className="mt-5 w-full rounded-xl bg-brand py-3.5 text-base font-bold transition hover:bg-brand-bright disabled:opacity-40"
        >
          {leaving ? "Opening the board…" : last ? "Let's go →" : "Next"}
        </button>
        {!last && (
          <button onClick={finish} className="mt-2 text-xs font-semibold text-slate-500 hover:text-white">
            Skip the tour
          </button>
        )}
      </div>
    </div>
  );
}
