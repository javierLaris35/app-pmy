/**
 * Misma regla que el backend (pmy-api src/inventories/inventory-bodega.util.ts): lo que se cuenta en
 * un inventario ESTÁ en bodega y al guardarlo pasa a "En bodega". Las que el sistema da por
 * terminadas (entregada / devuelta / a cargo de FedEx) son conflicto: no se cambian.
 */
export type InventoryStatusAction = "toBodega" | "keep" | "conflict"
export type InventoryStatusFrom = "ruta" | "dex" | "pendiente" | "otro"

const CONFLICT = new Set([
  "entregado",
  "entregado_en_bodega",
  "entregado_por_fedex",
  "devuelto_a_fedex",
  "retorno_abandono_fedex",
  "acargo_de_fedex",
])
const KEEP = new Set(["en_bodega", "es_ocurre"])
const ROUTE = new Set(["en_ruta", "en_transito"])
const DEX = new Set([
  "rechazado",
  "no_entregado",
  "direccion_incorrecta",
  "cliente_no_disponible",
  "cambio_fecha_solicitado",
  "restriccion_seguridad_ubicacion",
  "no_se_pudo_recolectar_el_cobro",
  "demora_en_entrega",
  "empresa_cerrada",
  "otro",
  "dex03",
  "dex07",
  "dex08",
  "cambio_domicilio",
])

const norm = (s?: string | null) => String(s ?? "").trim().toLowerCase()

export function inventoryStatusAction(status?: string | null): InventoryStatusAction {
  const st = norm(status)
  if (CONFLICT.has(st)) return "conflict"
  if (KEEP.has(st)) return "keep"
  return "toBodega"
}

export function inventoryStatusFrom(status?: string | null): InventoryStatusFrom {
  const st = norm(status)
  if (ROUTE.has(st)) return "ruta"
  if (DEX.has(st)) return "dex"
  if (st === "pendiente") return "pendiente"
  return "otro"
}

export interface InventoryStatusSummary {
  inBodega: number
  corrected: number
  correctedFrom: Record<InventoryStatusFrom, number>
  conflicts: number
  skippedLater?: number
}

export const FROM_LABEL: Record<InventoryStatusFrom, string> = {
  ruta: "En ruta",
  dex: "con DEX",
  pendiente: "Pendiente",
  otro: "otro estatus",
}

/** Vista previa en la captura: qué va a pasar con los estatus al guardar. */
export function previewInventoryStatus(pkgs: { status?: string | null }[]): InventoryStatusSummary {
  const out: InventoryStatusSummary = { inBodega: 0, corrected: 0, correctedFrom: { ruta: 0, dex: 0, pendiente: 0, otro: 0 }, conflicts: 0 }
  for (const p of pkgs) {
    const a = inventoryStatusAction(p.status)
    if (a === "conflict") out.conflicts++
    else if (a === "keep") {
      if (norm(p.status) === "en_bodega") out.inBodega++
    } else {
      out.corrected++
      out.correctedFrom[inventoryStatusFrom(p.status)]++
      out.inBodega++
    }
  }
  return out
}

/** "12 En ruta · 20 con DEX · 5 Pendiente" (solo los grupos con algo). */
export function describeCorrectedFrom(from: Record<InventoryStatusFrom, number>): string {
  return (Object.keys(FROM_LABEL) as InventoryStatusFrom[])
    .filter((k) => from[k] > 0)
    .map((k) => `${from[k]} ${FROM_LABEL[k]}`)
    .join(" · ")
}
