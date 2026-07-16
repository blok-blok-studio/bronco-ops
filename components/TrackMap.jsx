"use client";

import { useEffect, useRef } from "react";
import "leaflet/dist/leaflet.css";
import { pointAt } from "@/lib/geo";

const TRUCK_HTML = `
<div class="truck-marker" style="width:40px;height:40px;border-radius:9999px;background:#1E88E5;border:3px solid #fff;display:flex;align-items:center;justify-content:center;">
  <svg width="20" height="20" viewBox="0 0 24 24" fill="#fff"><path d="M3 5h11v4h3.5L21 12.5V17h-2.05a2.75 2.75 0 0 1-5.4 0h-3.1a2.75 2.75 0 0 1-5.4 0H3V5zm13.3 5.5V12h2.86l-1.36-1.5h-1.5zM7.75 15.75a1.25 1.25 0 1 0 0 2.5 1.25 1.25 0 0 0 0-2.5zm8.5 0a1.25 1.25 0 1 0 0 2.5 1.25 1.25 0 0 0 0-2.5z"/></svg>
</div>`;

const HOME_HTML = `
<div style="width:34px;height:34px;border-radius:9999px;background:#161616;border:2px solid #C4C8CC;display:flex;align-items:center;justify-content:center;">
  <svg width="16" height="16" viewBox="0 0 24 24" fill="#C4C8CC"><path d="M12 3l9 8h-3v9h-5v-6H11v6H6v-9H3l9-8z"/></svg>
</div>`;

export default function TrackMap({ route, progress }) {
  const mapEl = useRef(null);
  const mapRef = useRef(null);
  const truckRef = useRef(null);
  const progressRef = useRef(progress);
  progressRef.current = progress;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const L = (await import("leaflet")).default;
      if (cancelled || mapRef.current || !mapEl.current) return;
      const map = L.map(mapEl.current, { zoomControl: false, attributionControl: false });
      mapRef.current = map;
      L.tileLayer("https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png", {
        maxZoom: 19,
        subdomains: "abcd",
      }).addTo(map);
      const line = L.polyline(route, {
        color: "#2196F3",
        weight: 4,
        opacity: 0.9,
        dashArray: "1 10",
        lineCap: "round",
      }).addTo(map);
      map.fitBounds(line.getBounds(), { padding: [50, 50] });
      L.marker(route[route.length - 1], {
        icon: L.divIcon({ className: "", html: HOME_HTML, iconSize: [34, 34], iconAnchor: [17, 17] }),
      }).addTo(map);
      truckRef.current = L.marker(pointAt(route, progressRef.current), {
        icon: L.divIcon({ className: "", html: TRUCK_HTML, iconSize: [40, 40], iconAnchor: [20, 20] }),
      }).addTo(map);
    })();
    return () => {
      cancelled = true;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        truckRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (truckRef.current) truckRef.current.setLatLng(pointAt(route, progress));
  }, [progress, route]);

  return <div ref={mapEl} className="h-full w-full" />;
}
