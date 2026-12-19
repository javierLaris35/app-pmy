"use client"

import { AlertTriangle, ArrowRight } from "lucide-react"
import { getStatusBadge } from "@/utils/shipment-status.utils"
import { inventoryStatusAction } from "@/lib/inventory-bodega"
import { cn } from "@/lib/utils"

const PILL = "inline-flex items-center gap-1 whitespace-nowrap rounded-md px-1.5 py-0.5 text-[10px] font-medium ring-1 ring-inset"

/**
 * Qué hace el inventario con el estatus de un paquete:
 *  - "En ruta → En bodega" (se corrige; `when` = "al guardar" en la captura, "por este inventario" en el detalle)
 *  - "Entregado · Conflicto · no se cambia"
 * Nada si ya estaba En bodega.
 */
export function InventoryStatusChip({
  status,
  change,
  when,
}: {
  /** Estatus que tenía (en la captura: el actual; en el detalle: el que tenía al contarlo). */
  status?: string | null
  /** En el detalle viene del backend; en la captura se calcula con la regla. */
  change?: "corrected" | "conflict" | null
  when: string
}) {
  const action = change === undefined ? inventoryStatusAction(status) : change === "corrected" ? "toBodega" : change === "conflict" ? "conflict" : "keep"
  if (action === "keep" || !status) return null
  const info = getStatusBadge(status)
  if (action === "conflict") {
    return (
      <span className="inline-flex items-center gap-1">
        <span className={cn(PILL, "bg-emerald-50 text-emerald-700 ring-emerald-600/20")}>{info.label}</span>
        <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-md bg-amber-500 px-1.5 py-0.5 text-[10px] font-semibold text-white">
          <AlertTriangle className="h-3 w-3" />
          Conflicto · no se cambia
        </span>
      </span>
    )
  }
  return (
    <span className="inline-flex items-center gap-1">
      <span className={cn(PILL, "bg-muted text-foreground/80 ring-border")}>{info.label}</span>
      <ArrowRight className="h-3 w-3 text-muted-foreground" />
      <span className={cn(PILL, "bg-sky-50 text-sky-700 ring-sky-600/20")}>En bodega</span>
      <span className="text-[10px] text-sky-700">{when}</span>
    </span>
  )
}
