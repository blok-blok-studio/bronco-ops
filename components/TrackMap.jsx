"use client";

import { useEffect, useRef } from "react";
import "leaflet/dist/leaflet.css";
import { bearingDeg, pointAt, snapToRoute } from "@/lib/geo";

// Direction arrow (navigation chevron) rotated to the direction of travel so
// the icon drives along the road instead of pointing a fixed way.
const arrowHtml = (deg) => `
<div class="truck-marker" style="width:44px;height:44px;border-radius:9999px;background:#1E88E5;border:3px solid #fff;display:flex;align-items:center;justify-content:center;">
  <svg width="24" height="24" viewBox="0 0 24 24" fill="#fff" style="transform:rotate(${deg}deg);transition:transform 0.8s ease;"><path d="M12 3l6 16-6-4-6 4z"/></svg>
</div>`;

const HOME_HTML = `
<div style="width:34px;height:34px;border-radius:9999px;background:#161616;border:2px solid #C4C8CC;display:flex;align-items:center;justify-content:center;">
  <svg width="16" height="16" viewBox="0 0 24 24" fill="#C4C8CC"><path d="M12 3l9 8h-3v9h-5v-6H11v6H6v-9H3l9-8z"/></svg>
</div>`;

// Props:
// - route: [[lat,lng]...] road polyline to draw (re-drawn when it changes)
// - position: [lat,lng] live GPS position, or null to simulate along the
//   route with simProgress (0..1)
// - headingDeg: rotation for the arrow; null derives it from the road ahead
export default function TrackMap({ route, position = null, simProgress = 0, headingDeg = null }) {
  const mapEl = useRef(null);
  const mapRef = useRef(null);
  const truckRef = useRef(null);
  const lineRef = useRef(null);
  const homeRef = useRef(null);
  const leafletRef = useRef(null);
  const fittedRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const L = (await import("leaflet")).default;
      if (cancelled || mapRef.current || !mapEl.current) return;
      leafletRef.current = L;
      const map = L.map(mapEl.current, { zoomControl: false, attributionControl: true });
      mapRef.current = map;
      // Esri's Dark Gray Canvas. CARTO's keyless tiles now come back stamped
      // "API KEY REQUIRED" diagonally across every tile, which the customer
      // sees on the tracking page. Esri serves these without a key and without
      // a watermark; their terms want the credit, hence attributionControl.
      //
      // Base and labels are separate services, so the route line is drawn
      // between them and street names stay readable on top of it.
      const esri = (service) =>
        `https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/${service}/MapServer/tile/{z}/{y}/{x}`;
      // Dark Gray Canvas is only published to z16; maxNativeZoom lets Leaflet
      // upscale past that instead of dropping to blank tiles when the customer
      // pinches in on the house.
      L.tileLayer(esri("World_Dark_Gray_Base"), {
        maxZoom: 19,
        maxNativeZoom: 16,
        attribution: "Esri",
      }).addTo(map);
      L.tileLayer(esri("World_Dark_Gray_Reference"), {
        maxZoom: 19,
        maxNativeZoom: 16,
        pane: "shadowPane",
      }).addTo(map);
      // Bottom-right is under the ETA card on a phone, which would hide the
      // credit entirely. Top-right is the one free corner.
      map.attributionControl.setPosition("topright").setPrefix("");
      map.setView((route && route[0]) || [32.854, -97.339], 12);
      // trigger the route/marker effects now that leaflet exists
      map.whenReady(() => map.fire("bronco-ready"));
    })();
    return () => {
      cancelled = true;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        truckRef.current = null;
        lineRef.current = null;
        homeRef.current = null;
        fittedRef.current = false;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Redraw the road line whenever the route changes (live re-routing).
  useEffect(() => {
    const draw = () => {
      const L = leafletRef.current;
      const map = mapRef.current;
      if (!L || !map || !route?.length) return false;
      if (lineRef.current) lineRef.current.remove();
      if (homeRef.current) homeRef.current.remove();
      lineRef.current = L.polyline(route, {
        color: "#2196F3",
        weight: 4,
        opacity: 0.9,
        dashArray: "1 10",
        lineCap: "round",
      }).addTo(map);
      homeRef.current = L.marker(route[route.length - 1], {
        icon: L.divIcon({ className: "", html: HOME_HTML, iconSize: [34, 34], iconAnchor: [17, 17] }),
      }).addTo(map);
      if (!fittedRef.current) {
        map.fitBounds(lineRef.current.getBounds(), { padding: [50, 50] });
        fittedRef.current = true;
      }
      return true;
    };
    if (!draw()) {
      const t = setInterval(() => draw() && clearInterval(t), 250);
      return () => clearInterval(t);
    }
  }, [route]);

  // Move + rotate the arrow.
  useEffect(() => {
    const move = () => {
      const L = leafletRef.current;
      const map = mapRef.current;
      if (!L || !map || !route?.length || !lineRef.current) return false;
      const raw = position || pointAt(route, simProgress);
      const snapped = snapToRoute(route, raw);
      // Ride the road when GPS is within ~60m of it; otherwise trust the GPS.
      const shown = snapped.offM < 60 ? snapped.point : raw;
      let deg = headingDeg;
      if (deg == null || !Number.isFinite(deg)) {
        const next = route[Math.min(snapped.index + 1, route.length - 1)];
        deg = bearingDeg(snapped.point, next);
      }
      const icon = L.divIcon({
        className: "",
        html: arrowHtml(Math.round(deg)),
        iconSize: [44, 44],
        iconAnchor: [22, 22],
      });
      if (!truckRef.current) {
        truckRef.current = L.marker(shown, { icon }).addTo(map);
      } else {
        truckRef.current.setLatLng(shown);
        truckRef.current.setIcon(icon);
      }
      return true;
    };
    if (!move()) {
      const t = setInterval(() => move() && clearInterval(t), 300);
      return () => clearInterval(t);
    }
  }, [route, position, simProgress, headingDeg]);

  return <div ref={mapEl} className="h-full w-full" />;
}
