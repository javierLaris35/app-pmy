import { MonitoringInfo } from "./monitoring-types"
import { STATUS_NO_ENTREGADOS } from "./monitoring-stats"
import { hmoDay, todayHmo } from "./monitoring-dates"
import { personName } from "@/components/selectors/picker-kit"

/**
 * Clasificación de cada guía para el Monitoreo (indicadores, chips de la tabla
 * y paneles de detalle). Un solo lugar para que todos cuenten igual.
 */

export type Group = "entregado" | "dex" | "en_ruta" | "en_bodega" | "otro"
export type Due = "late" | "today" | null
export type PanelKind = "dex" | "hoy" | "sin67" | "cob" | "liq"
export type FilterKey =
  | "todo" | "pend" | "ent" | "dex" | "hoy" | "porRec" | "recog" | "sin67" | "f2" | "bod" | "otro"

const DELIVERED = new Set(["entregado", "entregado_por_fedex", "entregado_en_bodega"])

export const statusOf = (p: MonitoringInfo) => p.shipmentData.shipmentStatus?.toLowerCase().trim() ?? ""

export function groupOf(p: MonitoringInfo): Group {
  const s = statusOf(p)
  if (s === "entregado") return "entregado"
  if (STATUS_NO_ENTREGADOS.includes(s)) return "dex"
  if (s === "en_ruta") return "en_ruta"
  if (s === "en_bodega" || s === "pendiente") return "en_bodega"
  return "otro"
}

/** Vencida o vence hoy (día de Hermosillo), solo si no está entregada. */
export function dueOf(p: MonitoringInfo): Due {
  const c = p.shipmentData.commitDateTime
  if (!c || DELIVERED.has(statusOf(p))) return null
  const day = hmoDay(c)
  const today = todayHmo()
  if (!day) return null
  return day < today ? "late" : day === today ? "today" : null
}

export const hasPayment = (p: MonitoringInfo) => (Number(p.shipmentData.payment?.amount) || 0) > 0
/** Cobro recogido = guía entregada con cobro (lo que se liquida a FedEx). */
export const isCollected = (p: MonitoringInfo) => hasPayment(p) && statusOf(p) === "entregado"
export const isToCollect = (p: MonitoringInfo) => hasPayment(p) && statusOf(p) !== "entregado"
export const amountOf = (list: MonitoringInfo[]) => list.reduce((s, p) => s + (Number(p.shipmentData.payment?.amount) || 0), 0)

export const driverName = (p: MonitoringInfo): string => {
  const d = p.packageDispatch?.driver
  // Formato estándar ("JOSE ROJO" → "Jose Rojo"); solo presentación.
  return personName(typeof d === "string" ? d : d?.name)
}

export const dexLabel = (code?: string | null) => (!code ? "" : /^dex/i.test(code) ? code.toUpperCase() : `DEX ${code}`)

export const money = (n: number) =>
  n.toLocaleString("es-MX", { style: "currency", currency: "MXN", minimumFractionDigits: 2 })

/** Filtros de la tabla (chips) e indicadores. `no67` = guías del reporte sin 67/44. */
export function matchesFilter(p: MonitoringInfo, key: FilterKey, no67: Set<string>): boolean {
  const g = groupOf(p)
  switch (key) {
    case "todo": return true
    case "pend": return g === "en_ruta" || g === "en_bodega"
    case "ent": return g === "entregado"
    case "dex": return g === "dex"
    case "hoy": return dueOf(p) !== null
    case "porRec": return isToCollect(p)
    case "recog": return isCollected(p)
    case "sin67": return no67.has(p.shipmentData.trackingNumber)
    case "f2": return !!p.shipmentData.isCharge
    case "bod": return g === "en_bodega"
    case "otro": return g === "otro"
  }
}

/** Orden "lo que requiere atención primero". */
export function attentionRank(p: MonitoringInfo, no67: Set<string>): number {
  const g = groupOf(p)
  const due = dueOf(p)
  if (g === "dex") return 0
  if (due === "late") return 1
  if (isToCollect(p)) return 2
  if (no67.has(p.shipmentData.trackingNumber)) return 3
  if (due === "today") return 4
  if (g === "en_ruta") return 5
  if (g === "en_bodega") return 6
  return 7
}

export const eventTime = (p: MonitoringInfo) => {
  const t = new Date(p.shipmentData.lastEventDate || p.shipmentData.createdDate || 0).getTime()
  return Number.isFinite(t) ? t : 0
}

export function getEfficiencyStatus(eficiencia: number) {
  if (eficiencia >= 90) return { text: "Excelente", badge: "bg-green-50 text-green-700 ring-green-600/20", value: "text-green-700" }
  if (eficiencia >= 70) return { text: "Bueno", badge: "bg-sky-50 text-sky-700 ring-sky-600/20", value: "text-sky-700" }
  if (eficiencia >= 50) return { text: "Regular", badge: "bg-amber-50 text-amber-800 ring-amber-600/20", value: "text-amber-700" }
  return { text: "Bajo", badge: "bg-red-50 text-red-700 ring-red-600/20", value: "text-red-700" }
}

export const trackingUrl = (p: MonitoringInfo) =>
  String(p.shipmentData.shipmentType).toLowerCase() === "dhl"
    ? `https://www.dhl.com/mx-es/home/rastreo.html?tracking-id=${p.shipmentData.trackingNumber}`
    : `https://www.fedex.com/fedextrack/?trknbr=${p.shipmentData.trackingNumber}`

/** Unidad legible: código (PMY-03), nombre y placas, sin repetir. */
export function vehicleLabel(v?: { code?: string | null; name?: string | null; plateNumber?: string | null } | null, withPlate = true): string {
  if (!v) return ""
  const parts = [v.code, v.name, withPlate ? v.plateNumber : null].map((x) => (x ?? "").trim()).filter(Boolean)
  const norm = (x: string) => x.toLowerCase().replace(/[^a-z0-9]/g, "")
  return parts.filter((x, i) => parts.findIndex((y) => norm(y) === norm(x)) === i).join(" · ")
}

/** Paradas de una salida a ruta: una por código postal + dirección iguales. */
export interface StopStats { total: number; pending: number; multi: number; max: number; packages: number }

// Sin mayúsculas, acentos, espacios ni puntuación: "Av. Juárez 12" = "AV JUAREZ 12".
const stopPart = (s?: string | null) =>
  (s ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, "")

export function stopsOf(list: MonitoringInfo[]): StopStats {
  const stops = new Map<string, { n: number; pending: boolean }>()
  for (const p of list) {
    const key = `${stopPart(p.shipmentData.recipientZip)}|${stopPart(p.shipmentData.recipientAddress)}`
    const g = groupOf(p)
    const cur = stops.get(key) ?? { n: 0, pending: false }
    cur.n++
    if (g === "en_ruta" || g === "en_bodega") cur.pending = true // aún no se visita
    stops.set(key, cur)
  }
  let pending = 0, multi = 0, max = 0
  stops.forEach((x) => { if (x.pending) pending++; if (x.n > 1) multi++; if (x.n > max) max = x.n })
  return { total: stops.size, pending, multi, max, packages: list.length }
}
