"use client";

import { useEffect, useState } from "react";

export default function Qr({ text, size = 220, dark = "#0A0A0A", light = "#ffffff" }) {
  const [url, setUrl] = useState(null);

  useEffect(() => {
    let alive = true;
    import("qrcode")
      .then((m) => (m.default || m).toDataURL(text, { width: size * 2, margin: 1, color: { dark, light } }))
      .then((u) => alive && setUrl(u))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [text, size, dark, light]);

  if (!url) {
    return <div style={{ width: size, height: size }} className="animate-pulse rounded-xl bg-white/10" />;
  }
  return (
    <img src={url} alt={`QR code linking to ${text}`} width={size} height={size} className="rounded-xl" />
  );
}
