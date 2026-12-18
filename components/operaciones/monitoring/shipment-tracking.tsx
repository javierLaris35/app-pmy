"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import html2canvas from "html2canvas"
import jsPDF from "jspdf"
import {
  Activity, BarChart3, CalendarDays, ChevronDown, ClipboardList, Clock, Download, FileDown, FileSpreadsheet,
  History, Image as ImageIcon, Layers, RefreshCw, Route, ScanLine, Search, Ship, Truck, Users,
} from "lucide-react"
import { AppLayout } from "../../app-layout"
import { OperationHeader } from "@/components/shared/operation-header"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { PmySpinner } from "@/components/ui/pmy-loader"
import { LoaderWithOverlay } from "@/components/loader"
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { ConsolidadoSelect } from "../consolidated/consolidated-select"
import { UnloadingSelect } from "../unloading/unloading-select"
import { PackageDispatchSelect } from "@/components/package-dispatch/package-dispatch-select"
import { RepartidorSelector } from "@/components/selectors/repartidor-selector"
import { SucursalSelector } from "@/components/sucursal-selector"
import {
  generateEfficientReport, generateReportInventory67, generateReportPending, generateReportNo67,
} from "@/lib/services/monitoring/monitoring"
import { useAuthStore } from "@/store/auth.store"
import { toast } from "@/lib/toast"
import { cn } from "@/lib/utils"
import { formatDateToShortDate } from "@/utils/date.utils"
import { exportToExcel } from "./export-to-excel"
import { DriverEfficiencyPDFTemplate } from "./driver-efficiency-pdf-template"
import { useMonitoringData } from "./hooks/use-monitoring-data"
import { useMonitoringStats } from "./hooks/use-monitoring-stats"
import { useNo67, type EntityType } from "./hooks/use-operation-alerts"
import { hmoDateTime, rangeFor, todayHmo } from "./monitoring-dates"
import { FilterKey, PanelKind, dexLabel, groupOf, stopsOf, vehicleLabel, type StopStats } from "./monitoring-model"
import { ContextStrip, SummaryTiles, type ContextItem } from "./monitoring-summary"
import { personName } from "@/components/selectors/picker-kit"
import { MonitoringTable } from "./monitoring-table"
import { DetailPanels } from "./detail-panels"
import { ShipmentDrawer } from "./shipment-drawer"
import { ByDriverView } from "./by-driver-view"
import type { MonitoringInfo } from "./monitoring-types"

// Re-exportado para no romper a quienes lo importan desde este módulo
// (app/operaciones/pagos-fedex/page.tsx).
export type { MonitoringInfo } from "./monitoring-types"

type Tipo = EntityType | "historial"

const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"

/** Descarga un Blob (o la respuesta de axios con un Blob) como archivo. */
function downloadBlob(data: unknown, fileName: string) {
  const blob = data instanceof Blob ? data : (data as any)?.data instanceof Blob ? (data as any).data : new Blob([data as BlobPart], { type: XLSX_MIME })
  const url = window.URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = fileName
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.URL.revokeObjectURL(url)
}

const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())))
const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase()

const TIPOS: { key: Tipo; label: string; icon?: React.ElementType }[] = [
  { key: "consolidado", label: "Consolidado" },
  { key: "desembarque", label: "Desembarque" },
  { key: "ruta", label: "Ruta" },
  { key: "historial", label: "Historial", icon: History },
]
const PERIODOS = [
  { key: "day", label: "Hoy" },
  { key: "week", label: "Esta semana" },
  { key: "month", label: "Este mes" },
  { key: "custom", label: "Fechas…" },
] as const

export default function TrackingPage() {
  const user = useAuthStore((s) => s.user)
  const captureRef = useRef<HTMLDivElement>(null)
  const pdfReportRef = useRef<HTMLDivElement>(null)

  const {
    selectedSubsidiaryId, setSelectedSubsidiaryId, effectiveSubsidiaryId,
    selectedConsolidado, selectedDesembarque, selectedRuta,
    isHistoryMode, selectedRepartidores, setSelectedRepartidores,
    dateRangeFilter, setDateRangeFilter,
    manualStartDate, setManualStartDate, manualEndDate, setManualEndDate,
    consolidateds, unloadings, packageDispatchs, packages,
    isLoading, isRefreshing, lastUpdatedAt,
    handleRefresh, handleFilterChange, clearAllFilters, handleHistorySearch,
  } = useMonitoringData()

  const { statsInfo, routePerformanceData } = useMonitoringStats(packages)

  const [tipo, setTipo] = useState<Tipo>("ruta")
  const [view, setView] = useState<"guias" | "chofer">("guias")
  const [filter, setFilter] = useState<FilterKey>("todo")
  const [panel, setPanel] = useState<PanelKind | null>(null)
  const [openPkg, setOpenPkg] = useState<MonitoringInfo | null>(null)
  const [busy, setBusy] = useState<string | null>(null)

  const range = rangeFor(dateRangeFilter, manualStartDate, manualEndDate)
  const entityId = selectedRuta || selectedConsolidado || selectedDesembarque || undefined
  const entityType: EntityType | undefined = selectedRuta ? "ruta" : selectedConsolidado ? "consolidado" : selectedDesembarque ? "desembarque" : undefined
  const hasSelection = !!entityId || isHistoryMode

  const { no67, no67Set, isLoading: no67Loading, code, enabled: canCheckNo67 } = useNo67({
    entityId, entityType, subsidiaryId: effectiveSubsidiaryId, refreshKey: packages,
  })

  // Al cambiar lo que se ve, se limpian filtro, panel e historial abierto.
  useEffect(() => {
    setFilter("todo")
    setPanel(null)
    setOpenPkg(null)
  }, [entityId, isHistoryMode])

  const changeTipo = (t: Tipo) => {
    if (t === tipo) return
    clearAllFilters()
    setTipo(t)
    setView("guias")
  }

  /** Corre una exportación mostrando su estado; evita dobles clics. */
  const runExport = async (key: string, fn: () => Promise<void>, errorMsg: string) => {
    if (busy) return
    setBusy(key)
    try { await fn() } catch { toast.error(errorMsg) } finally { setBusy(null) }
  }

  // ─── Exportaciones ──────────────────────────────────────────────────────
  const handleExportToExcel = () => runExport("excel", async () => {
    // lastEventDate y dexCode ya vienen del backend: no se consulta a FedEx guía por guía.
    await exportToExcel(packages.map((p) => ({ ...p, shipmentData: { ...p.shipmentData, dexCode: dexLabel(p.shipmentData.dexCode) } })))
  }, "No se pudo generar el Excel")

  const captureToPdf = async (el: HTMLElement, orientation: "p" | "l", fileName: string, background?: string) => {
    const canvas = await html2canvas(el, { scale: 2, useCORS: true, logging: false, backgroundColor: background })
    const pdf = new jsPDF(orientation, "mm", "a4")
    const width = pdf.internal.pageSize.getWidth()
    pdf.addImage(canvas.toDataURL("image/png"), "PNG", 0, 0, width, (canvas.height * width) / canvas.width)
    pdf.save(fileName)
  }

  const handleExportEfficiencyPDF = () => runExport("pdf", async () => {
    if (!pdfReportRef.current || !routePerformanceData.length) return
    await captureToPdf(pdfReportRef.current, "l", `Eficiencia_Repartidores_${todayHmo()}.pdf`, "#f8fafc")
  }, "No se pudo generar el PDF de eficiencia")

  const handleExportSummaryPDF = () => runExport("dash", async () => {
    if (view !== "chofer") { setView("chofer"); await nextFrame() }
    if (!captureRef.current) return
    await captureToPdf(captureRef.current, "l", `resumen_por_chofer_${todayHmo()}.pdf`, "#ffffff")
  }, "No se pudo generar el PDF")

  const handleEfficiencyExcel = () => runExport("eff", async () => {
    if (!range || !effectiveSubsidiaryId) return
    downloadBlob(await generateEfficientReport(range.start, range.end, effectiveSubsidiaryId), `Eficiencia_Repartidores_${range.start}_a_${range.end}.xlsx`)
  }, "No se pudo generar el Excel de eficiencia")

  const subsidiaryForReports = effectiveSubsidiaryId || user?.subsidiary?.id
  const reportPending = () => runExport("pending", async () => {
    if (!subsidiaryForReports) return
    downloadBlob(await generateReportPending(subsidiaryForReports), `pendientes_${todayHmo()}.xlsx`)
  }, "No se pudo generar el reporte de pendientes")
  const reportNo67 = () => runExport("no67", async () => {
    if (!subsidiaryForReports) return
    downloadBlob(await generateReportNo67(subsidiaryForReports), `sin_67_${todayHmo()}.xlsx`)
  }, "No se pudo generar el reporte sin 67")
  const reportInventory67 = () => runExport("inv67", async () => {
    if (!subsidiaryForReports) return
    downloadBlob(await generateReportInventory67(subsidiaryForReports), `ultimo_inventario_sin_67_${todayHmo()}.xlsx`)
  }, "No se pudo generar el reporte del último inventario")

  // ─── Contexto de la selección ───────────────────────────────────────────
  const context = useMemo((): { lead: React.ReactNode; items: ContextItem[]; stops?: StopStats } | null => {
    const routes = new Set(packages.map((p) => p.packageDispatch?.id).filter(Boolean)).size
    const inWarehouse = packages.filter((p) => !p.packageDispatch && groupOf(p) === "en_bodega").length
    const spread: ContextItem = { icon: Route, value: <>Repartido en <b className="font-medium text-foreground">{routes} {routes === 1 ? "ruta" : "rutas"}</b>, {inWarehouse} siguen en bodega</> }

    if (selectedRuta) {
      const r: any = packageDispatchs.find((x) => x.id === selectedRuta)
      const driver = personName(typeof r?.driver === "string" ? r.driver : r?.driver?.name) || "Sin chofer"
      return {
        lead: (
          <span className="flex items-center gap-2">
            <span className="grid h-9 w-9 place-items-center rounded-full bg-muted text-xs font-semibold text-muted-foreground">{initials(driver)}</span>
            <span><span className="block font-semibold">{driver}</span><span className="block text-xs tabular-nums text-muted-foreground">Salida a ruta {r?.trackingNumber ?? ""}</span></span>
          </span>
        ),
        items: [
          { icon: Truck, value: vehicleLabel(r?.vehicle) || "Sin vehículo" },
          { icon: Clock, value: `Salió ${hmoDateTime(r?.createdAt) || "—"}` },
          ...(r?.status ? [{ value: <Badge variant="outline" className="font-medium">{r.status}</Badge> }] : []),
        ],
        stops: stopsOf(packages),
      }
    }
    if (selectedConsolidado) {
      const c = consolidateds.find((x) => x.id === selectedConsolidado)
      return {
        lead: <span><span className="block text-xs text-muted-foreground">Consolidado</span><span className="block font-semibold tabular-nums">{c?.consNumber ?? ""}</span></span>,
        items: [
          { icon: Layers, value: [c?.type && <span key="t" className="capitalize">{c.type}</span>, formatDateToShortDate(c?.date as string), c?.carrier].filter(Boolean).map((x, i) => <span key={i}>{i > 0 && " · "}{x}</span>) },
          spread,
        ],
      }
    }
    if (selectedDesembarque) {
      const d = unloadings.find((x) => x.id === selectedDesembarque)
      return {
        lead: <span><span className="block text-xs text-muted-foreground">Desembarque</span><span className="block font-semibold tabular-nums">{d?.trackingNumber ?? ""}</span></span>,
        items: [
          { icon: CalendarDays, value: formatDateToShortDate(d?.date as string) || "—" },
          ...(d?.vehicle ? [{ icon: Truck, value: vehicleLabel(d.vehicle) }] : []),
          spread,
        ],
      }
    }
    if (isHistoryMode) {
      const driver = selectedRepartidores[0]
      return {
        lead: <span><span className="block text-xs text-muted-foreground">Historial</span><span className="block font-semibold">{personName(driver?.name) || "Todos los choferes"}</span></span>,
        items: [
          { icon: CalendarDays, value: `${range ? (range.start === range.end ? range.start : `${range.start} a ${range.end}`) : "—"} (hora de Hermosillo)` },
          { icon: Route, value: `${routes} ${routes === 1 ? "salida" : "salidas"} a ruta` },
        ],
      }
    }
    return null
  }, [selectedRuta, selectedConsolidado, selectedDesembarque, isHistoryMode, packages, packageDispatchs, consolidateds, unloadings, selectedRepartidores, range?.start, range?.end])

  // ─── Encabezado ─────────────────────────────────────────────────────────
  const selector =
    tipo === "consolidado" ? <ConsolidadoSelect consolidados={consolidateds} value={selectedConsolidado} onValueChange={(v) => handleFilterChange("consolidado", v)} compact />
    : tipo === "desembarque" ? <UnloadingSelect desembarques={unloadings} value={selectedDesembarque} onValueChange={(v) => handleFilterChange("desembarque", v)} compact />
    : <PackageDispatchSelect rutas={packageDispatchs} value={selectedRuta} onValueChange={(v) => handleFilterChange("ruta", v)} compact />

  const headerActions = (
    <>
      <div className="inline-flex h-9 items-center rounded-md bg-muted p-0.5" role="tablist" aria-label="Qué monitorear">
        {TIPOS.map((t) => (
          <button
            key={t.key} type="button" role="tab" aria-selected={tipo === t.key} onClick={() => changeTipo(t.key)}
            className={cn("inline-flex h-8 items-center gap-1.5 rounded px-3 text-sm transition-colors", tipo === t.key ? "bg-background font-semibold shadow-sm" : "text-muted-foreground hover:text-foreground")}
          >
            {t.icon && <t.icon className="h-3.5 w-3.5" />}{t.label}
          </button>
        ))}
      </div>

      {tipo === "historial" ? (
        <>
          <div className="w-52 shrink-0">
            <RepartidorSelector selectedRepartidores={selectedRepartidores} onSelectionChange={setSelectedRepartidores} subsidiaryId={effectiveSubsidiaryId} />
          </div>
          <div className="inline-flex h-9 items-center rounded-md border bg-background p-0.5 text-xs" role="radiogroup" aria-label="Periodo">
            {PERIODOS.map((p) => (
              <button
                key={p.key} type="button" role="radio" aria-checked={dateRangeFilter === p.key} onClick={() => setDateRangeFilter(p.key as any)}
                className={cn("h-full rounded px-2", dateRangeFilter === p.key ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground")}
              >{p.label}</button>
            ))}
          </div>
          {dateRangeFilter === "custom" && (
            <span className="flex items-center gap-1">
              <input type="date" aria-label="Desde" value={manualStartDate} onChange={(e) => setManualStartDate(e.target.value)} className="h-9 rounded-md border bg-background px-2 text-sm" />
              <span className="text-xs text-muted-foreground">a</span>
              <input type="date" aria-label="Hasta" value={manualEndDate} onChange={(e) => setManualEndDate(e.target.value)} className="h-9 rounded-md border bg-background px-2 text-sm" />
            </span>
          )}
          <Button onClick={handleHistorySearch} disabled={isLoading || !range}><Search className="mr-2 h-4 w-4" />Buscar</Button>
        </>
      ) : (
        <div className="w-72 shrink-0">{selector}</div>
      )}

      <div className="w-52 shrink-0">
        <SucursalSelector
          value={effectiveSubsidiaryId || user?.subsidiary?.id || ""}
          returnObject={true}
          onValueChange={(val) => {
            if (typeof val === "string") setSelectedSubsidiaryId(val)
            else if (Array.isArray(val)) setSelectedSubsidiaryId((val[0] as any)?.id ?? "")
            else if (val && typeof val === "object") setSelectedSubsidiaryId((val as any).id)
          }}
        />
      </div>
      {isRefreshing ? (
        <span className="inline-flex h-9 items-center gap-1.5 rounded-md border border-blue-200 bg-blue-50 px-3 text-xs text-blue-800">
          <PmySpinner className="h-3 w-3" /> Actualizando desde FedEx…
        </span>
      ) : lastUpdatedAt ? (
        <span className="inline-flex h-9 items-center gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-3 text-xs text-emerald-800" title="FedEx se consulta en segundo plano">
          <span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-60 motion-reduce:hidden" /><span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-600" /></span>
          FedEx al día · {lastUpdatedAt.toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" })}
        </span>
      ) : null}
      <Button variant="outline" size="icon" onClick={handleRefresh} disabled={isRefreshing || isLoading} title="Actualizar ahora" aria-label="Actualizar">
        {isRefreshing ? <PmySpinner className="h-4 w-4" /> : <RefreshCw className="h-4 w-4" />}
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button disabled={!!busy}>
            {busy ? <PmySpinner className="mr-2 h-4 w-4" /> : <Download className="mr-2 h-4 w-4" />}
            Exportar <ChevronDown className="ml-1.5 h-4 w-4 opacity-70" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-80">
          <DropdownMenuLabel className="text-xs font-medium text-muted-foreground">Esta selección</DropdownMenuLabel>
          <ExportItem icon={FileSpreadsheet} title="Excel de paquetes" desc="Todas las guías con DEX y último evento" disabled={!packages.length} onSelect={handleExportToExcel} />
          <ExportItem icon={FileDown} title="PDF de eficiencia por chofer" desc="Resumen por chofer" disabled={!routePerformanceData.length} onSelect={handleExportEfficiencyPDF} />
          <ExportItem icon={ImageIcon} title="PDF del resumen visual" desc="La vista Por chofer con top de destinos" disabled={!packages.length} onSelect={handleExportSummaryPDF} />
          <DropdownMenuSeparator />
          <DropdownMenuLabel className="text-xs font-medium text-muted-foreground">Toda la sucursal</DropdownMenuLabel>
          <ExportItem icon={Clock} title="Pendientes" desc="Guías sin entregar de todos los días" onSelect={reportPending} />
          <ExportItem icon={ScanLine} title={`Paquetes sin código ${code}`} desc="Guías que salieron sin escaneo" onSelect={reportNo67} />
          <ExportItem icon={ClipboardList} title={`Último inventario sin ${code}`} desc="Del inventario más reciente" onSelect={reportInventory67} />
          <ExportItem icon={BarChart3} title="Excel de eficiencia" desc={range ? `Periodo del historial: ${range.start === range.end ? range.start : `${range.start} a ${range.end}`}` : "Elige el periodo en Historial"} disabled={!range} onSelect={handleEfficiencyExcel} />
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  )

  const showScan = canCheckNo67 && !isHistoryMode

  return (
    <AppLayout>
      <OperationHeader
        icon={Activity}
        title="Monitoreo"
        description={`Entregas, DEX, cobros y escaneo ${code} por consolidado, desembarque o ruta`}
        actions={headerActions}
      />

      <div className="space-y-4">
        {isLoading ? (
          <div className="relative flex h-64 flex-col items-center justify-center rounded-xl border border-dashed bg-muted/20">
            <LoaderWithOverlay overlay text={isHistoryMode ? "Buscando historial…" : "Cargando paquetes…"} className="rounded-xl" />
          </div>
        ) : !hasSelection ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed px-6 py-16 text-center">
            <span className="grid h-12 w-12 place-items-center rounded-full bg-muted">
              {tipo === "historial" ? <History className="h-5 w-5 text-muted-foreground" /> : tipo === "consolidado" ? <Layers className="h-5 w-5 text-muted-foreground" /> : tipo === "desembarque" ? <Ship className="h-5 w-5 text-muted-foreground" /> : <Truck className="h-5 w-5 text-muted-foreground" />}
            </span>
            <p className="mt-3 font-medium">
              {tipo === "historial" ? "Elige chofer y periodo, y presiona Buscar" : `Elige ${tipo === "ruta" ? "una ruta" : tipo === "consolidado" ? "un consolidado" : "un desembarque"} en el encabezado`}
            </p>
            <p className="mt-1 max-w-md text-sm text-muted-foreground">Verás sus entregas, DEX, cobros y escaneo {code}.</p>
          </div>
        ) : (
          <>
            {context && <ContextStrip lead={context.lead} items={context.items} stats={statsInfo} stops={context.stops} />}

            <SummaryTiles
              stats={statsInfo}
              packages={packages}
              filter={filter}
              onFilter={(f) => { setFilter(f); setView("guias") }}
              onPanel={setPanel}
              no67Count={no67?.count ?? 0}
              no67Loading={no67Loading}
              code={code}
              canCheckNo67={showScan}
            />

            <div className="inline-flex rounded-lg bg-muted p-0.5 text-sm">
              {([["guias", "Guías", Truck], ["chofer", "Por chofer", Users]] as const).map(([k, l, Icon]) => (
                <button
                  key={k} type="button" onClick={() => setView(k)}
                  className={cn("inline-flex items-center gap-1.5 rounded-md px-3 py-1 transition-colors", view === k ? "bg-background font-medium shadow-sm" : "text-muted-foreground hover:text-foreground")}
                >
                  <Icon className="h-3.5 w-3.5" />{l}
                </button>
              ))}
            </div>

            {view === "chofer" ? (
              <ByDriverView packages={packages} no67={no67Set} code={code} showScan={showScan} captureRef={captureRef} />
            ) : (
              <MonitoringTable
                packages={packages}
                filter={filter}
                onFilter={setFilter}
                no67={no67Set}
                code={code}
                showScan={showScan}
                onOpen={setOpenPkg}
                selectedId={openPkg?.shipmentData.id}
              />
            )}
          </>
        )}
      </div>

      <DetailPanels
        kind={panel}
        onKind={setPanel}
        onClose={() => setPanel(null)}
        packages={packages}
        no67={no67}
        no67Loading={no67Loading}
        code={code}
        canCheckNo67={showScan}
        onOpenPackage={setOpenPkg}
      />
      <ShipmentDrawer pkg={openPkg} onClose={() => setOpenPkg(null)} no67={no67Set} code={code} level={panel ? 2 : 1} />

      {/* Plantilla oculta para el PDF de eficiencia */}
      <DriverEfficiencyPDFTemplate data={routePerformanceData} reportRef={pdfReportRef} />
    </AppLayout>
  )
}

function ExportItem({ icon: Icon, title, desc, onSelect, disabled }: {
  icon: React.ElementType; title: string; desc: string; onSelect: () => void; disabled?: boolean
}) {
  return (
    <DropdownMenuItem disabled={disabled} onSelect={onSelect} className="items-start gap-2.5 py-2">
      <Icon className="mt-0.5 h-4 w-4 text-muted-foreground" />
      <span><span className="block text-sm">{title}</span><span className="block text-xs text-muted-foreground">{desc}</span></span>
    </DropdownMenuItem>
  )
}
