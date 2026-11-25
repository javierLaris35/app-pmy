import { describe, expect, it } from "vitest";
import {
  classifyExpiration,
  daysUntil,
  expirationFlags,
  expirationLabel,
  expirationToast,
  summarizeExpirations,
} from "./expiration";
import { nextAlertDay } from "./next-operating-day";

// Sábado 21-nov-2026, mediodía (hora local): mañana es domingo → se vigila el lunes.
const SAT = new Date(2026, 10, 21, 12, 0, 0);
// Martes 24-nov-2026: mañana se opera → no hay "siguiente día hábil".
const TUE = new Date(2026, 10, 24, 12, 0, 0);
const at = (d: Date, days: number, h = 9) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + days, h).toISOString();

describe("classifyExpiration", () => {
  const alertSat = nextAlertDay(SAT, []);
  it("hoy / mañana / siguiente día hábil", () => {
    expect(alertSat?.weekday).toBe("lunes");
    expect(classifyExpiration({ commitDateTime: at(SAT, 0) }, alertSat, SAT)).toBe("today");
    expect(classifyExpiration({ commitDateTime: at(SAT, 1) }, alertSat, SAT)).toBe("tomorrow");
    expect(classifyExpiration({ commitDateTime: at(SAT, 2) }, alertSat, SAT)).toBe("nextOpDay");
    expect(classifyExpiration({ commitDateTime: at(SAT, 3) }, alertSat, SAT)).toBeNull();
  });

  it("entre semana no existe siguiente día hábil", () => {
    const alertTue = nextAlertDay(TUE, []);
    expect(alertTue).toBeNull();
    expect(classifyExpiration({ commitDateTime: at(TUE, 2) }, alertTue, TUE)).toBeNull();
  });

  it("festivo: si el lunes es festivo se vigila el martes", () => {
    const alert = nextAlertDay(SAT, [{ date: "2026-11-23", recurring: false } as any]);
    expect(alert?.weekday).toBe("martes");
    expect(classifyExpiration({ commitDateTime: at(SAT, 3) }, alert, SAT)).toBe("nextOpDay");
    expect(classifyExpiration({ commitDateTime: at(SAT, 2) }, alert, SAT)).toBeNull();
  });

  it("no avisa inválidas, sin fecha, entregadas ni devueltas a FedEx", () => {
    expect(classifyExpiration({ isValid: false, commitDateTime: at(SAT, 0) }, null, SAT)).toBeNull();
    expect(classifyExpiration({ commitDateTime: null }, null, SAT)).toBeNull();
    expect(classifyExpiration({ commitDateTime: at(SAT, 0), status: "entregado" }, null, SAT)).toBeNull();
    expect(classifyExpiration({ commitDateTime: at(SAT, 0), status: "devuelto_a_fedex" }, null, SAT)).toBeNull();
    expect(classifyExpiration({ commitDateTime: "no es fecha" }, null, SAT)).toBeNull();
  });

  it("días calendario locales (23:59 de hoy sigue siendo hoy)", () => {
    expect(daysUntil(at(SAT, 0, 23), SAT)).toBe(0);
    expect(daysUntil(at(SAT, 1, 0), SAT)).toBe(1);
  });
});

describe("resumen, banderas y aviso", () => {
  const alert = nextAlertDay(SAT, []);
  const pkgs = [
    { trackingNumber: "A", commitDateTime: at(SAT, 0) },
    { trackingNumber: "B", dhlUniqueId: "JD01", commitDateTime: at(SAT, 1) },
    { trackingNumber: "C", commitDateTime: at(SAT, 2) },
    { trackingNumber: "D", commitDateTime: at(SAT, 5) },
  ];

  it("agrupa por vencimiento usando el JD cuando existe", () => {
    const s = summarizeExpirations(pkgs, alert, SAT);
    expect(s).toEqual({ today: ["A"], tomorrow: ["JD01"], nextOpDay: ["C"] });
    expect(expirationFlags(s)).toEqual({ expiresToday: true, expiresTomorrow: true, expiresMonday: true });
  });

  it("aviso estándar: título por el más urgente, rojo si alguna vence hoy", () => {
    const t = expirationToast(summarizeExpirations(pkgs, alert, SAT), alert)!;
    expect(t.title).toBe("Vence hoy: 1 guía(s)");
    expect(t.description).toBe("Hoy: A · Mañana: JD01 · Lunes: C");
    expect(t.variant).toBe("destructive");
    const only = expirationToast(summarizeExpirations([pkgs[2]], alert, SAT), alert)!;
    expect(only.title).toBe("Vence el lunes: 1 guía(s)");
    expect(only.variant).toBeUndefined();
    expect(expirationToast(summarizeExpirations([pkgs[3]], alert, SAT), alert)).toBeNull();
  });

  it("etiquetas cortas iguales en todas las listas", () => {
    expect(expirationLabel("today", alert)).toBe("Vence hoy");
    expect(expirationLabel("tomorrow", alert)).toBe("Vence mañana");
    expect(expirationLabel("nextOpDay", alert)).toBe("Vence lunes");
    expect(expirationLabel(null, alert)).toBeNull();
  });
});
