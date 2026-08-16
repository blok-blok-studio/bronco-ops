"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";

// Fallback so the tiles render even if the roster fetch fails; replaced by
// the live crew list from GET /api/login as soon as it loads.
const DEFAULT_USERS = [
  ["colton", "Colton"],
  ["luke", "Luke"],
  ["chase", "Chase"],
];

function LoginForm() {
  const params = useSearchParams();
  const [users, setUsers] = useState(DEFAULT_USERS);
  const [username, setUsername] = useState("colton");

  useEffect(() => {
    fetch("/api/login")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.users?.length) setUsers(d.users.map((u) => [u.username, u.name]));
      })
      .catch(() => {});
  }, []);
  const [password, setPassword] = useState("");
  const [passcode, setPasscode] = useState("");
  const [needsSetup, setNeedsSetup] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    const res = await fetch("/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password, passcode: needsSetup ? passcode : undefined }),
    });
    if (res.ok) {
      const data = await res.json().catch(() => ({}));
      location.href = data.onboarded === false ? "/welcome" : params.get("from") || "/";
      return;
    }
    const data = await res.json().catch(() => ({}));
    if (data.needsSetup) {
      setNeedsSetup(true);
      setError(
        data.error ||
          (passcode
            ? "Check the crew passcode."
            : "First login: enter the crew passcode and pick your own password (8+ characters).")
      );
    } else if (res.status === 429) {
      setError("Too many tries. Wait 15 minutes.");
    } else {
      setError("Wrong login. Try again.");
    }
    setBusy(false);
  };

  const inputCls =
    "mt-2 w-full rounded-xl border border-white/10 bg-black/40 px-3 py-3 text-center text-base outline-none placeholder:text-slate-600 focus:border-brand/60";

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
      <p className="mt-1 text-sm text-slate-500">Crew sign-in</p>

      <div className="mt-5 flex gap-1.5 rounded-xl bg-white/5 p-1">
        {users.map(([u, label]) => (
          <button
            key={u}
            type="button"
            onClick={() => {
              setUsername(u);
              setNeedsSetup(false);
              setError("");
            }}
            className={`flex-1 rounded-lg px-2 py-2 text-sm font-bold transition ${
              username === u ? "bg-brand text-white" : "text-slate-400 hover:text-white"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <input
        type="password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        placeholder={needsSetup ? "Choose your password (8+ chars)" : "Your password"}
        autoFocus
        className={inputCls}
      />

      {needsSetup && (
        <input
          type="password"
          value={passcode}
          onChange={(e) => setPasscode(e.target.value)}
          placeholder="Crew passcode (first login only)"
          className={inputCls}
        />
      )}

      {error && <p className="mt-2 text-xs font-semibold text-brand-bright">{error}</p>}

      <button
        type="submit"
        disabled={!password || busy}
        className="mt-3 w-full rounded-xl bg-brand py-3 text-sm font-bold transition hover:bg-brand-bright disabled:opacity-40"
      >
        {busy ? "Checking…" : needsSetup ? "Set password & sign in" : "Sign in"}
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
