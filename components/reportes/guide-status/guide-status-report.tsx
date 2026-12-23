"use client"

import { useCallback, useMemo, useState } from "react"
import type { ColumnDef, ColumnFiltersState } from "@tanstack/react-table"
import { ArrowLeft, ClipboardPaste, Download, Eye, History, ListChecks, RefreshCw } from "lucide-react"
import { saveAs } from "file-saver"
import { toast } from "@/lib/toast"
import { Button } from "@/components/ui/button"
import { PmyLoader, PmySpinner } from "@/components/ui/pmy-loader"
import { DataTable } from "@/components/data-table/data-table"
import { OperationHeader } from "@/components/shared/operation-header"
import { StatBar, type StatItem } from "@/components/shared/stat-bar"
import { fetchGuideStatusReport } from "@/lib/services/reportes/guide-status"
import { buildGuideStatusExcel } from "@/lib/services/reportes/guide-status-excel"
import type { GuideAlert, GuideStatusReportData, GuideStatusRow } from "@/lib/types/guide-status"
import { carrierLabel } from "@/lib/package-dossier"
import {
  ALERT_KEYS, ALERTS, describeFilters, filterGuides, filterOptions, guideStatusLabel, hmoDate, NO_DRIVER, NOT_FOUND,
  rowBranch, rowDriver, rowStatus, statusesIn,
} from "@/lib/guide-status"
import { getStatusBadge } from "@/utils/shipment-status.utils"
import { cn } from "@/lib/utils"
import { BranchMatrix } from "./branch-matrix"
import { GuideInput } from "./guide-input"
import { GuidePanel, type GuidePanelTab } from "./guide-panel"
import { GuideAlertLabel, GuideStatusPill } from "./guide-status-pill"

const dash = <span className="text-muted-foreground">—</span>
const text = (value?: string | null) => (value ? <span className="text-xs">{value}</span> : dash)
const statusTextColor = (s: string) => (s === NOT_FOUND ? undefined : getStatusBadge(s).color.split(" ").find((c) => c.startsWith("text-")))
const HIDDEN = { unloadedBy: false, inventoriedBy: false, commitDateTime: false, recipientZip: false }

export function GuideStatusReport({ onBack }: { onBack: () => void }) {
  const [input, setInput] = useState("")
  const [data, setData] = useState<GuideStatusReportData | null>(null)
  const [editing, setEditing] = useState(true)
  const [loading, setLoading] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [view, setView] = useState<"guias" | "sucursal">("guias")
  const [filters, setFilters] = useState<ColumnFiltersState>([])
  const [search, setSearch] = useState("")
  const [selected, setSelected] = useState<GuideStatusRow | null>(null)
  const [tab, setTab] = useState<GuidePanelTab>("detalle")

  const rows = useMemo(() => data?.rows ?? [], [data])
  const filtered = useMemo(() => filterGuides(rows, filters, search), [rows, filters, search])
  const alert = (filters.find((f) => f.id === "alerts")?.value as GuideAlert[] | undefined)?.[0]

  const run = async (guides: string[], keepFilters: boolean) => {
    setLoading(true)
    try {
      setData(await fetchGuideStatusReport(guides))
      setEditing(false)
      if (!keepFilters) { setFilters([]); setSearch(""); setView("guias") }
    } catch (e: any) {
      toast.error(e?.response?.data?.message || "No se pudo consultar la lista. Intenta de nuevo en un momento.")
    } finally {
      setLoading(false)
    }
  }

  const exportExcel = async () => {
    if (!data || !filtered.length) return
    setExporting(true)
    try {
      const blob = await buildGuideStatusExcel(filtered, { generatedAt: data.generatedAt, filters: describeFilters(filters, search) })
      saveAs(blob, `estatus_guias_${hmoDate(data.generatedAt).replace(/[/: ]/g, "-")}.xlsx`)
    } catch {
      toast.error("No se pudo exportar el Excel.")
    } finally {
      setExporting(false)
    }
  }

  const toggleAlert = (key: GuideAlert) =>
    setFilters((prev) => [...prev.filter((f) => f.id !== "alerts"), ...(alert === key ? [] : [{ id: "alerts", value: [key] }])])

  const openRow = useCallback((row: GuideStatusRow, next: GuidePanelTab) => {
    if (!row.found) return
    setTab(next)
    setSelected(row)
  }, [])
  const closePanel = useCallback(() => setSelected(null), [])

  const pickBranch = useCallback((branch: string, status: string) => {
    setFilters((prev) => [
      ...prev.filter((f) => f.id !== "subsidiary" && f.id !== "status"),
      { id: "subsidiary", value: [branch] },
      { id: "status", value: [status] },
    ])
    setView("guias")
  }, [])

  const columns = useMemo<ColumnDef<GuideStatusRow>[]>(() => [
    {
      id: "trackingNumber", header: "Guía", accessorFn: (r) => r.query, enableHiding: false,
      cell: ({ row: { original: r } }) => (
        <span className="font-mono text-xs font-medium">
          {r.query}
          {new Set(r.pieces.map((p) => p.key)).size > 1 && <Tag>{new Set(r.pieces.map((p) => p.key)).size} pzas</Tag>}
          {r.kind === "charge" && <Tag>F2</Tag>}
        </span>
      ),
    },
    { id: "carrier", header: "Paquetería", accessorFn: (r) => carrierLabel(r.carrier), cell: ({ getValue }) => text(String(getValue())) },
    { id: "subsidiary", header: "Sucursal", accessorFn: rowBranch, cell: ({ row }) => text(row.original.subsidiaryName) },
    { id: "status", header: "Estatus", accessorFn: rowStatus, cell: ({ row }) => <GuideStatusPill status={rowStatus(row.original)} /> },
    {
      id: "lastMovement", header: "Último movimiento", accessorFn: (r) => r.lastMovement?.date ?? "",
      cell: ({ row: { original: { lastMovement: m } } }) => {
        if (!m) return dash
        const detail = [m.code, m.description].filter(Boolean).join(" · ")
        return (
          <div className="text-xs">
            <div>{hmoDate(m.date)}</div>
            <div className="max-w-[260px] truncate text-muted-foreground" title={detail}>{detail}</div>
          </div>
        )
      },
    },
    {
      id: "alerts", header: "Por revisar", accessorFn: (r) => r.alerts.map((a) => ALERTS[a].label).join(", "),
      cell: ({ row }) => (row.original.alerts.length ? row.original.alerts.map((a) => <GuideAlertLabel key={a} alert={a} />) : dash),
    },
    {
      id: "driver", header: "Chofer", accessorFn: rowDriver,
      cell: ({ row: { original: r } }) =>
        r.departureAt ? (
          <div className="text-xs">
            <div className="max-w-[200px] truncate font-medium" title={r.driver ?? undefined}>{r.driver ?? NO_DRIVER}</div>
            <div className="text-muted-foreground">{[r.vehicle, `salió ${hmoDate(r.departureAt, "short")}`].filter(Boolean).join(" · ")}</div>
          </div>
        ) : dash,
    },
    { id: "unloadedBy", header: "Desembarcó", accessorFn: (r) => r.unloadedBy ?? "", cell: ({ row }) => text(row.original.unloadedBy) },
    { id: "inventoriedBy", header: "Inventarió", accessorFn: (r) => r.inventoriedBy ?? "", cell: ({ row }) => text(row.original.inventoriedBy) },
    { id: "consNumber", header: "Consolidado", accessorFn: (r) => r.consNumber ?? "", cell: ({ row }) => text(row.original.consNumber) },
    { id: "commitDateTime", header: "Vence", accessorFn: (r) => r.commitDateTime ?? "", cell: ({ row }) => text(hmoDate(row.original.commitDateTime, "day")) },
    { id: "recipientName", header: "Destinatario", accessorFn: (r) => r.recipientName ?? "", cell: ({ row }) => <div className="max-w-[220px] truncate">{text(row.original.recipientName)}</div> },
    { id: "recipientZip", header: "C.P.", accessorFn: (r) => r.recipientZip ?? "", cell: ({ row }) => text(row.original.recipientZip) },
    {
      id: "actions", header: "Acciones", enableSorting: false, enableHiding: false,
      meta: { className: "sticky right-0 border-l bg-background" },
      cell: ({ row: { original: r } }) =>
        r.found ? (
          <div className="flex justify-end">
            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openRow(r, "detalle")} title="Ver detalle" aria-label={`Ver detalle de la guía ${r.query}`}>
              <Eye className="h-4 w-4" />
            </Button>
            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openRow(r, "historial")} title="Ver historial" aria-label={`Ver historial de la guía ${r.query}`}>
              <History className="h-4 w-4" />
            </Button>
          </div>
        ) : dash,
    },
  ], [openRow])

  const facets = useMemo(
    () =>
      ([["subsidiary", "Sucursal"], ["status", "Estatus"], ["carrier", "Paquetería"], ["driver", "Chofer"]] as const).map(([id, title]) => ({
        columnId: id, title, options: filterOptions(rows, filters, search, id),
      })),
    [rows, filters, search],
  )

  const stats = useMemo<StatItem[]>(
    () => [
      { label: "Guías", value: filtered.length },
      ...statusesIn(rows).map((s) => ({
        label: guideStatusLabel(s), value: filtered.filter((r) => rowStatus(r) === s).length, valueClassName: statusTextColor(s),
      })),
    ],
    [rows, filtered],
  )

  const alertCounts = useMemo(() => {
    const base = filterGuides(rows, filters, search, "alerts")
    return ALERT_KEYS.map((key) => ({ key, count: base.filter((r) => r.alerts.includes(key)).length }))
      .filter(({ key }) => rows.some((r) => r.alerts.includes(key)))
  }, [rows, filters, search])

  const back = (
    <Button variant="ghost" size="icon" onClick={onBack} className="h-9 w-9 shrink-0" aria-label="Volver a reportes" title="Volver a reportes">
      <ArrowLeft className="h-4 w-4" />
    </Button>
  )

  if (editing || !data) {
    return (
      <>
        <OperationHeader
          icon={ListChecks}
          title="Estatus de guías"
          description="Consulta el estatus y la sucursal de una lista de guías"
          actions={
            <div className="flex items-center gap-2">
              {back}
              {data && <Button variant="outline" size="sm" className="h-9" onClick={() => setEditing(false)}>Volver al resultado</Button>}
            </div>
          }
        />
        <GuideInput value={input} onChange={setInput} onSubmit={(guides) => run(guides, false)} loading={loading} />
      </>
    )
  }

  return (
    <div className="space-y-3">
      <OperationHeader
        icon={ListChecks}
        title="Estatus de guías"
        description={`${rows.length.toLocaleString("es-MX")} ${rows.length === 1 ? "guía" : "guías"} · consultado ${hmoDate(data.generatedAt)}`}
        actions={
          <div className="flex items-center gap-2">
            {back}
            <div className="inline-flex h-9 shrink-0 items-center rounded-md border p-0.5">
              {([["guias", "Guías"], ["sucursal", "Por sucursal"]] as const).map(([key, label]) => (
                <Button key={key} size="sm" variant={view === key ? "default" : "ghost"} className="h-7 px-2.5 text-xs" aria-pressed={view === key} onClick={() => setView(key)}>
                  {label}
                </Button>
              ))}
            </div>
            <Button variant="outline" size="sm" className="h-9 shrink-0" onClick={() => setEditing(true)}>
              <ClipboardPaste className="mr-1.5 h-4 w-4" />Nueva lista
            </Button>
            <Button variant="outline" size="sm" className="h-9 shrink-0" onClick={() => run(rows.map((r) => r.query), true)} disabled={loading}>
              {loading ? <PmySpinner className="mr-1.5 h-4 w-4" /> : <RefreshCw className="mr-1.5 h-4 w-4" />}Actualizar
            </Button>
            <Button size="sm" className="h-9 shrink-0" onClick={exportExcel} disabled={exporting || !filtered.length}>
              {exporting ? <PmySpinner className="mr-1.5 h-4 w-4" /> : <Download className="mr-1.5 h-4 w-4" />}
              Exportar Excel ({filtered.length.toLocaleString("es-MX")})
            </Button>
          </div>
        }
      />

      <StatBar items={stats} />

      {alertCounts.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-medium">Por revisar</span>
          {alertCounts.map(({ key, count }) => (
            <Button
              key={key}
              variant="outline"
              size="sm"
              aria-pressed={alert === key}
              title={ALERTS[key].help}
              onClick={() => toggleAlert(key)}
              className={cn("h-7 gap-1.5 rounded-full px-3 text-xs", alert === key && "border-amber-600 bg-amber-100 text-amber-900 hover:bg-amber-100")}
            >
              {ALERTS[key].pill}
              <span className={cn("tabular-nums", count ? "text-amber-700" : "text-muted-foreground")}>{count}</span>
            </Button>
          ))}
        </div>
      )}

      {loading ? (
        <div className="rounded-lg border bg-card"><PmyLoader messages="report" className="py-14" /></div>
      ) : view === "sucursal" ? (
        <BranchMatrix rows={filtered} onPick={pickBranch} />
      ) : (
        <DataTable
          dense
          hideSelectionCount
          manualFiltering
          columns={columns}
          data={filtered}
          filters={facets}
          columnFilters={filters}
          onColumnFiltersChange={setFilters}
          globalFilter={search}
          onGlobalFilterChange={setSearch}
          searchPlaceholder="Buscar guía, chofer, consolidado…"
          initialColumnVisibility={HIDDEN}
          initialPageSize={20}
          onRowClick={(r) => openRow(r, "detalle")}
          activeRowId={(r) => r.query === selected?.query}
        />
      )}

      <GuidePanel row={selected} tab={tab} onTabChange={setTab} onClose={closePanel} />
    </div>
  )
}

function Tag({ children }: { children: React.ReactNode }) {
  return <span className="ml-1.5 rounded bg-muted px-1 font-sans text-[10px] font-medium text-muted-foreground">{children}</span>
}
