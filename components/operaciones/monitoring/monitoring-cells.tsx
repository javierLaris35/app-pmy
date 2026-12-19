"use client"

import { Check, Truck, Warehouse, X } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { getStatusBadge } from "@/utils/shipment-status.utils"
import { cn } from "@/lib/utils"
import { MonitoringInfo } from "./monitoring-types"
import { hmoDateTime } from "./monitoring-dates"
import { vehicleLabel, dexLabel, driverName, dueOf, groupOf, hasPayment, isCollected, money, statusOf } from "./monitoring-model"

export function StatusCell({ p }: { p: MonitoringInfo }) {
  const info = getStatusBadge(statusOf(p))
  const Icon = info.icon
  const code = dexLabel(p.shipmentData.dexCode)
  // Si ya no está en DEX (p. ej. el inventario la regresó a bodega) el código es su "último DEX".
  const dex = code && statusOf(p) === "en_bodega" ? `último ${code}` : code
  return (
    <div>
      <Badge variant={info.variant} className={cn("whitespace-nowrap", info.color)}>
        <Icon className="mr-1 h-3 w-3" />
        {info.label}
      </Badge>
      {dex && <p className="mt-1 text-[11px] font-medium text-red-700">{dex}</p>}
    </div>
  )
}

export function TrackingCell({ p, origin = true }: { p: MonitoringInfo; origin?: boolean }) {
  const s = p.shipmentData
  const from = s.consolidated?.consNumber ? `Cons. ${s.consolidated.consNumber}` : s.unloading?.trackingNumber ? `Desemb. ${s.unloading.trackingNumber}` : ""
  const dhl = String(s.shipmentType).toLowerCase() === "dhl"
  return (
    <div className="min-w-[130px]">
      <p className="flex items-center gap-1.5 font-medium tabular-nums">
        {s.trackingNumber}
        {s.isCharge && <span className="rounded bg-violet-50 px-1 text-[10px] font-semibold text-violet-700 ring-1 ring-violet-600/20">F2</span>}
        {dhl && <span className="rounded bg-yellow-50 px-1 text-[10px] font-semibold text-yellow-800 ring-1 ring-yellow-600/30">DHL</span>}
      </p>
      {origin && from && <p className="text-[11px] text-muted-foreground">{from}</p>}
    </div>
  )
}

export function DueCell({ p }: { p: MonitoringInfo }) {
  const c = p.shipmentData.commitDateTime
  if (!c) return <span className="text-muted-foreground">—</span>
  const due = dueOf(p)
  return (
    <div className="whitespace-nowrap text-xs">
      <p className={due === "late" ? "font-medium text-red-700" : due === "today" ? "font-medium text-orange-700" : "text-muted-foreground"}>{hmoDateTime(c)}</p>
      {due && <p className={cn("text-[11px]", due === "late" ? "text-red-600" : "text-orange-600")}>{due === "late" ? "Vencida" : "Vence hoy"}</p>}
    </div>
  )
}

export function PayCell({ p }: { p: MonitoringInfo }) {
  const pay = p.shipmentData.payment
  if (!pay || !hasPayment(p)) return <span className="text-muted-foreground">—</span>
  const got = isCollected(p)
  return (
    <div className="whitespace-nowrap">
      <p className="font-medium tabular-nums">{money(Number(pay.amount))}</p>
      <p className={cn("text-[11px]", got ? "text-emerald-700" : "text-amber-700")}>{pay.type} · {got ? "recogido" : "por recoger"}</p>
    </div>
  )
}

export function WhereCell({ p }: { p: MonitoringInfo }) {
  if (p.packageDispatch) {
    const v = p.packageDispatch.vehicle
    return (
      <div className="flex items-start gap-1.5 text-sm">
        <Truck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
        <div className="min-w-0 max-w-[150px]">
          <p className="truncate">{driverName(p) || "Sin chofer"}</p>
          {v && <p className="truncate text-[11px] text-muted-foreground">{vehicleLabel(v)}</p>}
        </div>
      </div>
    )
  }
  const days = Number(p.shipmentData.daysInWareHouse) || 0
  return (
    <div className="flex items-start gap-1.5 text-sm text-amber-700">
      <Warehouse className="mt-0.5 h-3.5 w-3.5 shrink-0" />
      <div>
        <p>{p.shipmentData.ubication && p.shipmentData.ubication !== "EN BODEGA" ? p.shipmentData.ubication : "En bodega"}</p>
        {days > 0 && <p className="text-[11px] text-muted-foreground">{days} {days === 1 ? "día" : "días"} en bodega</p>}
      </div>
    </div>
  )
}

/**
 * Escaneo de salida. Solo sabemos qué guías NO lo tienen (reporte sin 67/44 de
 * las pendientes); para las entregadas no aplica y en bodega aún no toca.
 */
export function Scan67Cell({ p, no67, code }: { p: MonitoringInfo; no67: Set<string>; code: string }) {
  if (no67.has(p.shipmentData.trackingNumber))
    return <span className="inline-flex items-center gap-1 whitespace-nowrap rounded bg-red-50 px-1.5 py-0.5 text-xs font-medium text-red-700"><X className="h-3 w-3" />Sin {code}</span>
  const g = groupOf(p)
  if (g === "en_bodega") return <span className="text-muted-foreground">—</span>
  if (g === "entregado") return <span className="text-xs text-muted-foreground">No aplica</span>
  return <span className="inline-flex items-center gap-1 whitespace-nowrap text-xs text-muted-foreground"><Check className="h-3.5 w-3.5 text-emerald-600" />Con {code}</span>
}

export function RecipientCell({ p }: { p: MonitoringInfo }) {
  const s = p.shipmentData
  return (
    <div className="max-w-[180px]">
      <p className="truncate">{s.recipientName || "—"}</p>
      <p className="truncate text-[11px] text-muted-foreground">{[s.destination, s.recipientZip && `CP ${s.recipientZip}`].filter(Boolean).join(" · ")}</p>
    </div>
  )
}
