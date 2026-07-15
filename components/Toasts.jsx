"use client";

import { useEffect, useRef, useState } from "react";

export default function Toasts() {
  const [items, setItems] = useState([]);
  const idRef = useRef(0);

  useEffect(() => {
    const onToast = (e) => {
      const id = ++idRef.current;
      setItems((cur) => [...cur.slice(-3), { id, ...e.detail }]);
      setTimeout(() => setItems((cur) => cur.filter((t) => t.id !== id)), 6000);
    };
    window.addEventListener("bronco-toast", onToast);
    return () => window.removeEventListener("bronco-toast", onToast);
  }, []);

  if (!items.length) return null;

  return (
    <div className="pointer-events-none fixed inset-x-0 top-2 z-[90] flex flex-col items-center gap-2 px-3">
      {items.map((t) => (
        <div
          key={t.id}
          className="animate-slide-up pointer-events-auto w-full max-w-sm rounded-2xl border border-white/10 bg-zinc-900/95 p-3 shadow-2xl shadow-black/60 backdrop-blur"
          onClick={() => setItems((cur) => cur.filter((x) => x.id !== t.id))}
        >
          {t.kind === "sms" ? (
            <>
              <div className="mb-1 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
                <span className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-400" />
                Auto-text sent · {t.to}
              </div>
              <p className="text-sm leading-snug text-zinc-100">{t.body}</p>
            </>
          ) : (
            <>
              <div className="mb-1 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-red-400">
                <span className="inline-block h-1.5 w-1.5 rounded-full bg-red-500" />
                Bronco Ops · Notification
              </div>
              <p className="text-sm leading-snug text-zinc-100">{t.body}</p>
            </>
          )}
        </div>
      ))}
    </div>
  );
}
