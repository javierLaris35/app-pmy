/**
 * Fechas de Monitoreo en el día de negocio canónico: America/Hermosillo (UTC-7).
 * El navegador puede estar en otra zona (p. ej. Central, UTC-6); por eso los
 * rangos se mandan al backend como días calendario "YYYY-MM-DD", que el backend
 * interpreta en Hermosillo (DateTime.fromISO(..., { zone: 'America/Hermosillo' })).
 */
export const HMO_TZ = "America/Hermosillo"

export type DateRangeFilter = "day" | "week" | "month" | "custom"

const dayFmt = new Intl.DateTimeFormat("en-CA", { timeZone: HMO_TZ, year: "numeric", month: "2-digit", day: "2-digit" })

/** Día calendario en Hermosillo ("YYYY-MM-DD") de una fecha/ISO. */
export function hmoDay(value: string | Date | null | undefined): string {
  if (!value) return ""
  const d = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(d.getTime())) return ""
  return dayFmt.format(d)
}

export const todayHmo = () => hmoDay(new Date())

/** Suma días a un "YYYY-MM-DD" (aritmética en UTC, sin efectos de zona horaria). */
function addDays(day: string, n: number): string {
  const [y, m, d] = day.split("-").map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d + n))
  return dt.toISOString().slice(0, 10)
}

/**
 * Rango [start, end] (días calendario en Hermosillo) para el filtro elegido.
 * Semana = lunes a domingo; mes = del 1 al último día. Devuelve null si el
 * rango personalizado está incompleto.
 */
export function rangeFor(filter: DateRangeFilter, manualStart?: string, manualEnd?: string): { start: string; end: string } | null {
  const today = todayHmo()
  if (filter === "day") return { start: today, end: today }
  if (filter === "week") {
    const [y, m, d] = today.split("-").map(Number)
    const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay() // 0 = domingo
    const monday = addDays(today, dow === 0 ? -6 : 1 - dow)
    return { start: monday, end: addDays(monday, 6) }
  }
  if (filter === "month") {
    const [y, m] = today.split("-").map(Number)
    const last = new Date(Date.UTC(y, m, 0)).getUTCDate()
    const mm = String(m).padStart(2, "0")
    return { start: `${y}-${mm}-01`, end: `${y}-${mm}-${String(last).padStart(2, "0")}` }
  }
  if (!manualStart || !manualEnd) return null
  return manualStart <= manualEnd ? { start: manualStart, end: manualEnd } : { start: manualEnd, end: manualStart }
}

/** "16 dic 13:40" en hora de Hermosillo. */
export function hmoDateTime(value: string | Date | null | undefined): string {
  if (!value) return ""
  const d = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(d.getTime())) return ""
  return d.toLocaleString("es-MX", { timeZone: HMO_TZ, day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", hour12: false })
}
