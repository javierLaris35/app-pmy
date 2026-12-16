"use client";

import { useEffect, useMemo, useState } from "react";
import { mkLeg, straightLeg, stopLL, visitedInOrder, nextProbableStop, type Leg, type LL } from "@/lib/services/monitoring/live-v2-geo";
import type { LiveBoard, LiveRoute } from "@/lib/services/monitoring/live-v2";

/**
 * Recorrido por calles (OSRM público, el mismo que ya usa app-pmy en
 * lib/routing/osrm.ts). Se pide UNA vez por secuencia de paradas: el caché es
 * por la lista de puntos, así que solo se vuelve a pedir cuando el chofer
 * visita una parada nueva — no en cada refresco de 20 s. Si OSRM falla, línea recta.
 */
const OSRM = "https://router.project-osrm.org";
const MAX_POINTS = 90;
const cache = new Map<string, Promise<Leg[]>>();

async function osrmLegs(points: LL[]): Promise<Leg[]> {
  if (points.length < 2) return [];
  const out: Leg[] = [];
  for (let i = 0; i < points.length - 1; i += MAX_POINTS - 1) {
    const chunk = points.slice(i, i + MAX_POINTS);
    const coords = chunk.map(([lat, lng]) => `${lng.toFixed(6)},${lat.toFixed(6)}`).join(";");
    const res = await fetch(`${OSRM}/route/v1/driving/${coords}?overview=false&steps=true&geometries=geojson`);
    if (!res.ok) throw new Error(`OSRM ${res.status}`);
    const data = await res.json();
    if (data.code !== "Ok") throw new Error(`OSRM ${data.code}`);
    for (const l of data.routes[0].legs) {
      const g: LL[] = l.steps.flatMap((s: any) => s.geometry.coordinates.map(([lo, la]: [number, number]) => [la, lo] as LL));
      out.push(mkLeg(g.length >= 2 ? g : [chunk[0], chunk[1]], l.duration * 1000));
    }
  }
  return out;
}

function legsFor(points: LL[]): Promise<Leg[]> {
  const key = points.map((p) => p.map((v) => v.toFixed(5)).join(",")).join(";");
  let p = cache.get(key);
  if (!p) {
    p = osrmLegs(points).catch(() => points.slice(1).map((b, i) => straightLeg(points[i], b)));
    cache.set(key, p);
  }
  return p;
}

export interface RouteRoads {
  /** Tramos entre paradas ya visitadas (con la bodega al inicio si está ubicada). */
  path: Leg[];
  /** Tramo de la última parada a la siguiente probable. */
  next: Leg | null;
  /** Tramo de la última parada de regreso a bodega. */
  ret: Leg | null;
  /** true cuando ya llegó la geometría de OSRM (antes: líneas rectas provisionales). */
  roads: boolean;
}

function plan(route: LiveRoute, base: LL | null) {
  const visited = visitedInOrder(route).map(stopLL).filter(Boolean) as LL[];
  const pathPts = base ? [base, ...visited] : visited;
  const last = visited[visited.length - 1] ?? base;
  const next = nextProbableStop(route, last);
  const nextLL = next ? stopLL(next) : null;
  return { pathPts, last, nextLL, needsReturn: !!(base && last && route.phase !== "route") };
}

export function useRoadLegs(board: LiveBoard | undefined): Map<string, RouteRoads> {
  const base: LL | null = board?.subsidiary.lat != null && board?.subsidiary.lng != null ? [board.subsidiary.lat, board.subsidiary.lng] : null;
  const plans = useMemo(() => new Map((board?.routes ?? []).map((r) => [r.id, plan(r, base)])), [board]); // eslint-disable-line react-hooks/exhaustive-deps

  // Provisional inmediata en línea recta; se reemplaza cuando responde OSRM.
  const straight = useMemo(() => {
    const m = new Map<string, RouteRoads>();
    plans.forEach((p, id) => m.set(id, {
      path: p.pathPts.slice(1).map((b, i) => straightLeg(p.pathPts[i], b)),
      next: p.last && p.nextLL ? straightLeg(p.last, p.nextLL) : null,
      ret: p.needsReturn ? straightLeg(p.last!, base!) : null,
      roads: false,
    }));
    return m;
  }, [plans]); // eslint-disable-line react-hooks/exhaustive-deps

  const [roads, setRoads] = useState<Map<string, RouteRoads>>(new Map());
  useEffect(() => {
    let alive = true;
    plans.forEach(async (p, id) => {
      const [path, next, ret] = await Promise.all([
        legsFor(p.pathPts),
        p.last && p.nextLL ? legsFor([p.last, p.nextLL]).then((l) => l[0] ?? null) : Promise.resolve(null),
        p.needsReturn ? legsFor([p.last!, base!]).then((l) => l[0] ?? null) : Promise.resolve(null),
      ]);
      if (alive) setRoads((prev) => new Map(prev).set(id, { path, next, ret, roads: true }));
    });
    return () => { alive = false; };
  }, [plans]); // eslint-disable-line react-hooks/exhaustive-deps

  return useMemo(() => {
    const m = new Map(straight);
    roads.forEach((v, k) => { if (plans.has(k)) m.set(k, v); });
    return m;
  }, [straight, roads, plans]);
}
