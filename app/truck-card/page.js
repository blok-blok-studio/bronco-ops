"use client";

import { useEffect, useState } from "react";
import Qr from "@/components/Qr";

export default function TruckCardPage() {
  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(location.origin), []);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-5 p-6 print:bg-white">
      <div className="no-print text-center">
        <p className="font-display text-2xl font-bold uppercase tracking-wide">Truck card</p>
        <p className="text-sm text-zinc-500">
          Sticker-style card for the truck, invoices & door hangers.
        </p>
        <button
          onClick={() => window.print()}
          className="mt-3 rounded-lg bg-red-600 px-4 py-2 text-sm font-bold transition hover:bg-red-500"
        >
          Print
        </button>
      </div>

      {/* the card */}
      <div className="w-[340px] rounded-3xl bg-white p-6 text-center text-black shadow-2xl">
        <div className="flex items-center justify-center gap-2">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-red-600 font-display text-xl font-bold text-white">
            B
          </span>
          <p className="font-display text-2xl font-bold uppercase tracking-wider">
            Bronco Plumbing
          </p>
        </div>
        <p className="mt-3 font-display text-3xl font-bold uppercase leading-none">
          How&rsquo;d we do?
        </p>
        <p className="mt-1 text-sm text-zinc-600">Scan to leave us a quick review</p>
        <div className="mt-4 flex justify-center">
          {origin && <Qr text={`${origin}/review`} size={190} />}
        </div>
        <div className="mt-4 flex justify-center gap-0.5 text-xl text-amber-400" aria-hidden>
          ★★★★★
        </div>
        <p className="mt-3 border-t border-zinc-200 pt-3 text-xs font-semibold text-zinc-700">
          (682) 540-5053 · Blue Mound, TX
        </p>
        <p className="text-[10px] text-zinc-500">Repairs · Water Heaters · Drains · Slab Leaks · Gas Lines</p>
      </div>
    </div>
  );
}
