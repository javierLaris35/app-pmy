/**
 * Vencimientos de guías: UNA sola regla para todas las pantallas (escáneres,
 * listas y avisos). Antes cada pantalla calculaba "vence hoy" a su modo y solo
 * Inventario avisaba el siguiente día hábil.
 *
 *  - Solo guías válidas, con fecha compromiso y que no estén entregadas ni
 *    devueltas a FedEx (`noDueMark`).
 *  - Días calendario en hora local del navegador.
 *  - "Siguiente día hábil" solo existe cuando mañana no se opera (domingo o
 *    festivo de Configuración): ver `lib/next-operating-day`.
 */
import { noDueMark } from "@/lib/inventory-excel-rules";
import { capitalizeDay, isDueOn, type AlertDay } from "@/lib/next-operating-day";
import type { ScanResultFlags } from "@/lib/sounds";

export type ExpirationKind = "today" | "tomorrow" | "nextOpDay";

export interface ExpirationInput {
  isValid?: boolean | null;
  commitDateTime?: string | Date | null;
  status?: string | null;
  trackingNumber?: string | null;
  dhlUniqueId?: string | null;
}

const dayOnly = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

/** Días calendario (hora local) de hoy a la fecha compromiso; null si no hay fecha. */
export function daysUntil(commitDateTime?: string | Date | null, now: Date = new Date()): number | null {
  if (!commitDateTime) return null;
  const d = new Date(commitDateTime);
  if (Number.isNaN(d.getTime())) return null;
  return Math.round((dayOnly(d).getTime() - dayOnly(now).getTime()) / 86_400_000);
}

/** Qué vencimiento avisar para una guía (o null si nada). */
export function classifyExpiration(
  pkg: ExpirationInput | null | undefined,
  alertDay: AlertDay | null,
  now: Date = new Date(),
): ExpirationKind | null {
  if (!pkg || pkg.isValid === false || noDueMark(pkg.status)) return null;
  const days = daysUntil(pkg.commitDateTime, now);
  if (days === null) return null;
  if (days === 0) return "today";
  if (days === 1) return "tomorrow";
  if (isDueOn(pkg.commitDateTime, alertDay)) return "nextOpDay";
  return null;
}

export interface ExpirationSummary {
  today: string[];
  tomorrow: string[];
  nextOpDay: string[];
}

const idOf = (p: ExpirationInput) => String(p.dhlUniqueId || p.trackingNumber || "");

/** Agrupa las guías por vencimiento (guarda el id visible: JD si existe, si no la guía). */
export function summarizeExpirations(
  pkgs: (ExpirationInput | null | undefined)[],
  alertDay: AlertDay | null,
  now: Date = new Date(),
): ExpirationSummary {
  const out: ExpirationSummary = { today: [], tomorrow: [], nextOpDay: [] };
  for (const p of pkgs) {
    const kind = classifyExpiration(p, alertDay, now);
    if (kind && p) out[kind].push(idOf(p));
  }
  return out;
}

export const hasExpirations = (s: ExpirationSummary) =>
  s.today.length + s.tomorrow.length + s.nextOpDay.length > 0;

/** Banderas para `announceScan` (el sonido/frase lo elige la prioridad común). */
export function expirationFlags(s: ExpirationSummary): Pick<ScanResultFlags, "expiresToday" | "expiresTomorrow" | "expiresMonday"> {
  return {
    expiresToday: s.today.length > 0,
    expiresTomorrow: s.tomorrow.length > 0,
    expiresMonday: s.nextOpDay.length > 0,
  };
}

/** Banderas de vencimiento de una sola guía. */
export function expirationFlagsFor(pkg: ExpirationInput | null | undefined, alertDay: AlertDay | null, now: Date = new Date()) {
  return expirationFlags(summarizeExpirations([pkg], alertDay, now));
}

export interface ExpirationToast {
  title: string;
  description: string;
  variant?: "destructive";
}

/**
 * Aviso estándar en pantalla (el formato que ya usaba Inventario):
 * "Vence hoy: 2 guía(s)" — "Hoy: A, B · Mañana: C". Rojo si alguna vence hoy.
 */
export function expirationToast(s: ExpirationSummary, alertDay: AlertDay | null): ExpirationToast | null {
  if (!hasExpirations(s)) return null;
  const dayName = alertDay?.weekday ?? "siguiente día";
  const title =
    s.today.length > 0
      ? `Vence hoy: ${s.today.length} guía(s)`
      : s.tomorrow.length > 0
        ? `Vence mañana: ${s.tomorrow.length} guía(s)`
        : `Vence el ${dayName}: ${s.nextOpDay.length} guía(s)`;
  const description = [
    s.today.length > 0 ? `Hoy: ${s.today.join(", ")}` : "",
    s.tomorrow.length > 0 ? `Mañana: ${s.tomorrow.join(", ")}` : "",
    s.nextOpDay.length > 0 ? `${capitalizeDay(alertDay?.weekday ?? "siguiente")}: ${s.nextOpDay.join(", ")}` : "",
  ]
    .filter(Boolean)
    .join(" · ");
  return { title, description, variant: s.today.length > 0 ? "destructive" : undefined };
}

/** Etiqueta corta para listas/pastillas: "Vence hoy" / "Vence mañana" / "Vence lunes". */
export function expirationLabel(kind: ExpirationKind | null, alertDay: AlertDay | null): string | null {
  if (kind === "today") return "Vence hoy";
  if (kind === "tomorrow") return "Vence mañana";
  if (kind === "nextOpDay") return `Vence ${alertDay?.weekday ?? "siguiente día hábil"}`;
  return null;
}
