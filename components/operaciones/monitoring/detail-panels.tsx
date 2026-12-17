"use client"

import * as React from "react"
import { AlarmClock, Banknote, ChevronRight, CircleX, Copy, FileSpreadsheet, HandCoins, ScanLine, Search, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { PmySpinner } from "@/components/ui/pmy-loader"
import { formatMexicanPhoneNumber, getLabelShipmentStatus } from "@/lib/utils"
import { toast } from "@/lib/toast"
import { cn } from "@/lib/utils"
import { getStatusBadge } from "@/utils/shipment-status.utils"
import { Badge } from "@/components/ui/badge"
import { MonitoringInfo } from "./monitoring-types"
import { hmoDateTime, todayHmo } from "./monitoring-dates"
import { PanelKind, amountOf, dexLabel, driverName, dueOf, groupOf, hasPayment, isCollected, isToCollect, money } from "./monitoring-model"
import { DueCell, PayCell, StatusCell, TrackingCell, WhereCell } from "./monitoring-cells"
import { exportRowsToExcel } from "./monitoring-excel"
import { SidePanel } from "./side-panel"
import type { No67Response, ShipmentNo67 } from "./hooks/use-operation-alerts"

type Row = { key: string; tracking: string; name: string; pkg?: MonitoringInfo; cells: React.ReactNode[] }
type Chip = { label: string; value: React.ReactNode; tone: "red" | "orange" | "sky" | "amber" | "green" | "indigo" | "slate" }

const TONE: Record<Chip["tone"], string> = {
  red: "bg-red-50 text-red-800", orange: "bg-orange-50 text-orange-800", sky: "bg-sky-50 text-sky-800",
  amber: "bg-amber-50 text-amber-800", green: "bg-emerald-50 text-emerald-800", indigo: "bg-indigo-50 text-indigo-800", slate: "bg-muted text-foreground",
}

const addr = (t?: string) => <span className="block max-w-[200px] truncate" title={t}>{t || "—"}</span>
const driverPlate = (p: MonitoringInfo) => `${driverName(p)}${p.packageDispatch?.vehicle?.plateNumber ? ` - ${p.packageDispatch.vehicle.plateNumber}` : ""}`
const payText = (p: MonitoringInfo) => (p.shipmentData.payment ? `${p.shipmentData.payment.type} $${Number(p.shipmentData.payment.amount).toFixed(2)}` : "")
const countBy = <T,>(list: T[], key: (x: T) => string) => {
  const m: Record<string, number> = {}
  list.forEach((x) => { const k = key(x); m[k] = (m[k] || 0) + 1 })
  return Object.entries(m).sort((a, b) => b[1] - a[1])
}

interface PanelDef {
  title: string
  tab: string
  icon: React.ElementType
  iconClass: string
  desc: string
  total?: number
  cols: string[]
  rows: Row[]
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
  const [q, setQ] = React.useState("")
  const [busy, setBusy] = React.useState(false)
  React.useEffect(() => setQ(""), [kind])

  const byTracking = React.useMemo(() => new Map(packages.map((p) => [p.shipmentData.trackingNumber, p])), [packages])

  const defs = React.useMemo((): Record<PanelKind, PanelDef> => {
    const dex = packages.filter((p) => groupOf(p) === "dex")
    const hoy = packages.filter((p) => dueOf(p) !== null)
    const cob = packages.filter(hasPayment)
    const liq = packages.filter(isCollected)
    const s67: ShipmentNo67[] = no67?.shipments ?? []
    const payRow = (p: MonitoringInfo): Row => ({
      key: p.shipmentData.id, tracking: p.shipmentData.trackingNumber, name: p.shipmentData.recipientName, pkg: p,
      cells: [
        <TrackingCell key="g" p={p} origin={false} />, p.shipmentData.recipientName || "—", addr(p.shipmentData.recipientAddress),
        p.shipmentData.recipientZip || "—", p.shipmentData.destination || "—",
        p.packageDispatch ? <div key="d"><p className="whitespace-nowrap">{driverName(p) || "—"}</p><p className="whitespace-nowrap text-[11px] text-muted-foreground">{p.packageDispatch.vehicle?.plateNumber}</p></div> : "—",
        <StatusCell key="s" p={p} />, <PayCell key="pay" p={p} />,
      ],
    })
    const payExport = (list: MonitoringInfo[]) => () => list.map((p) => ({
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
    const PAY_COLS = ["Guía", "Destinatario", "Dirección", "CP", "Destino", "Chofer", "Estado", "Pago"]

    return {
      dex: {
        title: "DEX · no entregados", tab: "DEX", icon: CircleX, iconClass: "text-red-600",
        desc: "Guías con excepción de entrega, con días en ruta y código DEX.",
        cols: ["Guía", "Destinatario", "Dirección", "Teléfono", "Tipo", "Días en ruta", "DEX"],
        rows: dex.map((p) => {
          const days = Number(p.shipmentData.daysInWareHouse) || 0
          return {
            key: p.shipmentData.id, tracking: p.shipmentData.trackingNumber, name: p.shipmentData.recipientName, pkg: p,
            cells: [
              <TrackingCell key="g" p={p} origin={false} />, p.shipmentData.recipientName || "—", addr(p.shipmentData.recipientAddress),
              <span key="t" className="tabular-nums">{p.shipmentData.recipientPhone ? formatMexicanPhoneNumber(p.shipmentData.recipientPhone) : "—"}</span>,
              String(p.shipmentData.shipmentType || "—").toUpperCase(),
              <span key="d" className={cn("tabular-nums", days > 3 ? "font-medium text-red-700" : "text-amber-700")}>{days} días</span>,
              p.shipmentData.dexCode
                ? <div key="x"><p className="font-medium text-red-700">{dexLabel(p.shipmentData.dexCode)}</p><p className="text-[11px] text-muted-foreground">{getStatusBadge(p.shipmentData.shipmentStatus).label}</p></div>
                : <span key="x" className="text-muted-foreground">{getStatusBadge(p.shipmentData.shipmentStatus).label}</span>,
            ],
          }
        }),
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
        cols: ["Guía", "Estatus", "Vence", "Ubicación", "Destino", "Carga", "Cobro"],
        rows: hoy.map((p) => ({
          key: p.shipmentData.id, tracking: p.shipmentData.trackingNumber, name: p.shipmentData.recipientName, pkg: p,
          cells: [
            <TrackingCell key="g" p={p} origin={false} />, <StatusCell key="s" p={p} />, <DueCell key="v" p={p} />, <WhereCell key="w" p={p} />,
            <div key="d" className="max-w-[200px]"><p className="truncate">{p.shipmentData.recipientName || "—"}</p><p className="truncate text-[11px] text-muted-foreground">{[p.shipmentData.destination, p.shipmentData.recipientZip && `CP ${p.shipmentData.recipientZip}`].filter(Boolean).join(" · ")}</p></div>,
            p.shipmentData.isCharge ? <Badge key="c" variant="outline">F2</Badge> : "—",
            <PayCell key="p" p={p} />,
          ],
        })),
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
        cols: ["Guía", "Destinatario", "Dirección", "CP", "Estado", "Fecha compromiso", "Último estatus"],
        loading: no67Loading,
        rows: s67.map((s) => {
          const info = getStatusBadge(s.currentStatus)
          const Icon = info.icon
          return {
            key: s.trackingNumber, tracking: s.trackingNumber, name: s.recipientName || "", pkg: byTracking.get(s.trackingNumber),
            cells: [
              <span key="g" className="font-medium tabular-nums">{s.trackingNumber}</span>, s.recipientName || "—", addr(s.recipientAddress), s.recipientZip || "—",
              <Badge key="s" variant={info.variant} className={cn("whitespace-nowrap", info.color)}><Icon className="mr-1 h-3 w-3" />{info.label}</Badge>,
              <span key="c" className="whitespace-nowrap text-xs">{hmoDateTime(s.commitDateTime) || "—"}</span>,
              <span key="l" className="whitespace-nowrap text-xs tabular-nums">{hmoDateTime(s.lastStatusDate) || "—"}</span>,
            ],
          }
        }),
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
        cols: PAY_COLS, rows: cob.map(payRow),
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
        cols: PAY_COLS, rows: liq.map(payRow),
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
  const term = q.trim().toLowerCase()
  const shown = !def ? [] : term ? def.rows.filter((r) => r.tracking.toLowerCase().includes(term) || r.name?.toLowerCase().includes(term)) : def.rows

  const doExport = async () => {
    if (!def || busy) return
    setBusy(true)
    try { await exportRowsToExcel(def.exportRows(), `${def.file}_${todayHmo()}`, def.sheet) }
    catch { toast.error("No se pudo generar el Excel") }
    finally { setBusy(false) }
  }
  const copyAll = () => {
    if (!shown.length) return
    navigator.clipboard.writeText(shown.map((r) => r.tracking).join("\n"))
      .then(() => toast.success(`${shown.length} ${shown.length === 1 ? "guía copiada" : "guías copiadas"}`))
  }

  return (
    <SidePanel open={!!kind} onClose={onClose} label={def?.title ?? "Detalle"}>
      {def && kind && (
        <>
          <div className="border-b px-6 pb-4 pt-5">
            <div className="flex items-start gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-muted"><def.icon className={cn("h-5 w-5", def.iconClass)} /></span>
              <div className="min-w-0">
                <h2 className="text-lg font-semibold tracking-tight">{def.title} <span className="font-normal tabular-nums text-muted-foreground">{def.rows.length}</span></h2>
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
                    <d.icon className={cn("h-3.5 w-3.5", d.iconClass)} />{d.tab}<span className="tabular-nums text-muted-foreground">{d.rows.length}</span>
                  </button>
                )
              })}
            </div>
          </div>

          <div className="flex items-center gap-2 px-6 py-3">
            <div className="relative flex-1">
              <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar guía o destinatario" className="h-8 pl-8 text-sm" />
            </div>
            <Button variant="outline" size="sm" className="h-8 text-xs" onClick={copyAll} disabled={!shown.length} title="Copia las guías de la lista">
              <Copy className="mr-1.5 h-3.5 w-3.5" />Copiar guías
            </Button>
            <Button size="sm" className="h-8 text-xs" onClick={doExport} disabled={!def.rows.length || busy}>
              {busy ? <PmySpinner className="mr-1.5 h-3.5 w-3.5" /> : <FileSpreadsheet className="mr-1.5 h-3.5 w-3.5" />}Exportar Excel
            </Button>
          </div>

          <div className="flex-1 overflow-auto px-6 pb-4">
            {def.loading ? (
              <p className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground"><PmySpinner className="h-4 w-4" />Cargando…</p>
            ) : (
              <table className="w-full text-sm">
                <thead className="sticky top-0 z-10 bg-background text-left text-xs text-muted-foreground">
                  <tr>{def.cols.map((c) => <th key={c} className="border-b px-2 py-2 font-medium">{c}</th>)}<th className="w-6 border-b" /></tr>
                </thead>
                <tbody>
                  {shown.map((r) => (
                    <tr
                      key={r.key}
                      tabIndex={r.pkg ? 0 : undefined}
                      onClick={() => r.pkg && onOpenPackage(r.pkg)}
                      onKeyDown={(e) => { if (e.key === "Enter" && r.pkg) onOpenPackage(r.pkg) }}
                      className={cn("border-b align-top", r.pkg && "cursor-pointer hover:bg-muted/40 focus-visible:bg-muted/40 focus-visible:outline-none")}
                    >
                      {r.cells.map((c, i) => <td key={i} className="px-2 py-2.5">{c}</td>)}
                      <td className="pt-3">{r.pkg && <ChevronRight className="h-4 w-4 text-muted-foreground/50" />}</td>
                    </tr>
                  ))}
                  {!shown.length && (
                    <tr><td colSpan={def.cols.length + 1} className="py-12 text-center text-sm text-muted-foreground">
                      {def.rows.length ? "Ninguna guía coincide con la búsqueda." : "No hay guías en esta lista."}
                    </td></tr>
                  )}
                </tbody>
              </table>
            )}
          </div>
          <div className="flex items-center justify-between border-t px-6 py-2.5 text-xs text-muted-foreground">
            <span className="tabular-nums">{shown.length} de {def.rows.length} guías</span>
            <span>Clic en una guía para ver su historial · Esc para cerrar</span>
          </div>
        </>
      )}
    </SidePanel>
  )
}
