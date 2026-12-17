"use client"

import { useMemo, useRef, useState } from "react"
import html2canvas from "html2canvas"
import jsPDF from "jspdf"
import {
  Activity, CalendarDays, Car, ChevronDown, ClipboardList, Clock, Download, FileDown, FileSpreadsheet,
  FileText, History, Layers, RefreshCw, ScanLine, Search, Ship, TableIcon, Truck, X,
} from "lucide-react"
import { AppLayout } from "../../app-layout"
import { OperationHeader } from "@/components/shared/operation-header"
import { DataTable } from "../../data-table/data-table"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Label } from "@/components/ui/label"
import { PmySpinner } from "@/components/ui/pmy-loader"
import { LoaderWithOverlay } from "@/components/loader"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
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
import { formatDateToShortDate } from "@/utils/date.utils"
import { columns } from "./columns"
import { exportToExcel } from "./export-to-excel"
import { MonitoringLayout, type SelectionDetail } from "./monitoring-layout"
import { MonitoringDashboard } from "./monitoring-dashboard"
import { DriverEfficiencyPDFTemplate } from "./driver-efficiency-pdf-template"
import { useMonitoringData } from "./hooks/use-monitoring-data"
import { useMonitoringStats } from "./hooks/use-monitoring-stats"
import { rangeFor, todayHmo } from "./monitoring-dates"

// Re-exportado para no romper a quienes lo importan desde este módulo
// (app/operaciones/pagos-fedex/page.tsx).
export type { MonitoringInfo } from "./monitoring-types"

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

const dexLabel = (code?: string | null) => (!code ? "" : /^dex/i.test(code) ? code.toUpperCase() : `DEX-${code}`)

export default function TrackingPage() {
  const user = useAuthStore((s) => s.user)
  const statsRef = useRef<HTMLDivElement>(null)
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

  const { statsInfo, statusData, destinationData, routePerformanceData } = useMonitoringStats(packages)

  const [viewMode, setViewMode] = useState<"table" | "stats">("table")
  const [chartType, setChartType] = useState<"bar" | "line" | "area">("bar")
  const [busy, setBusy] = useState<string | null>(null)

  const range = rangeFor(dateRangeFilter, manualStartDate, manualEndDate)
  const hasSelection = !!(selectedConsolidado || selectedDesembarque || selectedRuta || isHistoryMode)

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

  const handleExportDashboardPDF = () => runExport("dash", async () => {
    if (!statsRef.current) return
    await captureToPdf(statsRef.current, "p", `dashboard-analitico_${todayHmo()}.pdf`)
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

  // ─── Resumen de la selección ────────────────────────────────────────────
  const selection = useMemo((): { title: string; icon: any; type: "consolidado" | "desembarque" | "ruta"; entityId?: string; details: SelectionDetail[] } | null => {
    if (selectedRuta) {
      const r: any = packageDispatchs.find((x) => x.id === selectedRuta)
      return {
        title: `Ruta ${r?.trackingNumber ?? ""}`.trim(), icon: Car, type: "ruta", entityId: selectedRuta,
        details: [
          { label: "Chofer", value: (typeof r?.driver === "string" ? r.driver : r?.driver?.name) || "—" },
          { label: "Vehículo", value: [r?.vehicle?.name, r?.vehicle?.plateNumber].filter(Boolean).join(" · ") || "—" },
          { label: "Salida", value: formatDateToShortDate(r?.createdAt) || "—" },
          { label: "Estado", value: r?.status ? <Badge variant="outline" className="font-medium">{r.status}</Badge> : "—" },
        ],
      }
    }
    if (selectedConsolidado) {
      const c = consolidateds.find((x) => x.id === selectedConsolidado)
      return {
        title: `Consolidado ${c?.consNumber ?? ""}`.trim(), icon: FileText, type: "consolidado", entityId: selectedConsolidado,
        details: [
          { label: "Tipo", value: <span className="capitalize">{c?.type || "—"}</span> },
          { label: "Fecha", value: formatDateToShortDate(c?.date as string) || "—" },
          { label: "Carrier", value: c?.carrier || "—" },
        ],
      }
    }
    if (selectedDesembarque) {
      const d = unloadings.find((x) => x.id === selectedDesembarque)
      return {
        title: `Desembarque ${d?.trackingNumber ?? ""}`.trim(), icon: Ship, type: "desembarque", entityId: selectedDesembarque,
        details: [
          { label: "Fecha", value: formatDateToShortDate(d?.date as string) || "—" },
          { label: "Vehículo", value: [d?.vehicle?.name, d?.vehicle?.plateNumber].filter(Boolean).join(" · ") || "—" },
        ],
      }
    }
    if (isHistoryMode && packages.length > 0) {
      const driver = selectedRepartidores[0]
      return {
        title: driver ? "Historial del chofer" : "Historial de la sucursal", icon: driver ? Truck : CalendarDays, type: "ruta",
        details: [
          { label: "Chofer", value: driver?.name || "Todos" },
          { label: "Periodo", value: range ? (range.start === range.end ? range.start : `${range.start} a ${range.end}`) : "—" },
        ],
      }
    }
    return null
  }, [selectedRuta, selectedConsolidado, selectedDesembarque, isHistoryMode, packages.length, packageDispatchs, consolidateds, unloadings, selectedRepartidores, range?.start, range?.end])

  // ─── Encabezado ─────────────────────────────────────────────────────────
  const headerActions = (
    <>
      {isRefreshing ? (
        <span className="hidden items-center gap-1.5 rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-medium text-blue-700 md:inline-flex">
          <PmySpinner className="h-3 w-3" /> Actualizando desde FedEx…
        </span>
      ) : lastUpdatedAt ? (
        <span className="hidden items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-700 md:inline-flex">
          <Activity className="h-3 w-3" /> FedEx al día · {lastUpdatedAt.toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" })}
        </span>
      ) : null}
      <Button variant="outline" size="icon" onClick={handleRefresh} disabled={isRefreshing || isLoading} title="Actualizar desde FedEx" aria-label="Actualizar">
        {isRefreshing ? <PmySpinner className="h-4 w-4" /> : <RefreshCw className="h-4 w-4" />}
      </Button>
      <div className="w-56 shrink-0">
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
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button disabled={!!busy}>
            {busy ? <PmySpinner className="mr-2 h-4 w-4" /> : <Download className="mr-2 h-4 w-4" />}
            Exportar <ChevronDown className="ml-1.5 h-4 w-4 opacity-70" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-72">
          <DropdownMenuLabel className="text-xs font-medium text-muted-foreground">De esta selección</DropdownMenuLabel>
          <DropdownMenuItem disabled={!packages.length} onSelect={handleExportToExcel}>
            <FileSpreadsheet className="mr-2 h-4 w-4" /> Excel de paquetes
          </DropdownMenuItem>
          <DropdownMenuItem disabled={!routePerformanceData.length} onSelect={handleExportEfficiencyPDF}>
            <FileDown className="mr-2 h-4 w-4" /> PDF de eficiencia por chofer
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuLabel className="text-xs font-medium text-muted-foreground">De la sucursal</DropdownMenuLabel>
          <DropdownMenuItem onSelect={reportPending}><Clock className="mr-2 h-4 w-4" /> Pendientes</DropdownMenuItem>
          <DropdownMenuItem onSelect={reportNo67}><ScanLine className="mr-2 h-4 w-4" /> Paquetes sin código 67</DropdownMenuItem>
          <DropdownMenuItem onSelect={reportInventory67}><ClipboardList className="mr-2 h-4 w-4" /> Último inventario sin 67</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  )

  return (
    <AppLayout>
      <OperationHeader
        icon={Activity}
        title="Monitoreo"
        description="Seguimiento de paquetes por consolidado, desembarque o ruta"
        actions={headerActions}
      />

      <div className="space-y-4">
        {/* Filtros */}
        <Card className="overflow-visible">
          <div className="grid gap-3 p-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label className="flex items-center gap-1.5 text-xs text-muted-foreground"><Layers className="h-3.5 w-3.5" /> Consolidado</Label>
              <ConsolidadoSelect consolidados={consolidateds} value={selectedConsolidado} onValueChange={(v) => handleFilterChange("consolidado", v)} />
            </div>
            <div className="space-y-1.5">
              <Label className="flex items-center gap-1.5 text-xs text-muted-foreground"><Ship className="h-3.5 w-3.5" /> Desembarque</Label>
              <UnloadingSelect desembarques={unloadings} value={selectedDesembarque} onValueChange={(v) => handleFilterChange("desembarque", v)} />
            </div>
            <div className="space-y-1.5">
              <Label className="flex items-center gap-1.5 text-xs text-muted-foreground"><Car className="h-3.5 w-3.5" /> Ruta</Label>
              <PackageDispatchSelect rutas={packageDispatchs} value={selectedRuta} onValueChange={(v) => handleFilterChange("ruta", v)} />
            </div>
          </div>

          <div className="flex flex-wrap items-end gap-3 border-t bg-muted/30 px-4 py-3">
            <span className="flex items-center gap-1.5 self-center text-sm font-medium"><History className="h-4 w-4 text-primary" /> Historial</span>
            <div className="w-full space-y-1.5 sm:w-60">
              <Label className="text-xs text-muted-foreground">Chofer (opcional)</Label>
              <RepartidorSelector selectedRepartidores={selectedRepartidores} onSelectionChange={setSelectedRepartidores} subsidiaryId={effectiveSubsidiaryId} />
            </div>
            <div className="w-full space-y-1.5 sm:w-44">
              <Label className="text-xs text-muted-foreground">Periodo</Label>
              <Select value={dateRangeFilter} onValueChange={(v: any) => setDateRangeFilter(v)}>
                <SelectTrigger className="bg-background"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="day">Hoy</SelectItem>
                  <SelectItem value="week">Esta semana</SelectItem>
                  <SelectItem value="month">Este mes</SelectItem>
                  <SelectItem value="custom">Personalizado</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {dateRangeFilter === "custom" && (
              <>
                <div className="w-full space-y-1.5 sm:w-40">
                  <Label className="text-xs text-muted-foreground">Desde</Label>
                  <input type="date" value={manualStartDate} onChange={(e) => setManualStartDate(e.target.value)} className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" />
                </div>
                <div className="w-full space-y-1.5 sm:w-40">
                  <Label className="text-xs text-muted-foreground">Hasta</Label>
                  <input type="date" value={manualEndDate} onChange={(e) => setManualEndDate(e.target.value)} className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" />
                </div>
              </>
            )}
            <div className="flex flex-wrap gap-2">
              <Button onClick={handleHistorySearch} disabled={isLoading || !range}>
                <Search className="mr-2 h-4 w-4" /> Buscar historial
              </Button>
              <Button variant="outline" className="bg-background" onClick={handleEfficiencyExcel} disabled={!!busy || !range}>
                {busy === "eff" ? <PmySpinner className="mr-2 h-4 w-4" /> : <FileSpreadsheet className="mr-2 h-4 w-4" />} Excel de eficiencia
              </Button>
            </div>
          </div>
        </Card>

        {/* Contenido */}
        {isLoading ? (
          <div className="relative flex h-64 flex-col items-center justify-center rounded-xl border border-dashed bg-muted/20">
            <LoaderWithOverlay overlay text={isHistoryMode ? "Buscando historial…" : "Cargando paquetes…"} className="rounded-xl" />
          </div>
        ) : !hasSelection ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed px-6 py-16 text-center">
            <span className="grid h-12 w-12 place-items-center rounded-full bg-muted"><Activity className="h-5 w-5 text-muted-foreground" /></span>
            <p className="mt-3 font-medium">Elige un consolidado, desembarque o ruta</p>
            <p className="mt-1 max-w-md text-sm text-muted-foreground">Verás sus entregas, DEX, cobros y escaneos. Para periodos anteriores usa Historial.</p>
          </div>
        ) : (
          <>
            {selection && (
              <MonitoringLayout
                title={selection.title}
                icon={selection.icon}
                selectionType={selection.type}
                entityId={selection.entityId}
                details={selection.details}
                packagesData={packages}
                stats={statsInfo}
                subsidiaryId={effectiveSubsidiaryId}
              />
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex rounded-lg bg-muted p-0.5">
                <button
                  type="button"
                  onClick={() => setViewMode("table")}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm transition-colors ${viewMode === "table" ? "bg-background font-medium shadow-sm" : "text-muted-foreground hover:text-foreground"}`}
                >
                  <TableIcon className="h-4 w-4" /> Paquetes <span className="tabular-nums text-muted-foreground">{packages.length}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("stats")}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm transition-colors ${viewMode === "stats" ? "bg-background font-medium shadow-sm" : "text-muted-foreground hover:text-foreground"}`}
                >
                  <Activity className="h-4 w-4" /> Dashboard
                </button>
              </div>
              <Button variant="ghost" size="sm" onClick={clearAllFilters} className="text-muted-foreground">
                <X className="mr-1.5 h-4 w-4" /> Limpiar selección
              </Button>
            </div>

            {viewMode === "stats" ? (
              <MonitoringDashboard
                statsInfo={statsInfo}
                routePerformanceData={routePerformanceData}
                statusData={statusData}
                destinationData={destinationData}
                chartType={chartType}
                setChartType={setChartType}
                statsRef={statsRef}
                onExportPDF={handleExportDashboardPDF}
                isLoading={busy === "dash"}
                packagesCount={packages.length}
              />
            ) : (
              <DataTable columns={columns} data={packages} />
            )}
          </>
        )}
      </div>

      {/* Plantilla oculta para el PDF de eficiencia */}
      <DriverEfficiencyPDFTemplate data={routePerformanceData} reportRef={pdfReportRef} />
    </AppLayout>
  )
}
