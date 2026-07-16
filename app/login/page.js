"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";

function LoginForm() {
  const params = useSearchParams();
  const [passcode, setPasscode] = useState("");
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(false);
    const res = await fetch("/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ passcode }),
    });
    if (res.ok) {
      location.href = params.get("from") || "/";
    } else {
      setError(true);
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="w-full max-w-xs text-center">
      <img
        src="/bronco.png"
        alt="Bronco Plumbing"
        className="mx-auto h-20 w-20 rounded-2xl bg-white object-contain"
      />
      <h1 className="chrome-text mt-4 font-display text-3xl font-bold uppercase tracking-wider">
        Bronco Ops
      </h1>
      <p className="mt-1 text-sm text-slate-500">Crew access only</p>
      <input
        type="password"
        value={passcode}
        onChange={(e) => setPasscode(e.target.value)}
        placeholder="Crew passcode"
        autoFocus
        className="mt-5 w-full rounded-xl border border-white/10 bg-black/40 px-3 py-3 text-center text-base outline-none placeholder:text-slate-600 focus:border-brand/60"
      />
      {error && (
        <p className="mt-2 text-xs font-semibold text-brand-bright">
          Wrong passcode. Ask Colton or Chase.
        </p>
      )}
      <button
        type="submit"
        disabled={!passcode || busy}
        className="mt-3 w-full rounded-xl bg-brand py-3 text-sm font-bold transition hover:bg-brand-bright disabled:opacity-40"
      >
        {busy ? "Checking…" : "Open the board"}
      </button>
      <p className="mt-4 text-[10px] text-slate-600">
        Customers don&rsquo;t need this. Quote, payment, tracking and review links stay open.
      </p>
    </form>
  );
}

export default function LoginPage() {
  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <Suspense>
        <LoginForm />
      </Suspense>
    </div>
  );
}
