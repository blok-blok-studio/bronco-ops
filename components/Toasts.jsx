"use client";

import { useEffect, useRef, useState } from "react";

export default function Toasts() {
  const [items, setItems] = useState([]);
  const idRef = useRef(0);

  useEffect(() => {
    const onToast = (e) => {
      const id = ++idRef.current;
      setItems((cur) => [...cur.slice(-3), { id, ...e.detail }]);
      setTimeout(() => setItems((cur) => cur.filter((t) => t.id !== id)), 9000);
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
          className="animate-slide-up pointer-events-auto w-full max-w-sm rounded-2xl border border-white/10 bg-graphite/95 p-3 shadow-2xl shadow-black/60 backdrop-blur"
          onClick={() => setItems((cur) => cur.filter((x) => x.id !== t.id))}
        >
          {t.kind === "sms" ? (
            <>
              <div
                className={`mb-1 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider ${
                  t.failed ? "text-red-400" : t.optedOut ? "text-amber-400" : "text-brand-bright"
                }`}
              >
                <span
                  className={`inline-block h-1.5 w-1.5 rounded-full ${
                    t.failed ? "bg-red-400" : t.optedOut ? "bg-amber-400" : "bg-brand-bright"
                  }`}
                />
                {t.failed
                  ? "Text not delivered"
                  : t.optedOut
                    ? "Customer opted out — not sent"
                    : t.auto === false
                      ? "Text sent"
                      : "Auto-text sent"}{" "}
                · {t.to}
              </div>
              <p className="text-sm leading-snug text-chrome">{t.body}</p>
            </>
          ) : (
            <>
              <div className="mb-1 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-chrome">
                <span className="inline-block h-1.5 w-1.5 rounded-full bg-chrome" />
                Bronco Ops · Notification
              </div>
              <p className="text-sm leading-snug text-chrome">{t.body}</p>
            </>
          )}
        </div>
      ))}
    </div>
  );
}
