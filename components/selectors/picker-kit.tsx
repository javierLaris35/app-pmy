"use client"

/**
 * Piezas compartidas de los selectores con lista (consolidados, desembarques,
 * salidas a ruta, choferes, rutas, vehículos): un renglón por elemento,
 * agrupado por día cuando aplica, filtros con conteo, barra de tamaño y pie.
 */
import * as React from "react"
import { cn } from "@/lib/utils"

const DOW = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"]
const MON = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"]
const HMO = "America/Hermosillo"

/** Texto sin acentos y en minúsculas, para buscar. */
export const norm = (s: string) => (s ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")

/** Día (YYYY-MM-DD) tal como viene escrito en el string, sin convertir zona horaria. */
export const calendarDay = (s?: string | null) => s?.match(/^(\d{4}-\d{2}-\d{2})/)?.[1] ?? ""

/** Día (YYYY-MM-DD) del instante en hora de Hermosillo (día de negocio). */
export function hermosilloDay(s?: string | null): string {
  if (!s) return ""
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s
  const d = new Date(s)
  return Number.isNaN(d.getTime()) ? calendarDay(s) : new Intl.DateTimeFormat("en-CA", { timeZone: HMO }).format(d)
}

const todayKey = () => new Intl.DateTimeFormat("en-CA", { timeZone: HMO }).format(new Date())
const toDate = (key: string) => { const [y, m, d] = key.split("-").map(Number); return new Date(y, m - 1, d) }

/** "15 dic" */
export const shortDay = (key: string) => { if (!key) return ""; const d = toDate(key); return `${d.getDate()} ${MON[d.getMonth()]}` }

/** "Hoy · Mié 16 dic", "Ayer · Mar 15 dic", "Lun 14 dic" */
export function dayHeading(key: string) {
  if (!key) return "Sin fecha"
  const d = toDate(key)
  const base = `${DOW[d.getDay()]} ${d.getDate()} ${MON[d.getMonth()]}`
  const diff = Math.round((toDate(todayKey()).getTime() - d.getTime()) / 864e5)
  return diff === 0 ? `Hoy · ${base}` : diff === 1 ? `Ayer · ${base}` : base
}

/** Agrupa una lista ya ordenada por la llave (días consecutivos). */
export function groupConsecutive<T>(list: T[], key: (x: T) => string) {
  const out: { key: string; items: T[] }[] = []
  list.forEach((x) => {
    const k = key(x)
    const g = out[out.length - 1]
    if (g && g.key === k) g.items.push(x)
    else out.push({ key: k, items: [x] })
  })
  return out
}

/** Clases para que el encabezado de cada CommandGroup quede fijo al hacer scroll. */
export const STICKY_GROUP =
  "[&_[cmdk-group-heading]]:sticky [&_[cmdk-group-heading]]:top-0 [&_[cmdk-group-heading]]:z-10 [&_[cmdk-group-heading]]:bg-popover/95 [&_[cmdk-group-heading]]:backdrop-blur"

/** Encabezado de grupo: texto a la izquierda, resumen a la derecha. */
export const GroupHeading = ({ label, summary }: { label: React.ReactNode; summary?: React.ReactNode }) => (
  <span className="flex justify-between gap-2"><span>{label}</span>{summary != null && <span className="tabular-nums">{summary}</span>}</span>
)

/** Filtro tipo píldora con conteo. */
export function FilterPill({ on, onClick, children, count }: { on: boolean; onClick: () => void; children: React.ReactNode; count?: number }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs transition-colors",
        on ? "border-foreground bg-foreground text-background" : "text-muted-foreground hover:text-foreground",
      )}
    >
      {children}
      {count != null && <span className="tabular-nums opacity-70">{count}</span>}
    </button>
  )
}

/**
 * Píldoras "Todos" + una por valor de `keyOf`, con conteos. No se muestra si
 * todos los elementos tienen el mismo valor.
 */
export function FilterPills<T>({ items, keyOf, labelOf, value, onChange, order }: {
  items: T[]
  keyOf: (x: T) => string
  labelOf?: (k: string) => React.ReactNode
  value: string
  onChange: (k: string) => void
  order?: (a: string, b: string) => number
}) {
  const counts = React.useMemo(() => {
    const m = new Map<string, number>()
    items.forEach((x) => { const k = keyOf(x); if (k) m.set(k, (m.get(k) ?? 0) + 1) })
    const arr = Array.from(m.entries())
    return order ? arr.sort((a, b) => order(a[0], b[0])) : arr.sort((a, b) => b[1] - a[1])
  }, [items, keyOf, order])
  if (counts.length < 2) return null
  return (
    <div className="flex flex-wrap items-center gap-1 border-b px-3 py-2">
      <FilterPill on={value === "all"} onClick={() => onChange("all")} count={items.length}>Todos</FilterPill>
      {counts.map(([k, n]) => (
        <FilterPill key={k} on={value === k} onClick={() => onChange(value === k ? "all" : k)} count={n}>{labelOf ? labelOf(k) : k}</FilterPill>
      ))}
    </div>
  )
}

/** Barra de "elegir todos / limpiar" para selectores de varios. */
export function MultiBar({ selectedCount, visibleCount, filtered, onAll, onClear }: {
  selectedCount: number
  visibleCount: number
  filtered: boolean
  onAll: () => void
  onClear: () => void
}) {
  return (
    <div className="flex items-center gap-1 border-b px-3 py-1.5">
      <span className="text-xs tabular-nums text-muted-foreground">{selectedCount} elegido{selectedCount === 1 ? "" : "s"}</span>
      <span className="ml-auto flex gap-1">
        <button type="button" onClick={onAll} disabled={!visibleCount} className="rounded px-2 py-0.5 text-xs text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-50">
          Elegir {filtered ? "estos" : "todos"} ({visibleCount})
        </button>
        <button type="button" onClick={onClear} disabled={!selectedCount} className="rounded px-2 py-0.5 text-xs text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-50">
          Limpiar
        </button>
      </span>
    </div>
  )
}

/** Casilla de selección múltiple dentro de un renglón. */
export const CheckBox = ({ on }: { on: boolean }) => (
  <span className={cn("grid h-4 w-4 shrink-0 place-items-center rounded border", on ? "border-primary bg-primary text-primary-foreground" : "border-muted-foreground/40")}>
    {on && <svg viewBox="0 0 12 12" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="2"><path d="M2.5 6.5l2.2 2.2L9.5 3.8" /></svg>}
  </span>
)

/** Barra pequeña proporcional (tamaño relativo en la lista). */
export const SizeBar = ({ value, max }: { value: number; max: number }) => (
  <span className="h-1 w-12 overflow-hidden rounded-full bg-muted">
    <span className="block h-full rounded-full bg-slate-400" style={{ width: `${Math.max(6, ((value || 0) / (max || 1)) * 100)}%` }} />
  </span>
)

/** Pie de la lista: conteo y atajos de teclado. */
export const PickerFooter = ({ shown, total, noun }: { shown: number; total: number; noun?: string }) => (
  <div className="flex items-center justify-between border-t bg-muted/40 px-3 py-2 text-[11px] text-muted-foreground">
    <span>{shown} de {total}{noun ? ` ${noun}` : ""}</span>
    <span className="whitespace-nowrap">↑ ↓ · Enter · Esc</span>
  </div>
)

/**
 * Nombre de persona en formato estándar ("JOSE WENCESLAO BELTRAN" → "Jose Wenceslao Beltran").
 * Solo para mostrar: el dato guardado no cambia. Partículas en minúscula salvo al inicio
 * ("MARIA DE LA CRUZ" → "Maria de la Cruz"); respeta guiones y apóstrofos.
 */
const NAME_PARTICLES = new Set(["de", "del", "la", "las", "los", "y", "e", "van", "von"])
export const personName = (name?: string | null) =>
  (name ?? "").trim().replace(/\s+/g, " ").toLocaleLowerCase("es").split(" ").map((w, i) =>
    i > 0 && NAME_PARTICLES.has(w) ? w : w.replace(/(^|[-'])(\p{L})/gu, (_m, sep, ch) => sep + ch.toLocaleUpperCase("es")),
  ).join(" ")

/** Iniciales de un nombre ("ANGEL RUIZ" → "AR"). */
export const initials = (name: string) =>
  (name || "").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase()

/** Resumen de varios elegidos para el botón: "ANGEL, SAMUEL +1". */
export function MultiSummary({ names, placeholder }: { names: string[]; placeholder: React.ReactNode }) {
  if (!names.length) return <span className="truncate text-muted-foreground">{placeholder}</span>
  if (names.length === 1) return <span className="truncate">{names[0]}</span>
  return (
    <>
      <span className="truncate">{names.slice(0, 2).join(", ")}</span>
      {names.length > 2 && <span className="shrink-0 rounded bg-muted px-1.5 text-[11px] tabular-nums">+{names.length - 2}</span>}
      <span className="shrink-0 rounded-full bg-foreground px-1.5 text-[11px] tabular-nums text-background">{names.length}</span>
    </>
  )
}
