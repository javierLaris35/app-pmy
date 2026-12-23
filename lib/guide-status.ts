import type { GuideAlert, GuideStatusRow } from "@/lib/types/guide-status"
import type { DossierRecord, DossierInternalKind } from "@/lib/types/package-dossier"
import { carrierLabel } from "@/lib/package-dossier"
import { getStatusBadge } from "@/utils/shipment-status.utils"

/** Reporte "Estatus de guías": lógica pura (captura, filtros, resumen e historial). */

export const MAX_GUIDES = 1000
export const NOT_FOUND = "no_encontrada"
export const NO_BRANCH = "Sin sucursal"
export const NO_DRIVER = "Sin chofer"
export const NO_DEPARTURE = "Sin salida a ruta"

/** `pill` = filtro "Por revisar"; `label` = lo que dice la fila; `help` = qué significa. */
export const ALERTS: Record<GuideAlert, { pill: string; label: string; help: string }> = {
  no_encontrada: {
    pill: "No encontradas",
    label: "No existe en el sistema",
    help: "Revisa el número en la etiqueta o si falta cargar el consolidado.",
  },
  reentregada: {
    pill: "Entregadas y recargadas",
    label: "Ya se había entregado",
    help: "Un registro anterior de esta guía está entregado. Puede ser una carga duplicada.",
  },
  ruta_otro_dia: {
    pill: "En ruta de otro día",
    label: "En ruta desde otro día",
    help: "Su último movimiento es de un día anterior y no tiene entrega, DEX ni regreso a bodega.",
  },
  piezas: {
    pill: "Piezas con distinto estatus",
    label: "Piezas con distinto estatus",
    help: "No todas las piezas van igual. Abajo está el detalle por pieza.",
  },
  sin_movimientos: {
    pill: "Pendientes sin movimientos",
    label: "Sin movimientos",
    help: "Se cargó, pero no tiene ningún evento en su historial.",
  },
  baja: {
    pill: "Dadas de baja",
    label: "Dada de baja",
    help: "El único registro de esta guía está dado de baja en el sistema.",
  },
}
export const ALERT_KEYS = Object.keys(ALERTS) as GuideAlert[]

// ── Captura ──────────────────────────────────────────────────────────────────

export interface ParsedGuides {
  guides: string[]
  /** Cuántas veces de más venía una guía ya contada. */
  repeated: number
  /** Números que no tienen forma de guía (se avisan, no se consultan). */
  ignored: string[]
}

/** Saca las guías de cualquier texto pegado (columna de Excel, correo, WhatsApp). */
export function parseGuides(text: string): ParsedGuides {
  const ignored = new Set<string>()
  const clean = (text ?? "")
    .replace(/\u00a0/g, " ")
    // Excel convierte las guías largas a 3.86071E+11: ya no se pueden recuperar.
    .replace(/\b\d(?:[.,]\d+)?E\+\d+\b/gi, (m) => { ignored.add(m); return " " })
    // Como vienen impresas: "3860 7098 7588" (FedEx) y "28 9482 3842" (DHL).
    .replace(/(?<!\d|\d )(\d{4}) (\d{4}) (\d{4})(?! ?\d)/g, "$1$2$3")
    .replace(/(?<!\d|\d )(\d{2}) (\d{4}) (\d{4})(?! ?\d)/g, "$1$2$3")

  const all: string[] = []
  for (const token of clean.match(/[a-z0-9]+/gi) ?? []) {
    if (/^J?JD\d{10,}$/i.test(token)) all.push(token.toUpperCase())
    else if (/^\d{10,13}$/.test(token)) all.push(token)
    else if (/^\d{8,}$/.test(token)) ignored.add(token)
  }
  const guides = [...new Set(all)]
  return { guides, repeated: all.length - guides.length, ignored: [...ignored] }
}

export const isDhlNumber = (guide: string) => /^J?JD/.test(guide) || guide.length === 10

// ── Valores de cada fila ─────────────────────────────────────────────────────

export const rowStatus = (r: GuideStatusRow) => r.status ?? NOT_FOUND
export const rowBranch = (r: GuideStatusRow) => r.subsidiaryName ?? NO_BRANCH
export const rowDriver = (r: GuideStatusRow) => r.driver ?? (r.departureAt ? NO_DRIVER : NO_DEPARTURE)
export const guideStatusLabel = (status: string) => (status === NOT_FOUND ? "No encontrada" : getStatusBadge(status).label)

// ── Filtros ──────────────────────────────────────────────────────────────────

/** Ids de columna que se filtran; coinciden con los de la tabla. */
export type GuideFilterId = "subsidiary" | "status" | "carrier" | "driver" | "alerts"
export interface GuideFilter { id: string; value: unknown }

const FILTER_VALUES: Record<GuideFilterId, (r: GuideStatusRow) => string[]> = {
  subsidiary: (r) => [rowBranch(r)],
  status: (r) => [rowStatus(r)],
  carrier: (r) => [carrierLabel(r.carrier)],
  driver: (r) => [rowDriver(r)],
  alerts: (r) => r.alerts,
}

const searchText = (r: GuideStatusRow) =>
  [r.query, r.trackingNumber, r.consNumber, r.recipientName, r.recipientZip, r.subsidiaryName, r.driver, r.vehicle, r.unloadedBy, r.inventoriedBy, r.lastMovement?.description]
    .join(" ")
    .toLowerCase()

/** `skip` deja fuera un filtro: sirve para contar las opciones de ese mismo filtro. */
export function filterGuides(rows: GuideStatusRow[], filters: GuideFilter[], search = "", skip?: GuideFilterId): GuideStatusRow[] {
  const q = search.trim().toLowerCase()
  const active = filters.filter((f) => f.id !== skip && Array.isArray(f.value) && f.value.length > 0 && f.id in FILTER_VALUES)
  return rows.filter(
    (r) =>
      active.every((f) => FILTER_VALUES[f.id as GuideFilterId](r).some((v) => (f.value as string[]).includes(v))) &&
      (!q || searchText(r).includes(q)),
  )
}

/** Opciones de un filtro con cuántas guías quedarían, según los demás filtros puestos. */
export function filterOptions(rows: GuideStatusRow[], filters: GuideFilter[], search: string, id: Exclude<GuideFilterId, "alerts">) {
  const counts = new Map<string, number>()
  for (const r of rows) for (const v of FILTER_VALUES[id](r)) counts.set(v, 0)
  for (const r of filterGuides(rows, filters, search, id)) for (const v of FILTER_VALUES[id](r)) counts.set(v, (counts.get(v) ?? 0) + 1)
  return [...counts]
    .map(([value, count]) => ({ value, count, label: id === "status" ? guideStatusLabel(value) : value }))
    .sort((a, b) => a.label.localeCompare(b.label, "es"))
}

/** Descripción de los filtros puestos, para el encabezado del Excel. */
export function describeFilters(filters: GuideFilter[], search: string): string {
  const parts = filters.flatMap((f) =>
    (Array.isArray(f.value) ? (f.value as string[]) : []).map((v) =>
      f.id === "status" ? guideStatusLabel(v) : f.id === "alerts" ? ALERTS[v as GuideAlert]?.pill ?? v : v,
    ),
  )
  if (search.trim()) parts.push(`"${search.trim()}"`)
  return parts.length ? parts.join(", ") : "ninguno"
}

// ── Resumen por sucursal ─────────────────────────────────────────────────────

const STATUS_ORDER = ["pendiente", "en_bodega", "en_ruta", "entregado"]

/** Estatus presentes, en el orden de la operación; "No encontrada" siempre al final. */
export function statusesIn(rows: GuideStatusRow[]): string[] {
  const rank = (s: string) => (s === NOT_FOUND ? 99 : STATUS_ORDER.includes(s) ? STATUS_ORDER.indexOf(s) : 50)
  return [...new Set(rows.map(rowStatus))].sort((a, b) => rank(a) - rank(b) || guideStatusLabel(a).localeCompare(guideStatusLabel(b), "es"))
}

export interface BranchSummary { branch: string; counts: Record<string, number>; total: number }

export function summarizeByBranch(rows: GuideStatusRow[]): BranchSummary[] {
  const map = new Map<string, BranchSummary>()
  for (const r of rows) {
    const branch = rowBranch(r)
    const s = map.get(branch) ?? { branch, counts: {}, total: 0 }
    s.counts[rowStatus(r)] = (s.counts[rowStatus(r)] ?? 0) + 1
    s.total++
    map.set(branch, s)
  }
  return [...map.values()].sort(
    (a, b) => Number(a.branch === NO_BRANCH) - Number(b.branch === NO_BRANCH) || a.branch.localeCompare(b.branch, "es"),
  )
}

// ── Historial del panel ──────────────────────────────────────────────────────

export interface HistoryEntry {
  kind: Exclude<DossierInternalKind, "ingreso"> | "paqueteria"
  date: string | null
  title: string
  by: { label: string; name: string } | null
  info: string | null
  tag: string | null
}

/** Movimientos internos (con responsable) y eventos de FedEx/DHL, del más reciente al más viejo. */
export function buildHistory(record: DossierRecord): HistoryEntry[] {
  const internal = record.internalEvents.flatMap((e): HistoryEntry[] =>
    e.kind === "ingreso"
      ? []
      : [{
          kind: e.kind,
          date: e.date,
          title: e.title,
          by: e.by ? { label: e.by.label, name: e.by.name ?? "Sin registro" } : null,
          info: e.info ?? null,
          tag: e.tag,
        }],
  )
  const carrier = record.carrierEvents.map((e): HistoryEntry => ({
    kind: "paqueteria",
    date: e.date,
    title: e.description || getStatusBadge(e.status).label,
    by: null,
    info: [carrierLabel(record.carrier), e.code && `código ${e.code}`].filter(Boolean).join(" · "),
    tag: null,
  }))
  return [...internal, ...carrier].sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""))
}

/** Último responsable de cada tipo de movimiento, para "Quién la movió". */
export function lastResponsibles(history: HistoryEntry[]): HistoryEntry[] {
  const order: HistoryEntry["kind"][] = ["salida_ruta", "traspaso", "inventario", "desembarque", "devolucion", "cierre", "registro"]
  return order.flatMap((kind) => history.find((h) => h.kind === kind && h.by) ?? [])
}

// ── Fechas (siempre hora de Hermosillo, sin importar la computadora) ─────────

const partsFmt = new Intl.DateTimeFormat("en-GB", {
  timeZone: "America/Hermosillo", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
})

/** "23/12/2026 14:46"; `mode` "day" = solo la fecha, "short" = "23/12". */
export function hmoDate(value?: string | null, mode: "full" | "day" | "short" = "full"): string {
  if (!value) return ""
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return ""
  const p = Object.fromEntries(partsFmt.formatToParts(d).map((x) => [x.type, x.value]))
  if (mode === "short") return `${p.day}/${p.month}`
  const day = `${p.day}/${p.month}/${p.year}`
  return mode === "day" ? day : `${day} ${p.hour}:${p.minute}`
}
