"use client"

import * as React from "react"
import type { ColumnDef } from "@tanstack/react-table"
import { MapPin, Warehouse } from "lucide-react"
import { DataTable } from "@/components/data-table/data-table"
import { toast } from "@/lib/toast"
import { MonitoringInfo } from "./monitoring-types"
import { STATUS_IGNORADOS, buildDestinationData } from "./monitoring-stats"
import { vehicleLabel, amountOf, driverName, groupOf, isCollected, isToCollect, money, statusOf } from "./monitoring-model"

interface DriverRow {
  id: string
  driver: string
  vehicle: string
  plate: string
  dispatch: string
  total: number
  ent: number
  dex: number
  porRec: number
  porRecAmt: number
  recog: number
  recogAmt: number
  sin67: number
  /** Renglón "Siguen en bodega" (guías sin salida a ruta). */
  bodega?: boolean
  /** De las guías sin salida, cuántas siguen en bodega. */
  enBodega?: number
}

/** Resumen por chofer (sustituye al "Dashboard"): avance, DEX, cobros y sin 67 de cada salida a ruta. */
export function ByDriverView({ packages, no67, code, showScan, captureRef }: {
  packages: MonitoringInfo[]
  no67: Set<string>
  code: string
  showScan: boolean
  captureRef?: React.Ref<HTMLDivElement>
}) {
  const { rows } = React.useMemo(() => {
    const map = new Map<string, MonitoringInfo[]>()
    const bod: MonitoringInfo[] = []
    packages.forEach((p) => {
      if (STATUS_IGNORADOS.includes(statusOf(p))) return
      const id = p.packageDispatch?.id
      if (!id) { bod.push(p); return }
      if (!map.has(id)) map.set(id, [])
      map.get(id)!.push(p)
    })
    const out: DriverRow[] = Array.from(map.entries()).map(([id, list]) => {
      const d = list[0].packageDispatch!
      const porRec = list.filter(isToCollect)
      const recog = list.filter(isCollected)
      return {
        id, driver: driverName(list[0]) || "Sin chofer", vehicle: vehicleLabel(d.vehicle, false), plate: d.vehicle?.plateNumber ?? "", dispatch: d.trackingNumber ?? "",
        total: list.length,
        ent: list.filter((p) => groupOf(p) === "entregado").length,
        dex: list.filter((p) => groupOf(p) === "dex").length,
        porRec: porRec.length, porRecAmt: amountOf(porRec), recog: recog.length, recogAmt: amountOf(recog),
        sin67: list.filter((p) => no67.has(p.shipmentData.trackingNumber)).length,
      }
    }).sort((a, b) => a.driver.localeCompare(b.driver))
    if (bod.length) {
      const porRec = bod.filter(isToCollect)
      const recog = bod.filter(isCollected)
      out.push({
        id: "__bodega", driver: "Sin salida a ruta", vehicle: "", plate: "", dispatch: "", bodega: true,
        enBodega: bod.filter((p) => groupOf(p) === "en_bodega").length,
        total: bod.length,
        ent: bod.filter((p) => groupOf(p) === "entregado").length,
        dex: bod.filter((p) => groupOf(p) === "dex").length,
        porRec: porRec.length, porRecAmt: amountOf(porRec), recog: recog.length, recogAmt: amountOf(recog),
        sin67: bod.filter((p) => no67.has(p.shipmentData.trackingNumber)).length,
      })
    }
    return { rows: out }
  }, [packages, no67])

  const top = React.useMemo(() => buildDestinationData(packages), [packages])
  const max = top[0]?.value || 1

  const copy = (t: string) => navigator.clipboard.writeText(t).then(() => toast.success("Número de salida copiado"))
  const efecOf = (r: DriverRow) => { const i = r.ent + r.dex; return i ? Math.round((r.ent / i) * 100) : 0 }
  const dash = <span className="text-muted-foreground">—</span>

  const columns = React.useMemo((): ColumnDef<DriverRow>[] => [
    {
      id: "chofer", accessorFn: (r) => r.driver, header: "Chofer", enableHiding: false,
      cell: ({ row: { original: r } }) => r.bodega
        ? <div>
            <p className="font-medium"><Warehouse className="mr-1 inline h-4 w-4 align-[-3px] text-amber-600" />Sin salida a ruta</p>
            <p className="text-[11px] text-muted-foreground">{r.enBodega} siguen en bodega</p>
          </div>
        : <div>
            <p className="font-medium">{r.driver}</p>
            <p className="text-[11px] text-muted-foreground">
              {[r.vehicle, r.plate].filter(Boolean).join(" · ")}
              {r.dispatch && <> · <button type="button" onClick={() => copy(r.dispatch)} className="tabular-nums underline decoration-dotted hover:text-foreground" title="Copiar número de salida">{r.dispatch}</button></>}
            </p>
          </div>,
    },
    {
      id: "efectividad", accessorFn: (r) => (r.bodega ? -1 : efecOf(r)), header: "Efectividad",
      cell: ({ row: { original: r } }) => r.bodega ? null : (
        <div className="flex w-36 items-center gap-2">
          <span className="flex h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
            <span className="bg-emerald-600" style={{ width: `${r.total ? (r.ent / r.total) * 100 : 0}%` }} />
            <span className="bg-red-500" style={{ width: `${r.total ? (r.dex / r.total) * 100 : 0}%` }} />
          </span>
          <span className="w-9 text-right text-xs tabular-nums" title="Entregadas / (entregadas + DEX)">{efecOf(r)}%</span>
        </div>
      ),
    },
    { id: "guias", accessorKey: "total", header: "Guías", cell: ({ row: { original: r } }) => <span className="tabular-nums">{r.total}</span> },
    { id: "entregadas", accessorKey: "ent", header: "Entregadas", cell: ({ row: { original: r } }) => (<span className="tabular-nums">{r.ent}</span>) },
    { id: "dex", accessorKey: "dex", header: "DEX", cell: ({ row: { original: r } }) => (<span className={`tabular-nums ${r.dex ? "text-red-700" : "text-muted-foreground"}`}>{r.dex}</span>) },
    {
      id: "porRecoger", accessorKey: "porRecAmt", header: "Cobro por recoger",
      cell: ({ row: { original: r } }) => (r.porRec ? <span className="tabular-nums">{money(r.porRecAmt)} <span className="text-[11px] text-muted-foreground">({r.porRec})</span></span> : dash),
    },
    {
      id: "aLiquidar", accessorKey: "recogAmt", header: "A liquidar",
      cell: ({ row: { original: r } }) => (r.recog ? <span className="tabular-nums">{money(r.recogAmt)} <span className="text-[11px] text-muted-foreground">({r.recog})</span></span> : dash),
    },
    ...(showScan ? [{
      id: "sin67", accessorKey: "sin67", header: `Sin ${code}`,
      cell: ({ row: { original: r } }: { row: { original: DriverRow } }) => (<span className={`tabular-nums ${r.sin67 ? "font-medium text-red-700" : "text-muted-foreground"}`}>{r.sin67}</span>),
    } as ColumnDef<DriverRow>] : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
  ], [showScan, code])

  return (
    <div ref={captureRef} className="grid gap-4 min-[1700px]:grid-cols-[1fr_300px]">
      <div className="min-w-0 rounded-xl border bg-card p-4">
        <DataTable columns={columns} data={rows} hideToolbar hideSelectionCount dense initialPageSize={50} rowClassName={(r) => (r.bodega ? "bg-amber-50/40" : undefined)} />
      </div>
      <div className="rounded-xl border bg-card p-4">
        <p className="flex items-center gap-1.5 text-sm font-medium"><MapPin className="h-4 w-4 text-muted-foreground" />Top 10 destinos</p>
        <div className="mt-3 space-y-2">
          {top.map((d) => (
            <div key={d.name} className="text-xs">
              <div className="flex justify-between gap-2"><span className="truncate">{d.name}</span><span className="tabular-nums text-muted-foreground">{d.value}</span></div>
              <div className="mt-1 h-1.5 rounded-full bg-muted"><div className="h-1.5 rounded-full bg-primary" style={{ width: `${(d.value / max) * 100}%` }} /></div>
            </div>
          ))}
          {!top.length && <p className="text-xs text-muted-foreground">Sin destinos.</p>}
        </div>
      </div>
    </div>
  )
}
