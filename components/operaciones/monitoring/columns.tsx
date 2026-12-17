"use client"

import { History, Truck, Warehouse } from "lucide-react"
import { ColumnDef } from "@tanstack/react-table"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { ShipmentHistoryModal } from "../envios/shipment-history-modal"
import { getStatusBadge } from "@/utils/shipment-status.utils"
import { DataTableColumnHeader } from "@/components/data-table/data-table-column-header"
import { MonitoringInfo } from "./monitoring-types"
import { hmoDateTime, hmoDay, todayHmo } from "./monitoring-dates"

const DELIVERED = new Set(["entregado", "entregado_por_fedex", "entregado_en_bodega"])
const money = (n: number) => n.toLocaleString("es-MX", { style: "currency", currency: "MXN", minimumFractionDigits: 2 })
const dexLabel = (code?: string | null) => (!code ? "" : /^dex/i.test(code) ? code.toUpperCase() : `DEX ${code}`)

export const columns: ColumnDef<MonitoringInfo>[] = [
  {
    id: "trackingNumber",
    accessorFn: (row) => row.shipmentData.trackingNumber,
    header: ({ column }) => <DataTableColumnHeader column={column} title="Guía" />,
    cell: ({ row }) => {
      const s = row.original.shipmentData
      const origin = s.consolidated?.consNumber ? `Cons. ${s.consolidated.consNumber}` : s.unloading?.trackingNumber ? `Desemb. ${s.unloading.trackingNumber}` : ""
      return (
        <div className="min-w-[130px]">
          <p className="font-medium tabular-nums">{s.trackingNumber}</p>
          {origin && <p className="text-[11px] text-muted-foreground">{origin}</p>}
        </div>
      )
    },
  },
  {
    id: "status",
    accessorFn: (row) => row.shipmentData.shipmentStatus,
    header: ({ column }) => <DataTableColumnHeader column={column} title="Estado" />,
    cell: ({ row }) => {
      const status = row.getValue("status") as string
      const info = getStatusBadge(status)
      const StatusIcon = info.icon
      const dex = dexLabel(row.original.shipmentData.dexCode)
      return (
        <div>
          <Badge variant={info.variant} className={`whitespace-nowrap ${info.color}`}>
            <StatusIcon className="mr-1 h-3 w-3" />
            {info.label}
          </Badge>
          {dex && <p className="mt-1 text-[11px] font-medium text-red-700">{dex}</p>}
        </div>
      )
    },
  },
  {
    id: "commitDateTime",
    accessorFn: (row) => row.shipmentData.commitDateTime,
    header: ({ column }) => <DataTableColumnHeader column={column} title="Vence" />,
    cell: ({ row }) => {
      const s = row.original.shipmentData
      if (!s.commitDateTime) return <span className="text-muted-foreground">—</span>
      const pending = !DELIVERED.has(s.shipmentStatus?.toLowerCase().trim() ?? "")
      const day = hmoDay(s.commitDateTime)
      const late = pending && day < todayHmo()
      const today = pending && day === todayHmo()
      return (
        <div className="whitespace-nowrap text-sm">
          <p className={late ? "font-medium text-red-700" : today ? "font-medium text-orange-700" : undefined}>{hmoDateTime(s.commitDateTime)}</p>
          {(late || today) && <p className={`text-[11px] ${late ? "text-red-700" : "text-orange-700"}`}>{late ? "Vencida" : "Vence hoy"}</p>}
        </div>
      )
    },
  },
  {
    id: "driver",
    accessorFn: (row) => row.packageDispatch?.driver ?? "",
    header: ({ column }) => <DataTableColumnHeader column={column} title="Ubicación" />,
    cell: ({ row }) => {
      const pkg = row.original
      if (pkg.packageDispatch) {
        return (
          <div className="flex items-start gap-2 text-sm">
            <Truck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            <div className="min-w-0">
              <p className="truncate font-medium">{pkg.packageDispatch.driver || "Sin chofer"}</p>
              {pkg.packageDispatch.vehicle && (
                <p className="truncate text-[11px] text-muted-foreground">
                  {[pkg.packageDispatch.vehicle.name, pkg.packageDispatch.vehicle.plateNumber].filter(Boolean).join(" · ")}
                </p>
              )}
            </div>
          </div>
        )
      }
      return (
        <div className="flex items-center gap-2 text-sm">
          <Warehouse className="h-3.5 w-3.5 text-muted-foreground" />
          <span>{pkg.shipmentData.ubication && pkg.shipmentData.ubication !== "EN BODEGA" ? pkg.shipmentData.ubication : "En bodega"}</span>
        </div>
      )
    },
  },
  {
    id: "destination",
    accessorFn: (row) => row.shipmentData.destination,
    header: ({ column }) => <DataTableColumnHeader column={column} title="Destino" />,
    cell: ({ row }) => {
      const s = row.original.shipmentData
      return (
        <div className="max-w-[220px]">
          <p className="truncate text-sm">{s.recipientName || s.destination || "—"}</p>
          <p className="truncate text-[11px] text-muted-foreground">{[s.destination, s.recipientZip && `CP ${s.recipientZip}`].filter(Boolean).join(" · ")}</p>
        </div>
      )
    },
  },
  {
    id: "isChargePackage", // sincronizado con el interruptor "Carga" de la barra
    accessorFn: (row) => row.shipmentData.isCharge,
    header: ({ column }) => <DataTableColumnHeader column={column} title="Carga" />,
    cell: ({ row }) => (row.getValue("isChargePackage") ? <Badge variant="outline">F2</Badge> : <span className="text-muted-foreground">—</span>),
  },
  {
    id: "payment",
    accessorFn: (row) => row.shipmentData.payment?.amount ?? 0,
    header: ({ column }) => <DataTableColumnHeader column={column} title="Cobro" />,
    cell: ({ row }) => {
      const s = row.original.shipmentData
      if (!s.payment) return <span className="text-muted-foreground">—</span>
      const collected = s.shipmentStatus?.toLowerCase().trim() === "entregado"
      return (
        <div className="whitespace-nowrap">
          <p className="font-medium tabular-nums">{money(s.payment.amount)}</p>
          <p className={`text-[11px] ${collected ? "text-emerald-700" : "text-amber-700"}`}>{s.payment.type} · {collected ? "cobrado" : "por cobrar"}</p>
        </div>
      )
    },
  },
  {
    id: "actions",
    header: "",
    cell: ({ row }) => {
      const pkg = row.original
      return (
        <div className="flex justify-end">
          <ShipmentHistoryModal
            shipmentId={pkg.shipmentData.id}
            trackingNumber={pkg.shipmentData.trackingNumber}
            isCharge={pkg.shipmentData.isCharge}
            trigger={
              <Button variant="ghost" className="h-8 w-8 p-0" aria-label="Ver historial">
                <History className="h-4 w-4" />
              </Button>
            }
          />
        </div>
      )
    },
  },
]
