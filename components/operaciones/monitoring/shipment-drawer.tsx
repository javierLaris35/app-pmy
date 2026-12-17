"use client"

import * as React from "react"
import { Copy, ExternalLink, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { PmySpinner } from "@/components/ui/pmy-loader"
import { getHistoryById } from "@/lib/services/shipments"
import { formatMexicanPhoneNumber } from "@/lib/utils"
import { toast } from "@/lib/toast"
import { MonitoringInfo } from "./monitoring-types"
import { hmoDateTime } from "./monitoring-dates"
import { vehicleLabel, dexLabel, driverName, groupOf, hasPayment, isCollected, money, trackingUrl } from "./monitoring-model"
import { DueCell, StatusCell } from "./monitoring-cells"
import { SidePanel } from "./side-panel"

interface HistoryEvent {
  date: string
  eventType: string
  description: string
  city: string | null
  state: string | null
}

/** Historial de una guía en un panel lateral (se abre encima de la tabla o de un panel). */
export function ShipmentDrawer({ pkg, onClose, no67, code, level = 1 }: {
  pkg: MonitoringInfo | null
  onClose: () => void
  no67: Set<string>
  code: string
  level?: 1 | 2
}) {
  const [events, setEvents] = React.useState<HistoryEvent[] | null>(null)
  const [error, setError] = React.useState(false)
  const id = pkg?.shipmentData.id
  const isCharge = !!pkg?.shipmentData.isCharge

  React.useEffect(() => {
    if (!id) return
    let alive = true
    setEvents(null)
    setError(false)
    getHistoryById(id, isCharge)
      .then((d: any) => { if (alive) setEvents(Array.isArray(d?.history) ? d.history : []) })
      .catch(() => { if (alive) setError(true) })
    return () => { alive = false }
  }, [id, isCharge])

  const s = pkg?.shipmentData
  const copy = () => {
    if (!s) return
    navigator.clipboard.writeText(s.trackingNumber).then(() => toast.success("Guía copiada"))
  }

  return (
    <SidePanel open={!!pkg} onClose={onClose} level={level} widthClass="w-[440px]" label="Historial de la guía">
      {pkg && s && (
        <>
          <div className="flex items-start gap-3 border-b p-5">
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">
                Guía {String(s.shipmentType).toLowerCase() === "dhl" ? "DHL" : "FedEx"}{s.isCharge ? " · Carga F2" : ""}
              </p>
              <p className="text-lg font-semibold tabular-nums">{s.trackingNumber}</p>
              <div className="mt-1"><StatusCell p={pkg} /></div>
            </div>
            <Button variant="ghost" size="icon" className="ml-auto h-8 w-8" onClick={onClose} aria-label="Cerrar"><X className="h-4 w-4" /></Button>
          </div>

          <div className="flex-1 space-y-5 overflow-y-auto p-5 text-sm">
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
              <div className="col-span-2">
                <dt className="text-xs text-muted-foreground">Destinatario</dt>
                <dd className="font-medium">{s.recipientName || "—"}</dd>
                <dd className="text-muted-foreground">{[s.recipientAddress, s.destination, s.recipientZip && `CP ${s.recipientZip}`].filter(Boolean).join(", ")}</dd>
                {s.recipientPhone && <dd className="tabular-nums text-muted-foreground">{formatMexicanPhoneNumber(s.recipientPhone)}</dd>}
              </div>
              <div><dt className="text-xs text-muted-foreground">Vence</dt><dd><DueCell p={pkg} /></dd></div>
              <div>
                <dt className="text-xs text-muted-foreground">Escaneo {code}</dt>
                <dd>{no67.has(s.trackingNumber) ? <span className="font-medium text-red-700">No tiene</span> : groupOf(pkg) === "entregado" ? "No aplica" : groupOf(pkg) === "en_bodega" ? "—" : "Sí"}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Cobro</dt>
                <dd>{hasPayment(pkg) ? `${money(Number(s.payment!.amount))} ${s.payment!.type} · ${isCollected(pkg) ? "recogido" : "por recoger"}` : "Sin cobro"}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Ubicación</dt>
                <dd>{pkg.packageDispatch ? [driverName(pkg) || "Sin chofer", vehicleLabel(pkg.packageDispatch.vehicle)].filter(Boolean).join(" · ") : `En bodega · ${Number(s.daysInWareHouse) || 0} días`}</dd>
              </div>
              {s.dexCode && <div><dt className="text-xs text-muted-foreground">Código DEX</dt><dd className="font-medium text-red-700">{dexLabel(s.dexCode)}</dd></div>}
              {s.consolidated?.consNumber && <div><dt className="text-xs text-muted-foreground">Consolidado</dt><dd className="tabular-nums">{s.consolidated.consNumber}</dd></div>}
              {s.unloading?.trackingNumber && <div><dt className="text-xs text-muted-foreground">Desembarque</dt><dd className="tabular-nums">{s.unloading.trackingNumber}</dd></div>}
              {pkg.packageDispatch?.trackingNumber && <div><dt className="text-xs text-muted-foreground">Salida a ruta</dt><dd className="tabular-nums">{pkg.packageDispatch.trackingNumber}</dd></div>}
            </dl>

            <div>
              <p className="mb-2 text-xs font-medium text-muted-foreground">Historial</p>
              {error ? (
                <p className="text-sm text-muted-foreground">No se pudo cargar el historial. Intenta de nuevo en un momento.</p>
              ) : events === null ? (
                <p className="flex items-center gap-2 text-sm text-muted-foreground"><PmySpinner className="h-4 w-4" />Cargando historial…</p>
              ) : !events.length ? (
                <p className="text-sm text-muted-foreground">Sin eventos registrados.</p>
              ) : (
                <ol className="relative ml-1.5 border-l">
                  {events.map((e, i) => (
                    <li key={i} className="mb-4 ml-4">
                      <span className={`absolute -left-[5px] mt-1.5 h-2.5 w-2.5 rounded-full ${i === 0 ? "bg-foreground" : "bg-slate-300"}`} />
                      <p className={i === 0 ? "font-medium" : undefined}>{e.description || e.eventType}</p>
                      <p className="text-xs tabular-nums text-muted-foreground">
                        {hmoDateTime(e.date)}{e.city ? ` · ${[e.city, e.state].filter(Boolean).join(", ")}` : ""}
                      </p>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </div>

          <div className="flex gap-2 border-t p-4">
            <Button variant="outline" className="flex-1" asChild>
              <a href={trackingUrl(pkg)} target="_blank" rel="noopener noreferrer"><ExternalLink className="mr-2 h-4 w-4" />Ver en {String(s.shipmentType).toLowerCase() === "dhl" ? "DHL" : "FedEx"}</a>
            </Button>
            <Button variant="outline" className="flex-1" onClick={copy}><Copy className="mr-2 h-4 w-4" />Copiar guía</Button>
          </div>
        </>
      )}
    </SidePanel>
  )
}
