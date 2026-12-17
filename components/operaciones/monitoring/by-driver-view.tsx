"use client"

import * as React from "react"
import { MapPin, Warehouse } from "lucide-react"
import { toast } from "@/lib/toast"
import { MonitoringInfo } from "./monitoring-types"
import { STATUS_IGNORADOS, buildDestinationData } from "./monitoring-stats"
import { amountOf, driverName, groupOf, isCollected, isToCollect, money, statusOf } from "./monitoring-model"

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
}

/** Resumen por chofer (sustituye al "Dashboard"): avance, DEX, cobros y sin 67 de cada salida a ruta. */
export function ByDriverView({ packages, no67, code, showScan, captureRef }: {
  packages: MonitoringInfo[]
  no67: Set<string>
  code: string
  showScan: boolean
  captureRef?: React.Ref<HTMLDivElement>
}) {
  const { rows, bodega } = React.useMemo(() => {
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
        id, driver: driverName(list[0]) || "Sin chofer", vehicle: d.vehicle?.name ?? "", plate: d.vehicle?.plateNumber ?? "", dispatch: d.trackingNumber ?? "",
        total: list.length,
        ent: list.filter((p) => groupOf(p) === "entregado").length,
        dex: list.filter((p) => groupOf(p) === "dex").length,
        porRec: porRec.length, porRecAmt: amountOf(porRec), recog: recog.length, recogAmt: amountOf(recog),
        sin67: list.filter((p) => no67.has(p.shipmentData.trackingNumber)).length,
      }
    }).sort((a, b) => a.driver.localeCompare(b.driver))
    return { rows: out, bodega: bod.length }
  }, [packages, no67])

  const top = React.useMemo(() => buildDestinationData(packages), [packages])
  const max = top[0]?.value || 1

  const copy = (t: string) => navigator.clipboard.writeText(t).then(() => toast.success("Número de salida copiado"))

  return (
    <div ref={captureRef} className="grid gap-4 xl:grid-cols-[1fr_320px]">
      <div className="overflow-hidden rounded-xl border bg-card">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
              <tr>
                <th className="px-4 py-2 font-medium">Chofer</th>
                <th className="px-3 py-2 font-medium">Efectividad</th>
                <th className="px-3 py-2 font-medium">Guías</th>
                <th className="px-3 py-2 font-medium">Entregadas</th>
                <th className="px-3 py-2 font-medium">DEX</th>
                <th className="px-3 py-2 font-medium">Cobro por recoger</th>
                <th className="px-3 py-2 font-medium">A liquidar</th>
                {showScan && <th className="px-3 py-2 font-medium">Sin {code}</th>}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const intentos = r.ent + r.dex
                const efec = intentos ? Math.round((r.ent / intentos) * 100) : 0
                return (
                  <tr key={r.id} className="border-b last:border-0">
                    <td className="px-4 py-3">
                      <p className="font-medium">{r.driver}</p>
                      <p className="text-[11px] text-muted-foreground">
                        {[r.vehicle, r.plate].filter(Boolean).join(" · ")}
                        {r.dispatch && <> · <button type="button" onClick={() => copy(r.dispatch)} className="tabular-nums underline decoration-dotted hover:text-foreground" title="Copiar número de salida">{r.dispatch}</button></>}
                      </p>
                    </td>
                    <td className="w-56 px-3 py-3">
                      <div className="flex items-center gap-2">
                        <span className="flex h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                          <span className="bg-emerald-600" style={{ width: `${r.total ? (r.ent / r.total) * 100 : 0}%` }} />
                          <span className="bg-red-500" style={{ width: `${r.total ? (r.dex / r.total) * 100 : 0}%` }} />
                        </span>
                        <span className="w-9 text-right text-xs tabular-nums" title="Entregadas / (entregadas + DEX)">{efec}%</span>
                      </div>
                    </td>
                    <td className="px-3 py-3 tabular-nums">{r.total}</td>
                    <td className="px-3 py-3 tabular-nums">{r.ent}</td>
                    <td className={`px-3 py-3 tabular-nums ${r.dex ? "text-red-700" : "text-muted-foreground"}`}>{r.dex}</td>
                    <td className="px-3 py-3 tabular-nums">{r.porRec ? <>{money(r.porRecAmt)} <span className="text-[11px] text-muted-foreground">({r.porRec})</span></> : <span className="text-muted-foreground">—</span>}</td>
                    <td className="px-3 py-3 tabular-nums">{r.recog ? <>{money(r.recogAmt)} <span className="text-[11px] text-muted-foreground">({r.recog})</span></> : <span className="text-muted-foreground">—</span>}</td>
                    {showScan && <td className={`px-3 py-3 tabular-nums ${r.sin67 ? "font-medium text-red-700" : "text-muted-foreground"}`}>{r.sin67}</td>}
                  </tr>
                )
              })}
              {bodega > 0 && (
                <tr className="border-b last:border-0">
                  <td className="px-4 py-3 text-muted-foreground" colSpan={2}><Warehouse className="mr-1 inline h-4 w-4 align-[-3px] text-amber-600" />Siguen en bodega</td>
                  <td className="px-3 py-3 tabular-nums">{bodega}</td>
                  <td colSpan={showScan ? 5 : 4} className="px-3 py-3 text-xs text-muted-foreground">No han salido a ruta</td>
                </tr>
              )}
              {!rows.length && !bodega && (
                <tr><td colSpan={8} className="px-4 py-10 text-center text-sm text-muted-foreground">Sin guías para resumir.</td></tr>
              )}
            </tbody>
          </table>
        </div>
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
