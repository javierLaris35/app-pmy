/**
 * Geometría y estimaciones de Monitoreo en vivo v2 (sin React, probadas aparte).
 *
 * POSICIÓN ESTIMADA: hoy no hay GPS (llega con la app del chofer). Se estima
 * a partir de la última llegada real y la parada pendiente más cercana, sobre
 * el recorrido por calles (OSRM). La UI siempre la etiqueta como "estimada".
 */
import { dexBreakdown, type LiveRoute, type LiveStop } from "./live-v2";

export type LL = [number, number];
export interface Leg { g: LL[]; cum: number[]; len: number; durMs: number }

const MIN = 60_000;
const DWELL_MIN = 3; // tiempo en la parada antes de arrancar a la siguiente
const LEAVE_LAST_MIN = 10; // salida de la última parada (igual que el backend)
const MAX_PROGRESS_UNKNOWN = 0.85; // sin GPS nunca lo damos por llegado a una parada que no conocemos

export function distDeg(a: LL, b: LL): number {
  return Math.hypot(a[0] - b[0], (a[1] - b[1]) * Math.cos((a[0] * Math.PI) / 180));
}

export function mkLeg(g: LL[], durMs: number): Leg {
  const cum = [0];
  for (let i = 1; i < g.length; i++) cum.push(cum[i - 1] + distDeg(g[i - 1], g[i]));
  return { g, cum, len: cum[cum.length - 1], durMs };
}

/** Tramo en línea recta (respaldo si OSRM no responde): 40 km/h con factor de calle 1.3. */
export function straightLeg(a: LL, b: LL): Leg {
  const km = distDeg(a, b) * 111;
  return mkLeg([a, b], ((km * 1.3) / 40) * 60 * MIN);
}

/** Punto a la fracción `f` (0–1) del tramo; `idx` = primer vértice aún no recorrido. */
export function along(leg: Leg, f: number): { pt: LL; idx: number } {
  if (f <= 0 || leg.len === 0) return { pt: leg.g[0], idx: 1 };
  if (f >= 1) return { pt: leg.g[leg.g.length - 1], idx: leg.g.length };
  const d = f * leg.len;
  let i = 1;
  while (i < leg.cum.length && leg.cum[i] < d) i++;
  const a = leg.g[i - 1], b = leg.g[i];
  const t = (d - leg.cum[i - 1]) / (leg.cum[i] - leg.cum[i - 1] || 1);
  return { pt: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], idx: i };
}

export const stopLL = (s: Pick<LiveStop, "lat" | "lng">): LL | null => (s.lat != null && s.lng != null ? [s.lat, s.lng] : null);

/** Paradas visitadas en orden de llegada (las que tienen coordenadas). */
export function visitedInOrder(route: Pick<LiveRoute, "stops">): LiveStop[] {
  return route.stops.filter((s) => s.arrivalAt).sort((a, b) => a.arrivalAt!.localeCompare(b.arrivalAt!));
}

/** Siguiente parada PROBABLE: la pendiente con coordenadas más cercana al último punto. */
export function nextProbableStop(route: Pick<LiveRoute, "stops">, from: LL | null): LiveStop | null {
  if (!from) return null;
  const pend = route.stops.filter((s) => (s.state === "pending" || s.state === "partial") && stopLL(s));
  if (!pend.length) return null;
  return pend.reduce((best, s) => (distDeg(from, stopLL(s)!) < distDeg(from, stopLL(best)!) ? s : best));
}

export interface DriverEstimate {
  pos: LL;
  /** Tramo actual (de dónde viene a dónde va), para pintar lo recorrido sólido y lo que falta punteado. */
  leg: Leg | null;
  cut: number;
  mode: "base" | "stop" | "moving" | "returning";
}

/**
 * Posición estimada del chofer.
 * - closed/atbase/notstarted → en bodega.
 * - route → espera DWELL en la última parada y avanza hacia la siguiente probable
 *   (tope 85 %: sin GPS no sabemos si ya llegó).
 * - returning → avanza por el tramo de regreso a bodega.
 */
export function estimateDriver(args: {
  phase: LiveRoute["phase"];
  now: number;
  startMs: number;
  base: LL | null;
  lastPoint: LL | null;
  lastArrivalMs: number | null;
  nextLeg: Leg | null;
  returnLeg: Leg | null;
}): DriverEstimate {
  const { phase, now, startMs, base, lastPoint, lastArrivalMs, nextLeg, returnLeg } = args;
  const home = base ?? lastPoint ?? [0, 0];
  if (phase === "closed" || phase === "atbase" || phase === "notstarted") return { pos: home, leg: null, cut: 0, mode: "base" };
  if (phase === "returning" && returnLeg) {
    const dep = (lastArrivalMs ?? startMs) + LEAVE_LAST_MIN * MIN;
    const f = Math.max(0, Math.min(1, (now - dep) / (returnLeg.durMs || 1)));
    const a = along(returnLeg, f);
    return { pos: a.pt, leg: returnLeg, cut: a.idx, mode: f <= 0 ? "stop" : "returning" };
  }
  if (nextLeg) {
    const dep = lastArrivalMs != null ? lastArrivalMs + DWELL_MIN * MIN : startMs;
    const f = Math.max(0, Math.min(MAX_PROGRESS_UNKNOWN, (now - dep) / (nextLeg.durMs || 1)));
    const a = along(nextLeg, f);
    return { pos: a.pt, leg: nextLeg, cut: a.idx, mode: f <= 0 ? "stop" : "moving" };
  }
  return { pos: lastPoint ?? home, leg: null, cut: 0, mode: "stop" };
}

/* ───────── Carriles ───────── */

export interface LaneModel {
  start: number;
  end: number;
  dots: { stopKey: string; at: number; state: LiveStop["state"]; label: string; seq: number; dex: string }[];
  gaps: [number, number][];
  noClose: [number, number] | null;
  projection: [number, number] | null;
  closeAt: number | null;
}

const GAP_MIN = 30;

/** Modelo de un carril: puntos por llegada, huecos > 30 min, tramo "sin cierre" y proyección al cierre. */
export function laneModel(route: LiveRoute, now: number): LaneModel {
  const start = Date.parse(route.startTime || route.createdAt);
  const closeAt = route.routeClosedAt ? Date.parse(route.routeClosedAt) : null;
  const vis = visitedInOrder(route);
  const dots = vis.map((s, i) => ({ stopKey: s.stopKey, at: Date.parse(s.arrivalAt!), state: s.state, label: s.recipientName || s.recipientAddress || "—", seq: i + 1, dex: dexBreakdown(s.packages).map((d) => d.label).join(", ") }));
  const gaps: [number, number][] = [];
  if (route.phase === "route") {
    for (let i = 1; i < dots.length; i++) if (dots[i].at - dots[i - 1].at > GAP_MIN * MIN) gaps.push([dots[i - 1].at, dots[i].at]);
    const last = route.lastActivityAt ? Date.parse(route.lastActivityAt) : dots.length ? dots[dots.length - 1].at : null;
    if (last && dots.length && now - last > GAP_MIN * MIN) gaps.push([last, now]);
  }
  const lastArr = dots.length ? dots[dots.length - 1].at : null;
  const noClose = (route.phase === "returning" || route.phase === "atbase") && lastArr ? ([lastArr, now] as [number, number]) : null;
  const eta = route.closeEta ? Date.parse(route.closeEta) : null;
  const projection = route.phase !== "closed" && eta && eta > now ? ([now, eta] as [number, number]) : null;
  return { start, end: closeAt ?? now, dots, gaps, noClose, projection, closeAt };
}

// ─── Eje de horas de los carriles ───
const HOUR = 3_600_000;
/** Hermosillo es UTC-7 fijo (sin horario de verano). */
const HMO_OFFSET = 7 * HOUR;
const TICK_STEPS_H = [1, 2, 3, 4, 6, 12, 24];

/**
 * Marcas del eje de tiempo de los carriles sin encimarse: elige el paso
 * (1, 2, 3, 4, 6, 12 o 24 h) para que no haya más de `maxTicks` marcas y las
 * alinea a horas redondas de Hermosillo. Las medianoches se marcan con el día
 * (`dayStart: true`) porque una ruta sin cierre estira el eje varios días.
 */
export function axisTicks(t0: number, t1: number, maxTicks = 10): { t: number; dayStart: boolean }[] {
  if (!(t1 > t0)) return [];
  const spanH = (t1 - t0) / HOUR;
  const stepH = TICK_STEPS_H.find((s) => spanH / s + 1 <= maxTicks) ?? Math.ceil(spanH / (maxTicks - 1) / 24) * 24;
  const step = stepH * HOUR;
  const out: { t: number; dayStart: boolean }[] = [];
  for (let t = Math.ceil((t0 - HMO_OFFSET) / step) * step + HMO_OFFSET; t <= t1; t += step) {
    out.push({ t, dayStart: (t - HMO_OFFSET) % (24 * HOUR) === 0 });
  }
  return out;
}
