"use client";

import { useEffect, useState } from "react";
import Qr from "./Qr";

export const GOOGLE_REVIEW_URL =
  "https://www.google.com/maps/place/Bronco+Plumbing/@32.8531214,-97.3374583,17z/data=!4m8!3m7!1s0x3020f2d59becaeb:0xa9bfa0802d8cdb45!8m2!3d32.8531214!4d-97.3348834!9m1!1b1!16s%2Fg%2F11nhjhh_1h?entry=ttu&g_ep=EgoyMDI2MDcxMi4wIKXMDSoASAFQAw%3D%3D";

export default function ReviewQrPopup({ onClose }) {
  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(location.origin), []);
  return (
    <div
      className="fixed inset-0 z-[85] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-pop w-full max-w-xs rounded-3xl bg-white p-6 text-center text-black shadow-2xl"
      >
        <div className="flex items-center justify-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand font-display text-lg font-bold text-white">
            B
          </span>
          <p className="font-display text-lg font-bold uppercase tracking-wider">
            Bronco Plumbing
          </p>
        </div>
        <p className="mt-2 text-sm font-semibold text-slate-700">
          Scan to leave us a quick review
        </p>
        <div className="mt-3 flex justify-center">
          {origin && <Qr text={`${origin}/review`} size={240} />}
        </div>
        <div className="mt-3 flex justify-center gap-0.5 text-xl text-brand" aria-hidden>
          ★★★★★
        </div>
        <p className="mt-1 text-[10px] text-slate-500">
          Opens our review page: tips signup, then straight to Google stars
        </p>
        <button
          onClick={onClose}
          className="mt-4 w-full rounded-xl bg-brand py-2.5 text-sm font-bold text-white transition hover:bg-brand-bright"
        >
          Close
        </button>
      </div>
    </div>
  );
}
