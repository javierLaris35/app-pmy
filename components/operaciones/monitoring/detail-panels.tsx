"use client"

import * as React from "react"
import type { ColumnDef, Table as TanstackTable } from "@tanstack/react-table"
import { AlarmClock, Banknote, CircleX, Copy, FileSpreadsheet, HandCoins, ScanLine, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { PmySpinner } from "@/components/ui/pmy-loader"
import { DataTable } from "@/components/data-table/data-table"
import { formatMexicanPhoneNumber, getLabelShipmentStatus } from "@/lib/utils"
import { toast } from "@/lib/toast"
import { cn } from "@/lib/utils"
import { getStatusBadge } from "@/utils/shipment-status.utils"
import { MonitoringInfo } from "./monitoring-types"
import { hmoDateTime, todayHmo } from "./monitoring-dates"
import { PanelKind, vehicleLabel, amountOf, dexLabel, driverName, dueOf, groupOf, hasPayment, isCollected, isToCollect, money } from "./monitoring-model"
import { DueCell, PayCell, StatusCell, TrackingCell, WhereCell } from "./monitoring-cells"
import { exportRowsToExcel } from "./monitoring-excel"
import { SidePanel } from "./side-panel"
import type { No67Response, ShipmentNo67 } from "./hooks/use-operation-alerts"

type Chip = { label: string; value: React.ReactNode; tone: "red" | "orange" | "sky" | "amber" | "green" | "indigo" | "slate" }

const TONE: Record<Chip["tone"], string> = {
  red: "bg-red-50 text-red-800", orange: "bg-orange-50 text-orange-800", sky: "bg-sky-50 text-sky-800",
  amber: "bg-amber-50 text-amber-800", green: "bg-emerald-50 text-emerald-800", indigo: "bg-indigo-50 text-indigo-800", slate: "bg-muted text-foreground",
}

const Addr = ({ t }: { t?: string }) => <span className="block max-w-[200px] truncate" title={t}>{t || "—"}</span>
const driverPlate = (p: MonitoringInfo) => [driverName(p), vehicleLabel(p.packageDispatch?.vehicle)].filter(Boolean).join(" - ")
const payText = (p: MonitoringInfo) => (p.shipmentData.payment ? `${p.shipmentData.payment.type} $${Number(p.shipmentData.payment.amount).toFixed(2)}` : "")
const countBy = <T,>(list: T[], key: (x: T) => string) => {
  const m: Record<string, number> = {}
  list.forEach((x) => { const k = key(x); m[k] = (m[k] || 0) + 1 })
  return Object.entries(m).sort((a, b) => b[1] - a[1])
}

// ─── Columnas (ids trackingNumber / recipientName: los usa la búsqueda del DataTable) ───
type P = MonitoringInfo
const cTracking: ColumnDef<P> = { id: "trackingNumber", accessorFn: (r) => r.shipmentData.trackingNumber, header: "Guía", cell: ({ row }) => <TrackingCell p={row.original} origin={false} />, enableHiding: false }
const cName: ColumnDef<P> = { id: "recipientName", accessorFn: (r) => r.shipmentData.recipientName ?? "", header: "Destinatario" }
const cAddr: ColumnDef<P> = { id: "direccion", accessorFn: (r) => r.shipmentData.recipientAddress ?? "", header: "Dirección", cell: ({ row }) => <Addr t={row.original.shipmentData.recipientAddress} /> }
const cZip: ColumnDef<P> = { id: "recipientZip", accessorFn: (r) => r.shipmentData.recipientZip ?? "", header: "CP" }
const cDest: ColumnDef<P> = { id: "destino", accessorFn: (r) => r.shipmentData.destination ?? "", header: "Destino" }
const cStatus: ColumnDef<P> = { id: "estado", accessorFn: (r) => getLabelShipmentStatus(r.shipmentData.shipmentStatus), header: "Estado", cell: ({ row }) => <StatusCell p={row.original} /> }
const cPay: ColumnDef<P> = { id: "pago", accessorFn: (r) => Number(r.shipmentData.payment?.amount) || 0, header: "Pago", cell: ({ row }) => <PayCell p={row.original} /> }
const cDriver: ColumnDef<P> = {
  id: "chofer", accessorFn: (r) => driverName(r), header: "Chofer",
  cell: ({ row }) => row.original.packageDispatch
    ? <div><p className="whitespace-nowrap">{driverName(row.original) || "—"}</p><p className="whitespace-nowrap text-[11px] text-muted-foreground">{vehicleLabel(row.original.packageDispatch.vehicle)}</p></div>
    : <span className="text-muted-foreground">—</span>,
}
const PAY_COLS: ColumnDef<P>[] = [cTracking, cName, cAddr, cZip, cDest, cDriver, cStatus, cPay]

const DEX_COLS: ColumnDef<P>[] = [
  cTracking, cName, cAddr,
  { id: "telefono", accessorFn: (r) => r.shipmentData.recipientPhone ?? "", header: "Teléfono", cell: ({ row }) => <span className="whitespace-nowrap tabular-nums">{row.original.shipmentData.recipientPhone ? formatMexicanPhoneNumber(row.original.shipmentData.recipientPhone) : "—"}</span> },
  { id: "tipo", accessorFn: (r) => String(r.shipmentData.shipmentType || "").toUpperCase(), header: "Tipo" },
  {
    id: "dias", accessorFn: (r) => Number(r.shipmentData.daysInWareHouse) || 0, header: "Días en ruta",
    cell: ({ getValue }) => { const d = getValue() as number; return <span className={cn("whitespace-nowrap tabular-nums", d > 3 ? "font-medium text-red-700" : "text-amber-700")}>{d} días</span> },
  },
  {
    id: "dex", accessorFn: (r) => r.shipmentData.dexCode ?? "", header: "DEX",
    cell: ({ row }) => {
      const s = row.original.shipmentData
      const label = getStatusBadge(s.shipmentStatus).label
      return s.dexCode
        ? <div><p className="font-medium text-red-700">{dexLabel(s.dexCode)}</p><p className="text-[11px] text-muted-foreground">{label}</p></div>
        : <span className="text-muted-foreground">{label}</span>
    },
  },
]

const HOY_COLS: ColumnDef<P>[] = [
  cTracking,
  { ...cStatus, header: "Estatus" },
  { id: "vence", accessorFn: (r) => r.shipmentData.commitDateTime ?? "", header: "Vence", cell: ({ row }) => <DueCell p={row.original} /> },
  { id: "ubicacion", accessorFn: (r) => driverName(r) || "En bodega", header: "Ubicación", cell: ({ row }) => <WhereCell p={row.original} /> },
  {
    id: "recipientName", accessorFn: (r) => `${r.shipmentData.recipientName ?? ""} ${r.shipmentData.recipientZip ?? ""}`, header: "Destino",
    cell: ({ row }) => {
      const s = row.original.shipmentData
      return <div className="max-w-[200px]"><p className="truncate">{s.recipientName || "—"}</p><p className="truncate text-[11px] text-muted-foreground">{[s.destination, s.recipientZip && `CP ${s.recipientZip}`].filter(Boolean).join(" · ")}</p></div>
    },
  },
  { id: "carga", accessorFn: (r) => (r.shipmentData.isCharge ? "F2" : ""), header: "Carga", cell: ({ getValue }) => (getValue() ? <Badge variant="outline">F2</Badge> : <span className="text-muted-foreground">—</span>) },
  cPay,
]

const S67_COLS: ColumnDef<ShipmentNo67>[] = [
  { id: "trackingNumber", accessorKey: "trackingNumber", header: "Guía", cell: ({ getValue }) => <span className="font-medium tabular-nums">{getValue() as string}</span>, enableHiding: false },
  { id: "recipientName", accessorFn: (r) => r.recipientName ?? "", header: "Destinatario" },
  { id: "direccion", accessorFn: (r) => r.recipientAddress ?? "", header: "Dirección", cell: ({ row }) => <Addr t={row.original.recipientAddress} /> },
  { id: "recipientZip", accessorFn: (r) => r.recipientZip ?? "", header: "CP" },
  {
    id: "estado", accessorFn: (r) => getLabelShipmentStatus(r.currentStatus), header: "Estado",
    cell: ({ row }) => {
      const info = getStatusBadge(row.original.currentStatus)
      const Icon = info.icon
      return <Badge variant={info.variant} className={cn("whitespace-nowrap", info.color)}><Icon className="mr-1 h-3 w-3" />{info.label}</Badge>
    },
  },
  { id: "compromiso", accessorFn: (r) => r.commitDateTime ?? "", header: "Fecha compromiso", cell: ({ row }) => <span className="whitespace-nowrap text-xs">{hmoDateTime(row.original.commitDateTime) || "—"}</span> },
  { id: "ultimo", accessorFn: (r) => r.lastStatusDate ?? "", header: "Último estatus", cell: ({ row }) => <span className="whitespace-nowrap text-xs tabular-nums">{hmoDateTime(row.original.lastStatusDate) || "—"}</span> },
]

interface PanelDef {
  title: string
  tab: string
  icon: React.ElementType
  iconClass: string
  desc: string
  total?: number
  data: any[]
  columns: ColumnDef<any>[]
  /** Guía de la fila (para copiar) y su paquete (para abrir el historial). */
  trackingOf: (row: any) => string
  chips: Chip[]
  exportRows: () => Record<string, unknown>[]
  file: string
  sheet: string
  loading?: boolean
}

export function DetailPanels({
  kind, onKind, onClose, packages, no67, no67Loading, code, canCheckNo67, onOpenPackage,
}: {
  kind: PanelKind | null
  onKind: (k: PanelKind) => void
  onClose: () => void
  packages: MonitoringInfo[]
  no67: No67Response | null
  no67Loading: boolean
  code: string
  canCheckNo67: boolean
  onOpenPackage: (p: MonitoringInfo) => void
}) {
  const [busy, setBusy] = React.useState(false)
  const tableRef = React.useRef<TanstackTable<any> | null>(null)
  const onTableReady = React.useCallback((t: TanstackTable<any>) => { tableRef.current = t }, [])

  const byTracking = React.useMemo(() => new Map(packages.map((p) => [p.shipmentData.trackingNumber, p])), [packages])

  const defs = React.useMemo((): Record<PanelKind, PanelDef> => {
    const dex = packages.filter((p) => groupOf(p) === "dex")
    const hoy = packages.filter((p) => dueOf(p) !== null)
    const cob = packages.filter(hasPayment)
    const liq = packages.filter(isCollected)
    const s67: ShipmentNo67[] = no67?.shipments ?? []
    const pkgTracking = (p: P) => p.shipmentData.trackingNumber
    const payExport = (list: P[]) => () => list.map((p) => ({
      "No. Guía": p.shipmentData.trackingNumber,
      Destinatario: p.shipmentData.recipientName || "",
      Dirección: p.shipmentData.recipientAddress || "",
      CP: p.shipmentData.recipientZip || "",
      Destino: p.shipmentData.destination || "",
      "Chofer/Vehículo": driverPlate(p),
      Estado: getLabelShipmentStatus(p.shipmentData.shipmentStatus),
      "Tipo de cobro": p.shipmentData.payment?.type || "",
      Cobro: Number(p.shipmentData.payment?.amount) || 0,
      Situación: isCollected(p) ? "Recogido" : "Por recoger",
    }))

    return {
      dex: {
        title: "DEX · no entregados", tab: "DEX", icon: CircleX, iconClass: "text-red-600",
        desc: "Guías con excepción de entrega, con días en ruta y código DEX.",
        data: dex, columns: DEX_COLS, trackingOf: pkgTracking,
        chips: countBy(dex, (p) => (p.shipmentData.dexCode ? dexLabel(p.shipmentData.dexCode) : getStatusBadge(p.shipmentData.shipmentStatus).label))
          .map(([k, v]) => ({ label: k, value: v, tone: "red" as const })),
        exportRows: () => dex.map((p) => ({
          "No. Guía": p.shipmentData.trackingNumber,
          Destinatario: p.shipmentData.recipientName || "",
          Dirección: p.shipmentData.recipientAddress || "",
          Teléfono: p.shipmentData.recipientPhone || "",
          Ciudad: p.shipmentData.destination || "",
          "Código Postal": p.shipmentData.recipientZip || "",
          "Tipo Envío": p.shipmentData.shipmentType || "",
          "Días en ruta": Number(p.shipmentData.daysInWareHouse) || 0,
          Estado: getLabelShipmentStatus(p.shipmentData.shipmentStatus),
          DEX: dexLabel(p.shipmentData.dexCode),
          "Fecha Compromiso": hmoDateTime(p.shipmentData.commitDateTime),
        })),
        file: "paquetes_dex", sheet: "DEX",
      },
      hoy: {
        title: "Vencen hoy sin entregar", tab: "Vencen hoy", icon: AlarmClock, iconClass: "text-orange-600",
        desc: "Fecha compromiso de hoy (hora de Hermosillo) o ya vencida, sin entregar.",
        data: hoy, columns: HOY_COLS, trackingOf: pkgTracking,
        chips: [
          { label: "Ya vencidas", value: hoy.filter((p) => dueOf(p) === "late").length, tone: "red" as const },
          { label: "Vencen hoy", value: hoy.filter((p) => dueOf(p) === "today").length, tone: "orange" as const },
          { label: "En ruta", value: hoy.filter((p) => groupOf(p) === "en_ruta").length, tone: "sky" as const },
          { label: "En bodega", value: hoy.filter((p) => groupOf(p) === "en_bodega").length, tone: "amber" as const },
          { label: "DEX", value: hoy.filter((p) => groupOf(p) === "dex").length, tone: "red" as const },
        ].filter((c) => c.value),
        exportRows: () => hoy.map((p) => ({
          "No. Guía": p.shipmentData.trackingNumber,
          Destinatario: p.shipmentData.recipientName || "",
          Dirección: p.shipmentData.recipientAddress || "",
          CP: p.shipmentData.recipientZip || "",
          Destino: p.shipmentData.destination || "",
          Chofer: driverName(p),
          Unidad: p.packageDispatch?.vehicle?.code || "",
          Placas: p.packageDispatch?.vehicle?.plateNumber || "",
          Estado: getLabelShipmentStatus(p.shipmentData.shipmentStatus),
          "Fecha compromiso": hmoDateTime(p.shipmentData.commitDateTime),
          Vencimiento: dueOf(p) === "late" ? "Vencida" : "Vence hoy",
          Carga: p.shipmentData.isCharge ? "F2" : "",
          Cobro: payText(p),
        })),
        file: "vencen_hoy", sheet: "Vencen hoy",
      },
      sin67: {
        title: `Sin escaneo ${code}`, tab: `Sin ${code}`, icon: ScanLine, iconClass: "text-indigo-600",
        desc: `Guías pendientes que FedEx no ha escaneado con código ${code}. El código sale de la configuración de la sucursal.`,
        loading: no67Loading, data: s67, columns: S67_COLS, trackingOf: (s: ShipmentNo67) => s.trackingNumber,
        chips: countBy(s67, (s) => { const p = byTracking.get(s.trackingNumber); return p ? driverName(p) || "Sin chofer" : "Sin chofer" })
          .map(([k, v]) => ({ label: k, value: v, tone: "indigo" as const })),
        exportRows: () => s67.map((s) => ({
          "No. Guía": s.trackingNumber,
          Destinatario: s.recipientName || "",
          Dirección: s.recipientAddress || "",
          CP: s.recipientZip || "",
          Chofer: (() => { const p = byTracking.get(s.trackingNumber); return p ? driverName(p) : "" })(),
          Estado: getLabelShipmentStatus(s.currentStatus),
          "Fecha compromiso": hmoDateTime(s.commitDateTime),
          "Último estatus": hmoDateTime(s.lastStatusDate),
        })),
        file: `sin_codigo_${code}`, sheet: `Sin ${code}`,
      },
      cob: {
        title: "Todos los cobros", tab: "Cobros", icon: Banknote, iconClass: "text-blue-600",
        desc: "Guías con cobro (COD / FTC), recogidos y por recoger.", total: amountOf(cob),
        data: cob, columns: PAY_COLS, trackingOf: pkgTracking,
        chips: [
          { label: "Por recoger", value: money(amountOf(cob.filter(isToCollect))), tone: "amber" as const },
          { label: "Recogidos · a liquidar", value: money(amountOf(liq)), tone: "green" as const },
          ...countBy(cob, (p) => p.shipmentData.payment?.type || "Otro").map(([k, v]) => ({ label: k, value: v, tone: "slate" as const })),
        ],
        exportRows: payExport(cob), file: "todos_los_cobros", sheet: "Todos los cobros",
      },
      liq: {
        title: "A liquidar a FedEx", tab: "A liquidar", icon: HandCoins, iconClass: "text-emerald-600",
        desc: "Cobros ya recogidos (guías entregadas con cobro). Es lo que se liquida a FedEx.", total: amountOf(liq),
        data: liq, columns: PAY_COLS, trackingOf: pkgTracking,
        chips: (() => {
          const m: Record<string, number> = {}
          liq.forEach((p) => { const k = driverName(p) || "Sin chofer"; m[k] = (m[k] || 0) + (Number(p.shipmentData.payment?.amount) || 0) })
          return Object.entries(m).sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ label: k, value: money(v), tone: "green" as const }))
        })(),
        exportRows: payExport(liq), file: "cobros_a_liquidar", sheet: "Cobros a liquidar",
      },
    }
  }, [packages, no67, no67Loading, code, byTracking])

  const order: PanelKind[] = canCheckNo67 ? ["dex", "hoy", "sin67", "cob", "liq"] : ["dex", "hoy", "cob", "liq"]
  const def = kind ? defs[kind] : null

  const doExport = async () => {
    if (!def || busy) return
    setBusy(true)
    try { await exportRowsToExcel(def.exportRows(), `${def.file}_${todayHmo()}`, def.sheet) }
    catch { toast.error("No se pudo generar el Excel") }
    finally { setBusy(false) }
  }
  /** Copia las guías que quedan tras la búsqueda/filtros de la tabla. */
  const copyAll = () => {
    if (!def) return
    const rows = tableRef.current?.getFilteredRowModel().rows.map((r) => r.original) ?? def.data
    if (!rows.length) return
    navigator.clipboard.writeText(rows.map(def.trackingOf).join("\n"))
      .then(() => toast.success(`${rows.length} ${rows.length === 1 ? "guía copiada" : "guías copiadas"}`))
  }
  const openRow = (row: any) => {
    const pkg = def ? byTracking.get(def.trackingOf(row)) : undefined
    if (pkg) onOpenPackage(pkg)
  }

  return (
    <SidePanel open={!!kind} onClose={onClose} label={def?.title ?? "Detalle"}>
      {def && kind && (
        <>
          <div className="border-b px-6 pb-4 pt-5">
            <div className="flex items-start gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-muted"><def.icon className={cn("h-5 w-5", def.iconClass)} /></span>
              <div className="min-w-0">
                <h2 className="text-lg font-semibold tracking-tight">{def.title} <span className="font-normal tabular-nums text-muted-foreground">{def.data.length}</span></h2>
                <p className="text-sm text-muted-foreground">{def.desc}</p>
              </div>
              {def.total !== undefined
                ? <div className="ml-auto text-right"><span className="block text-xs text-muted-foreground">Total</span><span className="block text-xl font-semibold tabular-nums">{money(def.total)}</span></div>
                : <span className="ml-auto" />}
              <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0" onClick={onClose} aria-label="Cerrar"><X className="h-4 w-4" /></Button>
            </div>
            {def.chips.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {def.chips.map((c) => (
                  <span key={c.label} className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs", TONE[c.tone])}>
                    {c.label}<span className="font-semibold tabular-nums">{c.value}</span>
                  </span>
                ))}
              </div>
            )}
            <div className="mt-4 flex flex-wrap rounded-lg bg-muted p-0.5" role="tablist">
              {order.map((k) => {
                const d = defs[k]
                const on = k === kind
                return (
                  <button
                    key={k} type="button" role="tab" aria-selected={on} onClick={() => onKind(k)}
                    className={cn("flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs", on ? "bg-background font-semibold shadow-sm" : "text-muted-foreground hover:text-foreground")}
                  >
                    <d.icon className={cn("h-3.5 w-3.5", d.iconClass)} />{d.tab}<span className="tabular-nums text-muted-foreground">{d.data.length}</span>
                  </button>
                )
              })}
            </div>
          </div>

          <div className="flex-1 overflow-auto px-6 py-4">
            {def.loading ? (
              <p className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground"><PmySpinner className="h-4 w-4" />Cargando…</p>
            ) : (
              <DataTable
                key={kind}
                columns={def.columns}
                data={def.data}
                searchPlaceholder="Buscar guía o destinatario"
                initialPageSize={20}
                hideSelectionCount
                dense
                onRowClick={openRow}
                onTableReady={onTableReady}
                toolbarExtra={
                  <>
                    <Button variant="outline" size="sm" className="h-8 text-xs" onClick={copyAll} disabled={!def.data.length} title="Copia las guías de la lista">
                      <Copy className="mr-1.5 h-3.5 w-3.5" />Copiar guías
                    </Button>
                    <Button size="sm" className="h-8 text-xs" onClick={doExport} disabled={!def.data.length || busy}>
                      {busy ? <PmySpinner className="mr-1.5 h-3.5 w-3.5" /> : <FileSpreadsheet className="mr-1.5 h-3.5 w-3.5" />}Exportar Excel
                    </Button>
                  </>
                }
              />
            )}
          </div>
          <div className="border-t px-6 py-2.5 text-right text-xs text-muted-foreground">Clic en una guía para ver su historial · Esc para cerrar</div>
        </>
      )}
    </SidePanel>
  )
}
