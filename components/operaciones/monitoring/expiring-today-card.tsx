"use client"

import * as React from "react"
import { Download, AlertCircle, ScanLine } from "lucide-react"
import * as XLSX from "xlsx"
import { PmyLoader } from "@/components/ui/pmy-loader"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog"
import { DataTable } from "@/components/data-table/data-table"
import {
  getShipmentsNo67ByConsolidated,
  getShipmentsNo67ByPackageDispatch,
  getShipmentsNo67ByUnloading,
} from "@/lib/services/monitoring/monitoring"
import { getLabelShipmentStatus } from "@/lib/utils"
import { columns } from "./columns"
import { MonitoringInfo } from "./monitoring-types"
import { hmoDay, hmoDateTime, todayHmo } from "./monitoring-dates"

interface ShipmentNo67 {
  trackingNumber: string
  recipientAddress?: string
  recipientName?: string
  recipientCity?: string
  recipientZip?: string
  currentStatus: string
  commitDateTime?: string
  lastStatusDate?: string
}

interface No67Response {
  count: number
  shipments: ShipmentNo67[]
  /** Código que revisa la sucursal según su configuración (67 o 44). */
  code?: "67" | "44"
}

export type EntityType = "consolidado" | "desembarque" | "ruta"

const DELIVERED = new Set(["entregado", "entregado_por_fedex", "entregado_en_bodega"])

/**
 * Alertas operativas de la selección: guías que vencen hoy (día de Hermosillo)
 * sin entregar, y guías sin escaneo de salida (67 o 44, según la sucursal).
 * Sin `entityId` (p. ej. en historial) no consulta el sin 67.
 */
export function useOperationAlerts(params: {
  packagesData: MonitoringInfo[]
  entityId?: string
  entityType: EntityType
  subsidiaryId?: string
}) {
  const { packagesData, entityId, entityType, subsidiaryId } = params
  const [no67, setNo67] = React.useState<No67Response | null>(null)
  const [isLoadingNo67, setIsLoadingNo67] = React.useState(false)

  const expiringToday = React.useMemo(() => {
    const today = todayHmo()
    return packagesData.filter((pkg) => {
      const status = pkg.shipmentData.shipmentStatus?.toLowerCase().trim() ?? ""
      return hmoDay(pkg.shipmentData.commitDateTime) === today && !DELIVERED.has(status)
    })
  }, [packagesData])

  React.useEffect(() => {
    if (!entityId || !subsidiaryId) {
      setNo67(null)
      return
    }
    let alive = true
    setIsLoadingNo67(true)
    const load =
      entityType === "consolidado" ? getShipmentsNo67ByConsolidated
      : entityType === "desembarque" ? getShipmentsNo67ByUnloading
      : getShipmentsNo67ByPackageDispatch
    load(entityId, subsidiaryId)
      .then((res: No67Response) => { if (alive) setNo67(res) })
      .catch(() => { if (alive) setNo67(null) })
      .finally(() => { if (alive) setIsLoadingNo67(false) })
    return () => { alive = false }
    // Se vuelve a pedir cuando cambian los paquetes (p. ej. tras actualizar desde FedEx).
  }, [entityId, entityType, subsidiaryId, packagesData])

  return { expiringToday, no67, isLoadingNo67, code: no67?.code ?? "67", canCheckNo67: !!entityId }
}

function downloadSheet(rows: Record<string, unknown>[], sheet: string, file: string) {
  const worksheet = XLSX.utils.json_to_sheet(rows)
  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, worksheet, sheet)
  XLSX.writeFile(workbook, `${file}_${todayHmo()}.xlsx`)
}

export function ExpiringTodayDialog({ open, onOpenChange, packages }: {
  open: boolean
  onOpenChange: (v: boolean) => void
  packages: MonitoringInfo[]
}) {
  const handleExport = () =>
    downloadSheet(
      packages.map((pkg) => ({
        "No. Guía": pkg.shipmentData.trackingNumber,
        Destinatario: pkg.shipmentData.recipientName || "",
        Dirección: pkg.shipmentData.recipientAddress || "",
        CP: pkg.shipmentData.recipientZip || "",
        Destino: pkg.shipmentData.destination || "",
        Chofer: pkg.packageDispatch?.driver || "",
        Placas: pkg.packageDispatch?.vehicle?.plateNumber || "",
        Estado: getLabelShipmentStatus(pkg.shipmentData.shipmentStatus),
        Cobro: pkg.shipmentData.payment ? `${pkg.shipmentData.payment.type} $${pkg.shipmentData.payment.amount.toFixed(2)}` : "",
        "Fecha compromiso": hmoDateTime(pkg.shipmentData.commitDateTime),
      })),
      "Vencen hoy",
      "vencen_hoy",
    )

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90vh] max-w-[95vw] flex-col md:max-w-5xl">
        <DialogHeader className="flex-row items-center justify-between gap-4 space-y-0">
          <div>
            <DialogTitle className="flex items-center gap-2 text-base">
              <AlertCircle className="h-4 w-4 text-red-600" /> Vencen hoy sin entregar ({packages.length})
            </DialogTitle>
            <DialogDescription>Fecha compromiso de hoy, hora de Hermosillo.</DialogDescription>
          </div>
          <Button onClick={handleExport} variant="outline" size="sm" disabled={!packages.length}>
            <Download className="mr-2 h-4 w-4" /> Excel
          </Button>
        </DialogHeader>
        <div className="flex-1 overflow-auto">
          <DataTable columns={columns} data={packages} searchKey="trackingNumber" />
        </div>
      </DialogContent>
    </Dialog>
  )
}

export function No67Dialog({ open, onOpenChange, data, isLoading, code }: {
  open: boolean
  onOpenChange: (v: boolean) => void
  data: No67Response | null
  isLoading: boolean
  code: string
}) {
  const rows = data?.shipments ?? []
  const cols = React.useMemo(() => [
    { accessorKey: "trackingNumber", header: "No. guía" },
    { accessorKey: "recipientName", header: "Destinatario" },
    {
      accessorKey: "recipientAddress",
      header: "Dirección",
      cell: ({ row }: { row: any }) => (
        <div className="max-w-[220px] truncate" title={row.original.recipientAddress}>{row.original.recipientAddress}</div>
      ),
    },
    { accessorKey: "recipientZip", header: "CP" },
    {
      accessorKey: "currentStatus",
      header: "Estado",
      cell: ({ row }: { row: any }) => getLabelShipmentStatus(row.original.currentStatus),
    },
    {
      accessorKey: "lastStatusDate",
      header: "Último estatus",
      cell: ({ row }: { row: any }) => hmoDateTime(row.original.lastStatusDate) || "—",
    },
  ], [])

  const handleExport = () =>
    downloadSheet(
      rows.map((s) => ({
        "No. Guía": s.trackingNumber,
        Destinatario: s.recipientName || "",
        Dirección: s.recipientAddress || "",
        CP: s.recipientZip || "",
        Estado: getLabelShipmentStatus(s.currentStatus),
        "Fecha compromiso": hmoDateTime(s.commitDateTime),
        "Último estatus": hmoDateTime(s.lastStatusDate),
      })),
      `Sin ${code}`,
      `sin_codigo_${code}`,
    )

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90vh] max-w-[95vw] flex-col md:max-w-5xl">
        <DialogHeader className="flex-row items-center justify-between gap-4 space-y-0">
          <div>
            <DialogTitle className="flex items-center gap-2 text-base">
              <ScanLine className="h-4 w-4 text-indigo-600" /> Sin escaneo {code} ({data?.count ?? 0})
            </DialogTitle>
            <DialogDescription>Guías pendientes que FedEx no ha escaneado con código {code}.</DialogDescription>
          </div>
          <Button onClick={handleExport} variant="outline" size="sm" disabled={!rows.length}>
            <Download className="mr-2 h-4 w-4" /> Excel
          </Button>
        </DialogHeader>
        <div className="flex-1 overflow-auto">
          {isLoading ? (
            <PmyLoader size="sm" text="Revisando escaneos…" className="py-10" />
          ) : (
            <DataTable columns={cols} data={rows} searchKey="trackingNumber" />
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
