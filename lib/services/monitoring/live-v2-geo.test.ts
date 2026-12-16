import { describe, expect, it } from "vitest";
import { along, estimateDriver, laneModel, mkLeg, nextProbableStop, straightLeg, type LL } from "./live-v2-geo";
import type { LiveRoute, LiveStop } from "./live-v2";

const T = (hhmm: string) => Date.parse(`2026-12-13T${hhmm}:00Z`);
const stop = (k: string, lat: number | null, lng: number | null, state: LiveStop["state"], arrivalAt: string | null = null): LiveStop => ({
  stopKey: k, recipientName: k, recipientAddress: null, recipientZip: null, state, arrivalAt, sequence: null, lat, lng, approx: false, packages: [],
});
const route = (over: Partial<LiveRoute>): LiveRoute => ({
  id: "r", trackingNumber: "1", routeNames: "R", driverNames: "D", vehiclePlate: null, createdAt: new Date(T("15:00")).toISOString(), startTime: null,
  routeClosedAt: null, phase: "route", closeEta: null, idleMinutes: 0, minutesWithoutClosure: null, lastActivityAt: null, paceCompletedPerHour: null,
  returnMinutes: 30, lastFedexCheckAt: null, coordsPending: false,
  totals: { packages: 0, delivered: 0, dex: 0, pending: 0, dueToday: 0, paymentsPendingTotal: 0 }, stops: [], ...over,
});

describe("along", () => {
  const leg = mkLeg([[0, 0], [0, 1], [0, 2]], 1000);
  it("interpola por distancia sobre la geometría", () => {
    expect(along(leg, 0.25).pt).toEqual([0, 0.5]);
    expect(along(leg, 0.75).pt[1]).toBeCloseTo(1.5);
  });
  it("extremos", () => {
    expect(along(leg, 0).pt).toEqual([0, 0]);
    expect(along(leg, 1).pt).toEqual([0, 2]);
  });
});

describe("nextProbableStop", () => {
  it("elige la pendiente con coordenadas más cercana", () => {
    const r = route({ stops: [stop("lejos", 1, 1, "pending"), stop("cerca", 0.01, 0.01, "pending"), stop("hecha", 0, 0, "done"), stop("sin", null, null, "pending")] });
    expect(nextProbableStop(r, [0, 0])?.stopKey).toBe("cerca");
  });
  it("null si no hay pendientes ubicadas", () => {
    expect(nextProbableStop(route({ stops: [stop("hecha", 0, 0, "done")] }), [0, 0])).toBeNull();
  });
});

describe("estimateDriver", () => {
  const base: LL = [27.48, -109.94];
  const next = straightLeg([27.13, -109.84], [27.14, -109.83]);
  const common = { now: T("18:00"), startMs: T("15:00"), base, lastPoint: [27.13, -109.84] as LL, lastArrivalMs: T("17:50"), nextLeg: next, returnLeg: straightLeg([27.13, -109.84], base) };

  it("cerrada o en bodega → en la bodega", () => {
    expect(estimateDriver({ ...common, phase: "closed" }).pos).toEqual(base);
    expect(estimateDriver({ ...common, phase: "atbase" }).mode).toBe("base");
  });
  it("en ruta: espera 3 min en la parada y luego avanza, sin pasar del 85 %", () => {
    expect(estimateDriver({ ...common, phase: "route", now: T("17:52") }).mode).toBe("stop");
    const far = estimateDriver({ ...common, phase: "route", now: T("23:00") });
    expect(far.mode).toBe("moving");
    expect(far.pos).not.toEqual(next.g[1]);
  });
  it("regresando: avanza sobre el tramo de regreso", () => {
    const r = estimateDriver({ ...common, phase: "returning", now: T("18:30") });
    expect(r.mode).toBe("returning");
    expect(r.leg).toBe(common.returnLeg);
  });
});

describe("laneModel", () => {
  it("marca huecos > 30 min y el tramo de inactividad hasta ahora en fase ruta", () => {
    const r = route({
      lastActivityAt: new Date(T("17:00")).toISOString(),
      stops: [stop("a", 0, 0, "done", new Date(T("15:30")).toISOString()), stop("b", 0, 0, "done", new Date(T("16:30")).toISOString()), stop("c", 0, 0, "dex", new Date(T("17:00")).toISOString())],
    });
    const m = laneModel(r, T("18:00"));
    expect(m.dots.map((d) => d.seq)).toEqual([1, 2, 3]);
    expect(m.gaps).toEqual([[T("15:30"), T("16:30")], [T("17:00"), T("18:00")]]);
    expect(m.noClose).toBeNull();
  });
  it("terminó paradas sin cierre → tramo noClose desde la última llegada", () => {
    const r = route({ phase: "atbase", stops: [stop("a", 0, 0, "done", new Date(T("16:00")).toISOString())] });
    expect(laneModel(r, T("18:00")).noClose).toEqual([T("16:00"), T("18:00")]);
  });
  it("cerrada → el carril termina en el cierre y no hay proyección", () => {
    const r = route({ phase: "closed", routeClosedAt: new Date(T("19:00")).toISOString(), closeEta: new Date(T("19:00")).toISOString() });
    const m = laneModel(r, T("20:00"));
    expect(m.end).toBe(T("19:00"));
    expect(m.projection).toBeNull();
  });
});
