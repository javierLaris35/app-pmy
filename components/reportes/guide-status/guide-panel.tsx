"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import {
  ArrowLeftRight, ClipboardList, FilePlus2, Flag, FolderOpen, PackageOpen, Radio, TriangleAlert, Truck, Undo2, X, type LucideIcon,
} from "lucide-react"
import { SidePanel } from "@/components/operaciones/monitoring/side-panel"
import { Button } from "@/components/ui/button"
import { PmySpinner } from "@/components/ui/pmy-loader"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { getPackageDossier } from "@/lib/services/package-dossier"
import type { DossierRecord } from "@/lib/types/package-dossier"
import type { GuideStatusRow } from "@/lib/types/guide-status"
import { ALERTS, buildHistory, hmoDate, lastResponsibles, rowStatus, type HistoryEntry } from "@/lib/guide-status"
import { carrierLabel } from "@/lib/package-dossier"
import { cn } from "@/lib/utils"
import { useUiStore } from "@/store/ui.store"
import { GuideStatusPill } from "./guide-status-pill"

export type GuidePanelTab = "detalle" | "historial"

const ICONS: Record<HistoryEntry["kind"], LucideIcon> = {
  salida_ruta: Truck,
  desembarque: PackageOpen,
  inventario: ClipboardList,
  devolucion: Undo2,
  traspaso: ArrowLeftRight,
  cierre: Flag,
  registro: FilePlus2,
  paqueteria: Radio,
}

function Field({ label, value }: { label: string; value?: string | null }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="break-words text-sm font-medium">{value || "—"}</dd>
    </div>
  )
}

/** Detalle e historial de una guía en un solo panel. */
export function GuidePanel({ row, tab, onTabChange, onClose }: {
  row: GuideStatusRow | null
  tab: GuidePanelTab
  onTabChange: (tab: GuidePanelTab) => void
  onClose: () => void
}) {
  const openSearchFor = useUiStore((s) => s.openSearchFor)
  const [record, setRecord] = useState<DossierRecord | null>(null)
  const [state, setState] = useState<"loading" | "ready" | "error">("loading")
  const [attempt, setAttempt] = useState(0)
  const query = row?.query
  const recordId = row?.recordId

  useEffect(() => {
    if (!query || !recordId) return
    let alive = true
    setRecord(null)
    setState("loading")
    getPackageDossier(query)
      .then((d) => {
        if (!alive) return
        const found = d.records.find((r) => r.id === recordId) ?? null
        setRecord(found)
        setState(found ? "ready" : "error")
      })
      .catch(() => { if (alive) setState("error") })
    return () => { alive = false }
  }, [query, recordId, attempt])

  const history = useMemo(() => (record ? buildHistory(record) : []), [record])
  const responsibles = useMemo(() => lastResponsibles(history), [history])

  const openDossier = useCallback(() => {
    if (!query) return
    onClose()
    openSearchFor(query)
  }, [query, onClose, openSearchFor])

  const pending =
    state === "loading" ? (
      <p className="flex items-center gap-2 text-sm text-muted-foreground"><PmySpinner className="h-4 w-4" />Cargando movimientos…</p>
    ) : state === "error" ? (
      <div className="space-y-2 text-sm text-muted-foreground">
        <p>No se pudieron cargar los movimientos de esta guía.</p>
        <Button variant="outline" size="sm" onClick={() => setAttempt((n) => n + 1)}>Reintentar</Button>
      </div>
    ) : null

  return (
    <SidePanel open={!!row} onClose={onClose} widthClass="w-[460px]" label="Detalle de la guía">
      {row && (
        <Tabs value={tab} onValueChange={(v) => onTabChange(v as GuidePanelTab)} className="flex h-full flex-col">
          <div className="space-y-4 border-b p-5">
            <div className="flex items-start gap-3">
              <div className="min-w-0">
                <p className="break-all font-mono text-lg font-semibold">{row.query}</p>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                  <GuideStatusPill status={rowStatus(row)} />
                  {[carrierLabel(row.carrier), row.subsidiaryName].filter(Boolean).join(" · ")}
                </div>
              </div>
              <Button variant="ghost" size="icon" className="ml-auto h-8 w-8 shrink-0" onClick={onClose} aria-label="Cerrar"><X className="h-4 w-4" /></Button>
            </div>
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="detalle">Detalle</TabsTrigger>
              <TabsTrigger value="historial">Historial</TabsTrigger>
            </TabsList>
          </div>

          <div className="flex-1 overflow-y-auto p-5">
            <TabsContent value="detalle" className="m-0 space-y-6">
              {row.alerts.length > 0 && (
                <div className="space-y-2">
                  {row.alerts.map((a) => (
                    <div key={a} className="flex gap-2 rounded-md border border-amber-500/40 bg-amber-50 p-3 text-sm text-amber-900">
                      <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
                      <div><p className="font-semibold">{ALERTS[a].label}</p><p>{ALERTS[a].help}</p></div>
                    </div>
                  ))}
                </div>
              )}

              <dl className="grid grid-cols-2 gap-4">
                <Field label="Consolidado" value={row.consNumber} />
                <Field label="Fecha compromiso" value={hmoDate(row.commitDateTime, "day")} />
                <Field label="Alta en sistema" value={hmoDate(row.createdAt)} />
                <Field label="Destinatario" value={row.recipientName} />
                <Field label="C.P." value={row.recipientZip} />
              </dl>

              <section>
                <h3 className="mb-2 text-sm font-semibold">Quién la movió</h3>
                {pending ?? (
                  <ul className="divide-y rounded-md border">
                    {responsibles.map((h) => {
                      const Icon = ICONS[h.kind]
                      return (
                        <li key={h.kind} className="flex gap-3 px-3 py-2">
                          <Icon className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                          <div className="min-w-0">
                            <p className="text-sm"><span className="text-muted-foreground">{h.by!.label === "Registró" ? `${h.title}, registró` : h.by!.label}</span> <b className="font-medium">{h.by!.name}</b></p>
                            <p className="text-xs text-muted-foreground">{[hmoDate(h.date), h.info].filter(Boolean).join(" · ")}</p>
                          </div>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </section>

              {row.pieces.length > 0 && (
                <section>
                  <h3 className="mb-2 text-sm font-semibold">Piezas y registros</h3>
                  <ul className="divide-y rounded-md border">
                    {row.pieces.map((p, i) => (
                      <li key={i} className="flex items-center justify-between gap-2 px-3 py-2">
                        <div className="min-w-0">
                          <p className="truncate font-mono text-xs">{p.key}{p.kind === "charge" && " · carga F2"}{!p.active && " · dado de baja"}</p>
                          <p className="text-xs text-muted-foreground">{[p.consNumber, hmoDate(p.lastMovementAt)].filter(Boolean).join(" · ") || "Sin movimientos"}</p>
                        </div>
                        <GuideStatusPill status={p.status} />
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </TabsContent>

            <TabsContent value="historial" className="m-0">
              {pending ?? (history.length === 0 ? (
                <p className="text-sm text-muted-foreground">Esta guía no tiene movimientos registrados.</p>
              ) : (
                <ol className="space-y-4">
                  {history.map((h, i) => {
                    const Icon = ICONS[h.kind]
                    return (
                      <li key={i} className="flex gap-3">
                        <Icon className={cn("mt-0.5 h-4 w-4 shrink-0", !h.by && "text-muted-foreground")} />
                        <div className="min-w-0">
                          <p className={cn("break-words text-sm", h.by ? "font-medium" : "text-muted-foreground")}>
                            {h.title}
                            {h.tag && <span className="ml-2 rounded bg-muted px-1.5 py-0.5 text-[11px] font-normal text-muted-foreground">{h.tag}</span>}
                          </p>
                          {h.by && <p className="text-sm">{h.by.label}: <b className="font-medium">{h.by.name}</b></p>}
                          <p className="text-xs text-muted-foreground">{[hmoDate(h.date) || "Sin fecha", h.info].filter(Boolean).join(" · ")}</p>
                        </div>
                      </li>
                    )
                  })}
                </ol>
              ))}
            </TabsContent>
          </div>

          <div className="border-t p-4">
            <Button variant="outline" className="w-full" onClick={openDossier}>
              <FolderOpen className="mr-1.5 h-4 w-4" />Ver expediente completo
            </Button>
          </div>
        </Tabs>
      )}
    </SidePanel>
  )
}
