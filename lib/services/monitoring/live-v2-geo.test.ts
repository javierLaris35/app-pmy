import { describe, expect, it } from "vitest";
import { along, axisTicks, estimateDriver, laneModel, mkLeg, nextProbableStop, straightLeg, type LL } from "./live-v2-geo";
import type { LiveRoute, LiveStop } from "./live-v2";
import { waNumber, waHref, prettyPhone, daysUntil, dexLabel, dexBreakdown, dueBucket, alertText } from "./live-v2";
import { templatesFor } from "./live-v2-contact";

const T = (hhmm: string) => Date.parse(`2026-12-13T${hhmm}:00Z`);
const stop = (k: string, lat: number | null, lng: number | null, state: LiveStop["state"], arrivalAt: string | null = null): LiveStop => ({
  stopKey: k, recipientName: k, recipientAddress: null, recipientZip: null, recipientPhone: null, state, arrivalAt, sequence: null, lat, lng, approx: false, packages: [],
});
const route = (over: Partial<LiveRoute>): LiveRoute => ({
  id: "r", vehicle: null, routeCodes: [], drivers: [], createdByName: null, trackingNumber: "1", routeNames: "R", driverNames: "D", vehiclePlate: null, createdAt: new Date(T("15:00")).toISOString(), startTime: null,
  routeClosedAt: null, phase: "route", closeEta: null, idleMinutes: 0, minutesWithoutClosure: null, lastActivityAt: null, paceCompletedPerHour: null,
  returnMinutes: 30, lastFedexCheckAt: null, coordsPending: false,
  totals: { packages: 0, delivered: 0, dex: 0, pending: 0, dueToday: 0, paymentsPendingTotal: 0 },
  risk: { overdue: 0, dueSoon: 0, dueToday: 0, backlog: 0 }, cash: { collected: 0, total: 0, pending: 0, count: 0 },
  scanCode: "44", scanApplies: true, noScan: 0, counts: { normal: 0, f2: 0, fedex: 0, dhl: 0 },
  gaps: { avgMinutes: null, longest: null }, alerts: [], severity: "normal", stops: [], ...over,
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

describe("contacto", () => {
  it("normaliza a formato wa.me (lada 52)", () => {
    expect(waNumber("(644) 425-1210")).toBe("526444251210");
    expect(waNumber("+52 1 644 425 1210")).toBe("526444251210");
    expect(waNumber("526444251210")).toBe("526444251210");
    expect(waNumber("12345")).toBeNull();
  });
  it("arma el enlace con el mensaje codificado", () => {
    expect(waHref("6444251210", "Hola ¿cómo vas?")).toBe("https://wa.me/526444251210?text=Hola%20%C2%BFc%C3%B3mo%20vas%3F");
    expect(waHref("", "x")).toBeNull();
  });
  it("formatea el teléfono y calcula vencimientos", () => {
    expect(prettyPhone("6444251210")).toBe("644 425 1210");
    expect(daysUntil("2026-01-11T00:00:00Z", Date.parse("2026-01-01T00:00:00Z"))).toBe(10);
    expect(daysUntil(null)).toBeNull();
  });
});

describe("plantillas de contacto", () => {
  const r = (over: Partial<LiveRoute>) => ({ ...route({}), routeNames: "VILLA JUAREZ", driverNames: "JAVIER ALEJANDRO", ...over }) as LiveRoute;
  it("chofer: sugiere el cierre si ya terminó paradas, y preguntar si lleva rato sin actividad", () => {
    expect(templatesFor({ type: "driver", route: r({ phase: "atbase" }) }, "PMY").suggested).toBe("cierre");
    expect(templatesFor({ type: "driver", route: r({ phase: "route", idleMinutes: 45 }) }, "PMY").suggested).toBe("sin_actividad");
    const t = templatesFor({ type: "driver", route: r({ phase: "route", idleMinutes: 5 }) }, "PMY");
    expect(t.suggested).toBe("avance");
    expect(t.list[0].text).toContain("Hola Javier");
  });
  it("cliente: en DEX sugiere reprogramar y usa la guía", () => {
    const st = { ...stop("ana", 0, 0, "dex"), packages: [{ trackingNumber: "123", status: "direccion_incorrecta", isCharge: false, statusAt: null, commitDateTime: null, payment: null, recipientPhone: "6440000000" }] };
    const t = templatesFor({ type: "customer", route: r({}), stop: st }, "PMY");
    expect(t.suggested).toBe("reprogramar");
    expect(t.list.find((x) => x.key === "reprogramar")!.text).toContain("123");
  });
});

describe("eje de horas de los carriles", () => {
  // 13/12/2026 08:00 Hermosillo = 15:00 UTC
  const t0 = Date.UTC(2026, 11, 13, 15);
  it("un día normal: una marca por hora", () => {
    const ticks = axisTicks(t0, t0 + 8 * 3_600_000);
    expect(ticks).toHaveLength(9);
    expect(ticks[0].t).toBe(t0);
  });
  it("una ruta sin cierre de 2 días: pocas marcas, alineadas y con la medianoche marcada", () => {
    const ticks = axisTicks(t0, t0 + 50 * 3_600_000);
    expect(ticks.length).toBeLessThanOrEqual(10);
    const step = ticks[1].t - ticks[0].t;
    expect(step).toBe(6 * 3_600_000);
    // 14/12 00:00 Hermosillo = 07:00 UTC
    expect(ticks.find((x) => x.dayStart)?.t).toBe(Date.UTC(2026, 11, 14, 7));
  });
  it("rango vacío", () => expect(axisTicks(t0, t0)).toEqual([]));
});

describe("qué DEX fue", () => {
  it("usa el código real de FedEx", () => {
    expect(dexLabel("cliente_no_disponible", "08")).toBe("DEX08 · Cliente no disponible");
    expect(dexLabel("direccion_incorrecta", "3")).toBe("DEX03 · Dirección incorrecta");
  });
  it("sin código, la etiqueta del motivo; lo que no es DEX queda igual", () => {
    expect(dexLabel("rechazado", null)).toBe("DEX07 · Rechazado");
    expect(dexLabel("entregado", "08")).toBe("Entregado");
  });
  it("desglose por código", () => {
    const b = dexBreakdown([
      { status: "cliente_no_disponible", exceptionCode: "08" }, { status: "cliente_no_disponible", exceptionCode: "08" },
      { status: "direccion_incorrecta", exceptionCode: "03" }, { status: "entregado", exceptionCode: null },
    ]);
    expect(b).toEqual([{ label: "DEX08 · Cliente no disponible", n: 2 }, { label: "DEX03 · Dirección incorrecta", n: 1 }]);
  });
});

describe("R3: riesgo de Local Delay, alertas y prioridad", () => {
  const now = Date.parse("2026-12-13T20:00:00-07:00");
  it("dueBucket separa el rezago de lo vencido hoy", () => {
    expect(dueBucket("2026-12-12T18:00:00-07:00", now, "2026-12-13")).toBe("backlog");
    expect(dueBucket("2026-12-13T10:30:00-07:00", now, "2026-12-13")).toBe("overdue");
    expect(dueBucket("2026-12-13T20:30:00-07:00", now, "2026-12-13")).toBe("soon");
    expect(dueBucket("2026-12-13T23:00:00-07:00", now, "2026-12-13")).toBe("today");
    expect(dueBucket("2026-12-14T10:30:00-07:00", now, "2026-12-13")).toBe("later");
    expect(dueBucket(null, now, "2026-12-13")).toBeNull();
  });
  it("alertText arma el chip y el texto largo", () => {
    expect(alertText({ severity: "info", code: "no_scan", value: 3 }, "44").short).toBe("3 sin scan 44");
    expect(alertText({ severity: "critical", code: "long_gap", value: 90, from: "ANA", to: "LUIS" }, "44").long).toContain('"Ana" y "Luis"');
    expect(alertText({ severity: "info", code: "backlog", value: 2 }).long).toContain("no cuenta para el semáforo");
  });
  it("con parada en riesgo sugiere Prioridad de entrega con la guía pendiente", () => {
    const st = { ...stop("S", null, null, "pending"), recipientName: "MARIA LOPEZ", recipientAddress: "CALLE 1",
      packages: [{ trackingNumber: "111", status: "entregado" }, { trackingNumber: "222", status: "en_ruta" }] as any };
    const r = route({ driverNames: "JUAN PEREZ" });
    const t = templatesFor({ type: "driver", route: r, prio: st }, "PMY");
    expect(t.suggested).toBe("prioridad_entrega");
    expect(t.list.find((x) => x.key === "prioridad_entrega")!.text).toContain("guía 222 de Maria Lopez (CALLE 1)");
    expect(templatesFor({ type: "driver", route: r }, "PMY").suggested).not.toBe("prioridad_entrega");
  });
});
