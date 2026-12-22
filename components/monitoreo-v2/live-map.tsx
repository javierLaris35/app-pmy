"use client";

import { useEffect, useRef, useState } from "react";
import "leaflet/dist/leaflet.css";
import type { LiveBoard, LiveStop } from "@/lib/services/monitoring/live-v2";
import { isMaxPriority, STOP_COLOR, dexLabel, isFinalStatus, DEX_STATUSES, hm, titleCase, vehicleLabel, prettyPhone } from "@/lib/services/monitoring/live-v2";
import { stopLL, type LL } from "@/lib/services/monitoring/live-v2-geo";
import type { RouteModel } from "./live-tower";

const TRUCK = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/></svg>';
const BASE_ICON = '<div style="width:26px;height:26px;border-radius:8px;background:hsl(0 72% 51%);color:#fff;display:grid;place-items:center;border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.3)"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M3 21V8l9-5 9 5v13"/><path d="M9 21v-6h6v6"/></svg></div>';
const PRIO_PIN = '<svg width="28" height="36" viewBox="0 0 28 36" style="filter:drop-shadow(0 1px 2px rgba(0,0,0,.45))"><path d="M14 35C14 35 26 21.5 26 13.5A12 12 0 0 0 2 13.5C2 21.5 14 35 14 35Z" fill="#dc2626" stroke="#fff" stroke-width="2"/><g transform="translate(7 6) scale(.58)" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/></g></svg>';
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));

function popupHtml(s: LiveStop, routeId: string) {
  const rows = s.packages.map((p) => {
    const cls = p.status.startsWith("entregado") ? "#15803d" : DEX_STATUSES.has(p.status) ? "#b91c1c" : "#475569";
    return `<div style="display:flex;justify-content:space-between;gap:12px"><span style="font-family:ui-monospace,monospace">${esc(p.trackingNumber)}${p.isCharge ? " · F2" : ""}${isMaxPriority(p) ? ' <b style="color:#dc2626">PRIORIDAD MÁXIMA</b>' : ""}</span><span style="color:${cls}">${esc(dexLabel(p.status, p.exceptionCode))}${p.statusAt && isFinalStatus(p.status) ? " " + hm(p.statusAt) : ""}</span></div>${p.previous ? `<div style="color:#737373;font-size:11px;text-align:right">Intento anterior: ${esc(dexLabel(p.previous.status, p.previous.exceptionCode))}</div>` : ""}`;
  }).join("");
  return `<div style="min-width:230px;font-size:12px"><div style="font-weight:600">${esc(s.recipientName)}</div>
    <div style="color:#737373">${esc(s.recipientAddress)} · CP ${esc(s.recipientZip)}${s.approx ? ' <span style="color:#b45309">(ubicación aprox.)</span>' : ""}</div>
    <div style="margin-top:4px;font-size:11px">${s.sequence ? `Parada #${s.sequence} · llegó ${hm(s.arrivalAt)}` : "Sin visitar"}</div>
    <div style="margin-top:6px;display:grid;gap:2px">${rows}</div>
    ${s.recipientPhone ? `<div style="margin-top:8px;padding-top:6px;border-top:1px solid #e5e5e5;display:flex;align-items:center;gap:6px">
      <span style="font-family:ui-monospace,monospace;font-size:11px;color:#737373">${esc(prettyPhone(s.recipientPhone))}</span>
      <button data-lv2-contact="call" data-route="${esc(routeId)}" data-stop="${esc(s.stopKey)}" style="margin-left:auto;height:26px;padding:0 8px;border:1px solid #e5e5e5;border-radius:6px;font-size:11px;background:#fff;cursor:pointer">📞 Llamar</button>
      <button data-lv2-contact="whatsapp" data-route="${esc(routeId)}" data-stop="${esc(s.stopKey)}" style="height:26px;padding:0 8px;border:0;border-radius:6px;font-size:11px;background:#16a34a;color:#fff;cursor:pointer">WhatsApp</button></div>` : '<div style="margin-top:6px;font-size:11px;color:#737373">Sin teléfono del cliente</div>'}</div>`;
}

interface Props {
  board: LiveBoard | undefined;
  models: RouteModel[];
  selectedRouteId: string | null;
  selectedStopKey: string | null;
  onSelectRoute: (id: string) => void;
  onSelectStop: (routeId: string, stopKey: string) => void;
  /** Botones Llamar / WhatsApp del popup de la parada. */
  onContactStop: (routeId: string, stopKey: string, channel: "call" | "whatsapp") => void;
  /** Cambia cada vez que se pide volar a una parada (búsqueda, carril, tabla). */
  focus: { routeId: string; stopKey: string; n: number } | null;
  /** Cambia cada vez que se pide encuadrar una ruta. */
  fitRoute: { routeId: string; n: number } | null;
  /** Para recalcular el tamaño cuando el dock cambia de alto. */
  sizeKey: number;
}

type RouteLayers = { path: any; ahead: any; drv: any; markers: Map<string, any>; pins: Map<string, any> };

export function LiveMap({ board, models, selectedRouteId, selectedStopKey, onSelectRoute, onSelectStop, onContactStop, focus, fitRoute, sizeKey }: Props) {
  const el = useRef<HTMLDivElement>(null);
  const mapRef = useRef<any>(null);
  const LRef = useRef<any>(null);
  const layers = useRef(new Map<string, RouteLayers>());
  const baseRef = useRef<any>(null);
  const fittedRef = useRef<{ key: string; n: number; user: boolean } | null>(null);
  const cbRef = useRef({ onSelectRoute, onSelectStop, onContactStop });
  cbRef.current = { onSelectRoute, onSelectStop, onContactStop };
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!el.current || mapRef.current) return;
      const L = (await import("leaflet")).default;
      if (cancelled || !el.current || mapRef.current) return;
      LRef.current = L;
      const map = L.map(el.current, { zoomControl: false, attributionControl: false }).setView([27.3, -109.9], 9);
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19 }).addTo(map);
      L.control.zoom({ position: "bottomright" }).addTo(map);
      // Interacción del usuario (arrastre / rueda / pellizco) → se deja de reencuadrar solo.
      const userMoved = () => { if (fittedRef.current) fittedRef.current.user = true; };
      map.on("dragstart", userMoved);
      el.current.addEventListener("wheel", userMoved, { passive: true });
      el.current.addEventListener("touchstart", userMoved, { passive: true });
      // Los popups son HTML: sus botones de contacto se atienden por delegación.
      el.current.addEventListener("click", (e) => {
        const b = (e.target as HTMLElement).closest<HTMLElement>("[data-lv2-contact]");
        if (!b) return;
        map.closePopup();
        cbRef.current.onContactStop(b.dataset.route!, b.dataset.stop!, b.dataset.lv2Contact as "call" | "whatsapp");
      });
      mapRef.current = map;
      setReady(true);
    })();
    return () => {
      cancelled = true;
      mapRef.current?.remove();
      mapRef.current = null;
      layers.current.clear();
      baseRef.current = null;
    };
  }, []);

  useEffect(() => { mapRef.current?.invalidateSize(); }, [sizeKey]);

  // Sincroniza capas con los datos en cada render.
  useEffect(() => {
    const L = LRef.current, map = mapRef.current;
    if (!ready || !L || !map || !board) return;
    const base: LL | null = board.subsidiary.lat != null && board.subsidiary.lng != null ? [board.subsidiary.lat, board.subsidiary.lng] : null;
    // La bodega cambia con la sucursal (y puede no tener coordenadas): se recrea.
    const baseKey = base ? `${board.subsidiary.id}|${base.join(",")}` : null;
    if (baseRef.current && baseRef.current._lv2Key !== baseKey) { map.removeLayer(baseRef.current); baseRef.current = null; }
    if (base && !baseRef.current) {
      baseRef.current = L.marker(base, { icon: L.divIcon({ className: "", html: BASE_ICON, iconSize: [26, 26], iconAnchor: [13, 13] }) }).addTo(map).bindTooltip(board.subsidiary.name || "Bodega");
      baseRef.current._lv2Key = baseKey;
    }

    const alive = new Set(models.map((m) => m.route.id));
    layers.current.forEach((ly, id) => {
      if (alive.has(id)) return;
      map.removeLayer(ly.path); map.removeLayer(ly.ahead); map.removeLayer(ly.drv); ly.markers.forEach((mk) => map.removeLayer(mk)); ly.pins.forEach((mk) => map.removeLayer(mk));
      layers.current.delete(id);
    });

    for (const m of models) {
      const r = m.route, on = !selectedRouteId || selectedRouteId === r.id, op = on ? 1 : 0.3;
      let ly = layers.current.get(r.id);
      if (!ly) {
        const drv = L.marker(m.est.pos, { zIndexOffset: 1000, icon: L.divIcon({ className: "", html: `<div class="lv2-wrap" style="--c:${m.color}"><span class="lv2-vlabel"></span><div class="lv2-drv">${TRUCK}</div></div>`, iconSize: [30, 30], iconAnchor: [15, 15] }) })
          .addTo(map).bindTooltip("", { direction: "top", offset: [0, -14] });
        drv.on("click", () => cbRef.current.onSelectRoute(r.id));
        ly = { path: L.polyline([], { color: m.color, weight: 5, lineJoin: "round" }).addTo(map), ahead: L.polyline([], { color: m.color, weight: 3, dashArray: "2 8", lineCap: "round" }).addTo(map), drv, markers: new Map(), pins: new Map() };
        layers.current.set(r.id, ly);
      }
      // Paradas
      const seen = new Set<string>();
      for (const s of r.stops) {
        const ll = stopLL(s);
        if (!ll) continue;
        seen.add(s.stopKey);
        let mk = ly.markers.get(s.stopKey);
        if (!mk) {
          mk = L.circleMarker(ll, { radius: 6, weight: 2, color: "#fff", fillOpacity: 1 }).addTo(map);
          mk.on("click", () => cbRef.current.onSelectStop(r.id, s.stopKey));
          ly.markers.set(s.stopKey, mk);
        }
        const sel = selectedStopKey === s.stopKey && selectedRouteId === r.id, isNext = m.next?.stopKey === s.stopKey;
        mk.setLatLng(ll).setStyle({ fillColor: STOP_COLOR[s.state], fillOpacity: op, opacity: op, radius: sel ? 9 : isNext ? 8 : 6, color: sel ? "#111" : isNext ? m.color : "#fff", weight: sel || isNext ? 3 : 2 });
        mk.bindPopup(popupHtml(s, r.id), { closeButton: false, autoPanPaddingTopLeft: [340, 20], autoPanPaddingBottomRight: [340, 20] });
      }
      // Pin rojo en las paradas con prioridad máxima.
      const prio = new Map(r.stops.filter((s) => s.packages.some(isMaxPriority)).map((s) => [s.stopKey, stopLL(s)]));
      ly.pins.forEach((mk, k) => { if (!prio.get(k)) { map.removeLayer(mk); ly!.pins.delete(k); } });
      prio.forEach((ll, k) => {
        if (!ll) return;
        let pin = ly!.pins.get(k);
        if (!pin) {
          pin = L.marker(ll, { zIndexOffset: 900, icon: L.divIcon({ className: "", html: PRIO_PIN, iconSize: [28, 36], iconAnchor: [14, 38] }) }).addTo(map).bindTooltip("Prioridad máxima", { direction: "top", offset: [0, -34] });
          pin.on("click", () => { cbRef.current.onSelectStop(r.id, k); layers.current.get(r.id)?.markers.get(k)?.openPopup(); });
          ly!.pins.set(k, pin);
        }
        pin.setLatLng(ll).setOpacity(op);
      });
      ly.markers.forEach((mk, k) => { if (!seen.has(k)) { map.removeLayer(mk); ly!.markers.delete(k); } });
      // Recorrido: sólido lo recorrido, punteado lo que falta del tramo actual.
      const done: LL[] = m.roads.path.flatMap((l) => l.g);
      if (m.est.leg) done.push(...m.est.leg.g.slice(0, m.est.cut), m.est.pos);
      ly.path.setLatLngs(done).setStyle({ opacity: on ? 0.9 : 0.25 });
      ly.ahead.setLatLngs(m.est.leg ? [m.est.pos, ...m.est.leg.g.slice(m.est.cut)] : []).setStyle({ opacity: on ? 0.95 : 0.25 });
      ly.drv.setLatLng(m.est.pos).setOpacity(on ? 1 : 0.55);
      // Código del vehículo (PMY-10…) sobre el camión; si no tiene código, las placas.
      const vl = ly.drv.getElement()?.querySelector(".lv2-vlabel") as HTMLElement | null;
      if (vl) { vl.textContent = vehicleLabel(r); vl.style.display = vl.textContent ? "" : "none"; vl.classList.toggle("dim", !on); }
      const de = ly.drv.getElement()?.querySelector(".lv2-drv") as HTMLElement | null;
      if (de) { de.classList.toggle("idle", r.phase === "route" && r.idleMinutes >= 40); de.classList.toggle("stop", r.phase === "route" && m.est.mode === "stop" && r.idleMinutes < 40); }
      const where = r.phase === "closed" ? "Ruta cerrada" : r.phase === "atbase" ? "En bodega · falta cierre" : r.phase === "returning" ? "Regresando a bodega" : m.next ? `Rumbo a: ${esc(m.next.recipientName)}` : "En ruta";
      ly.drv.setTooltipContent(`<b>${esc([vehicleLabel(r), titleCase(r.driverNames)].filter(Boolean).join(" · "))}</b><br>${where}<br><span style="color:#64748b">Posición estimada · último escaneo ${hm(r.lastActivityAt) || "—"}</span>`);
    }

    // Encuadre automático por sucursal/fecha: se reajusta mientras se van ubicando
    // paradas (geocodificación en segundo plano) hasta que el usuario mueve el mapa.
    const key = `${board.subsidiary.id}|${board.date}`;
    if (fittedRef.current?.key !== key) fittedRef.current = { key, n: 0, user: false };
    const fr = fittedRef.current!;
    const pts = [...(base ? [base] : []), ...models.flatMap((m) => m.route.stops.map(stopLL).filter(Boolean) as LL[])];
    if (!fr.user && pts.length > fr.n) {
      map.fitBounds(L.latLngBounds(pts), { paddingTopLeft: [350, 30], paddingBottomRight: [350, 30], maxZoom: 14 });
      fr.n = pts.length;
    }
  });

  useEffect(() => {
    const L = LRef.current, map = mapRef.current;
    if (!fitRoute || !L || !map || !board) return;
    if (fittedRef.current) fittedRef.current.user = true; // el usuario eligió qué ver
    const m = models.find((x) => x.route.id === fitRoute.routeId);
    const base: LL | null = board.subsidiary.lat != null && board.subsidiary.lng != null ? [board.subsidiary.lat, board.subsidiary.lng] : null;
    const pts = [...(base ? [base] : []), ...(m?.route.stops.map(stopLL).filter(Boolean) as LL[] ?? [])];
    if (pts.length) map.fitBounds(L.latLngBounds(pts), { paddingTopLeft: [350, 30], paddingBottomRight: [350, 30] });
  }, [fitRoute?.n]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const map = mapRef.current;
    if (!focus || !map) return;
    if (fittedRef.current) fittedRef.current.user = true;
    const mk = layers.current.get(focus.routeId)?.markers.get(focus.stopKey);
    if (!mk) return;
    map.flyTo(mk.getLatLng(), 15, { duration: 0.6 });
    setTimeout(() => mk.openPopup(), 650);
  }, [focus?.n]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      <style>{`.lv2-wrap{position:relative;width:30px;height:30px}
        .lv2-vlabel{position:absolute;left:50%;bottom:35px;transform:translateX(-50%);white-space:nowrap;font:700 11px/1 Inter,ui-sans-serif,system-ui;letter-spacing:.02em;color:#fff;background:var(--c);padding:3px 6px;border-radius:6px;border:1.5px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.35);pointer-events:none}
        .lv2-vlabel::after{content:"";position:absolute;left:50%;top:100%;transform:translateX(-50%);border:5px solid transparent;border-top-color:var(--c)}
        .lv2-vlabel.dim{opacity:.6}
        .lv2-drv{width:30px;height:30px;border-radius:9999px;background:var(--c);color:#fff;display:grid;place-items:center;border:2px solid #fff;animation:lv2pulse 2s infinite}
        .lv2-drv.idle{animation:none;outline:3px solid #dc2626;outline-offset:2px}.lv2-drv.stop{animation:none;outline:3px solid #16a34a;outline-offset:2px}
        @keyframes lv2pulse{0%{box-shadow:0 0 0 0 color-mix(in srgb,var(--c) 60%,transparent)}70%{box-shadow:0 0 0 14px transparent}100%{box-shadow:0 0 0 0 transparent}}`}</style>
      <div ref={el} className="absolute inset-0 z-0" />
    </>
  );
}
