"use client";

// Holding a card as security, before the work starts.
//
// The problem this solves is the customer who lets the job get done and then
// has no way to pay. The tech takes the card up front, the customer authorises
// it in writing, and nothing is charged until the work is finished.
//
// Two things make that legitimate rather than a stored card nobody agreed to:
// the customer enters it themselves into Stripe's own iframe (so the number
// never reaches Bronco), and they type their name against a plain sentence
// saying what will be charged and when. An off-session charge needs that
// permission on record, and the job carries it.

import { useRef, useState } from "react";
import { loadStripe } from "@stripe/stripe-js";
import { Elements, PaymentElement, useElements, useStripe } from "@stripe/react-stripe-js";
import { chargeCardOnFile, fmtMoney, removeCardOnFile, saveCardOnFile } from "@/lib/actions";

const stripeCache = new Map();
function stripeFor(key) {
  if (!stripeCache.has(key)) stripeCache.set(key, loadStripe(key));
  return stripeCache.get(key);
}

function authorizationText(amount) {
  return amount > 0
    ? `I authorize Bronco Plumbing to charge this card up to ${fmtMoney(amount)} for this job once the work is complete.`
    : "I authorize Bronco Plumbing to charge this card for the agreed price of this job once the work is complete.";
}

function SetupForm({ job, amount, onDone }) {
  const stripe = useStripe();
  const elements = useElements();
  const [name, setName] = useState(job.customer.name || "");
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (!stripe || !elements || busy) return;
    setBusy(true);
    setError("");
    // confirmSetup stores the card against the customer at Stripe. No money
    // moves here, which is the whole point of using a SetupIntent.
    const { error: err, setupIntent } = await stripe.confirmSetup({
      elements,
      redirect: "if_required",
    });
    if (err || !setupIntent?.payment_method) {
      setError(err?.message || "That card could not be saved.");
      setBusy(false);
      return;
    }
    await saveCardOnFile(job.id, setupIntent.payment_method, name.trim());
    onDone();
  };

  return (
    <form onSubmit={submit}>
      <PaymentElement options={{ layout: "tabs" }} onReady={() => setReady(true)} />

      <label className="mt-3 flex items-start gap-2 rounded-lg bg-white/5 p-2.5">
        <input
          type="checkbox"
          checked={agree}
          onChange={(e) => setAgree(e.target.checked)}
          className="mt-0.5 h-4 w-4 shrink-0 accent-brand"
        />
        <span className="text-[11px] leading-relaxed text-slate-300">{authorizationText(amount)}</span>
      </label>

      <input
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="Type your full name to authorize"
        className="mt-2 w-full rounded-lg border border-white/10 bg-black/40 px-2.5 py-2 text-sm outline-none placeholder:text-slate-600 focus:border-brand/60"
      />

      {error && <p className="mt-2 rounded-lg bg-red-500/10 p-2 text-xs text-red-300">{error}</p>}

      <button
        type="submit"
        disabled={!stripe || !ready || busy || !agree || name.trim().length < 3}
        className="mt-3 w-full rounded-xl bg-brand py-3 text-sm font-bold text-white transition hover:bg-brand-bright disabled:opacity-40"
      >
        {busy ? "Holding the card…" : "Hold this card ✓"}
      </button>
      <p className="mt-1.5 text-center text-[10px] text-slate-600">
        Nothing is charged now. Bronco never sees the card number.
      </p>
    </form>
  );
}

function SetupSheet({ job, amount, setup, onClose }) {
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/85 backdrop-blur-sm sm:items-center">
      <div className="animate-slide-up safe-bottom max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-2xl border border-white/10 bg-charcoal p-5 sm:rounded-2xl sm:pb-5">
        <div className="mb-1 flex items-start justify-between gap-2">
          <h3 className="font-display text-xl font-bold">Card on file</h3>
          <button onClick={onClose} className="text-sm text-slate-500 hover:text-white">
            Close
          </button>
        </div>
        <p className="mb-4 text-xs leading-relaxed text-slate-400">
          Hand the phone to {job.customer.name.split(" ")[0]}. This holds their card against the
          job so it can be charged when the work is done. Nothing is charged now.
        </p>
        <Elements
          stripe={stripeFor(setup.publishableKey)}
          options={{
            clientSecret: setup.clientSecret,
            appearance: { theme: "night", variables: { colorPrimary: "#2196f3" } },
          }}
        >
          <SetupForm job={job} amount={amount} onDone={onClose} />
        </Elements>
      </div>
    </div>
  );
}

export default function CardOnFile({ job, amount = 0 }) {
  const [setup, setSetup] = useState(null);
  const [status, setStatus] = useState("idle");
  const [error, setError] = useState("");
  const [confirmRemove, setConfirmRemove] = useState(false);
  const busy = useRef(false);
  const card = job.cardOnFile;

  const open = async () => {
    if (busy.current) return;
    busy.current = true;
    setStatus("loading");
    setError("");
    try {
      const res = await fetch(`/api/stripe/card-on-file/${encodeURIComponent(job.id)}`, {
        method: "POST",
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok || (!body.clientSecret && !body.alreadyOnFile)) {
        setError(body.error || "Stripe could not start the card setup.");
        setStatus("idle");
      } else if (body.alreadyOnFile) {
        setStatus("idle");
      } else {
        setSetup(body);
        setStatus("open");
      }
    } catch {
      setError("No connection. Try again.");
      setStatus("idle");
    }
    busy.current = false;
  };

  if (card?.last4) {
    return (
      <div className="rounded-xl border border-white/10 bg-graphite p-3">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
          Card on file
        </p>
        <p className="mt-1 text-sm font-semibold text-white">
          {card.brand ? card.brand.toUpperCase() : "Card"} ending {card.last4}
          {card.expMonth && card.expYear ? (
            <span className="ml-2 text-xs font-normal text-slate-500">
              exp {String(card.expMonth).padStart(2, "0")}/{String(card.expYear).slice(-2)}
            </span>
          ) : null}
        </p>
        {card.authorizedBy && (
          <p className="mt-0.5 text-[11px] text-slate-500">
            Authorized by {card.authorizedBy}
            {card.authorizedAt ? ` · ${card.authorizedAt}` : ""}
          </p>
        )}
        {card.chargedAt ? (
          <p className="mt-2 text-xs font-semibold text-brand-bright">Charged ✓</p>
        ) : (
          <button
            onClick={() => chargeCardOnFile(job.id)}
            disabled={amount <= 0}
            className="mt-2 w-full rounded-xl bg-brand py-2.5 text-sm font-bold text-white transition hover:bg-brand-bright disabled:opacity-40"
          >
            Charge this card{amount > 0 ? ` · ${fmtMoney(amount)}` : ""}
          </button>
        )}
        {confirmRemove ? (
          <div className="mt-2 flex gap-2">
            <button
              onClick={() => {
                removeCardOnFile(job.id);
                setConfirmRemove(false);
              }}
              className="flex-1 rounded-lg bg-red-600 py-2 text-[11px] font-bold text-white hover:bg-red-500"
            >
              Yes, release the card
            </button>
            <button
              onClick={() => setConfirmRemove(false)}
              className="flex-1 rounded-lg bg-white/10 py-2 text-[11px] font-semibold hover:bg-white/20"
            >
              Cancel
            </button>
          </div>
        ) : (
          <button
            onClick={() => setConfirmRemove(true)}
            className="mt-1.5 w-full rounded-lg py-1.5 text-[11px] font-semibold text-slate-500 hover:text-slate-300"
          >
            Release the card
          </button>
        )}
      </div>
    );
  }

  return (
    <>
      <button
        onClick={open}
        disabled={status === "loading"}
        className="w-full rounded-xl border border-white/15 py-2.5 text-sm font-bold text-silver transition hover:border-white/30 hover:text-white"
      >
        {status === "loading" ? "Opening…" : "🔒 Hold a card before we start"}
      </button>
      {error && <p className="mt-1.5 text-center text-[11px] text-red-300">{error}</p>}
      {status === "open" && setup && (
        <SetupSheet job={job} amount={amount} setup={setup} onClose={() => setStatus("idle")} />
      )}
    </>
  );
}
