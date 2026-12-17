"use client"

import * as React from "react"
import type { ColumnDef } from "@tanstack/react-table"
import { ArrowDownUp } from "lucide-react"
import { Button } from "@/components/ui/button"
import { DataTable } from "@/components/data-table/data-table"
import { cn } from "@/lib/utils"
import { MonitoringInfo } from "./monitoring-types"
import { hmoDateTime } from "./monitoring-dates"
import { FilterKey, attentionRank, eventTime, matchesFilter } from "./monitoring-model"
import { DueCell, PayCell, RecipientCell, Scan67Cell, StatusCell, TrackingCell, WhereCell } from "./monitoring-cells"

/**
 * Tabla de guías de la selección, sobre el DataTable del proyecto (búsqueda,
 * filtro de estatus, columnas y paginación). Encima van los chips de filtro
 * rápido y el orden "lo que requiere atención primero".
 */
export function MonitoringTable({
  packages, filter, onFilter, no67, code, showScan, onOpen, selectedId,
}: {
  packages: MonitoringInfo[]
  filter: FilterKey
  onFilter: (f: FilterKey) => void
  no67: Set<string>
  code: string
  /** En historial no hay reporte sin 67: se oculta la columna y el chip. */
  showScan: boolean
  onOpen: (p: MonitoringInfo) => void
  selectedId?: string
}) {
  const [sort, setSort] = React.useState<"attention" | "event">("attention")

  const CHIPS: { key: FilterKey; label: string; hideEmpty?: boolean }[] = [
    { key: "todo", label: "Todas" },
    { key: "pend", label: "Pendientes" },
    { key: "ent", label: "Entregadas" },
    { key: "dex", label: "DEX" },
    { key: "hoy", label: "Vencen hoy" },
    { key: "porRec", label: "Cobro por recoger" },
    { key: "recog", label: "A liquidar" },
    ...(showScan ? [{ key: "sin67" as FilterKey, label: `Sin ${code}` }] : []),
    { key: "f2", label: "Carga / F2", hideEmpty: true },
    { key: "bod", label: "En bodega", hideEmpty: true },
    { key: "otro", label: "Otros", hideEmpty: true },
  ]
  const counts = React.useMemo(() => {
    const c: Partial<Record<FilterKey, number>> = {}
    CHIPS.forEach((ch) => { c[ch.key] = packages.filter((p) => matchesFilter(p, ch.key, no67)).length })
    return c
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [packages, no67, showScan, code])

  // El chip y el orden se aplican antes; DataTable conserva ese orden mientras
  // no se ordene por una columna.
  const data = React.useMemo(() => {
    const l = packages.filter((p) => matchesFilter(p, filter, no67))
    return l.sort(sort === "attention"
      ? (a, b) => attentionRank(a, no67) - attentionRank(b, no67) || eventTime(b) - eventTime(a)
      : (a, b) => eventTime(b) - eventTime(a))
  }, [packages, filter, no67, sort])

  const columns = React.useMemo((): ColumnDef<MonitoringInfo>[] => [
    {
      id: "trackingNumber",
      accessorFn: (r) => r.shipmentData.trackingNumber,
      header: "Guía",
      cell: ({ row }) => <TrackingCell p={row.original} />,
      enableHiding: false,
    },
    {
      id: "status",
      accessorFn: (r) => r.shipmentData.shipmentStatus?.toLowerCase().trim() ?? "",
      header: "Estatus",
      cell: ({ row }) => <StatusCell p={row.original} />,
      filterFn: (row, id, value: string[]) => !value?.length || value.includes(row.getValue(id)),
    },
    ...(showScan ? [{
      id: "scan",
      accessorFn: (r: MonitoringInfo) => (no67.has(r.shipmentData.trackingNumber) ? 0 : 1),
      header: `Escaneo ${code}`,
      cell: ({ row }: { row: { original: MonitoringInfo } }) => <Scan67Cell p={row.original} no67={no67} code={code} />,
    } as ColumnDef<MonitoringInfo>] : []),
    {
      id: "payment",
      accessorFn: (r) => Number(r.shipmentData.payment?.amount) || 0,
      header: "Cobro",
      cell: ({ row }) => <PayCell p={row.original} />,
    },
    {
      // id "recipientName": lo usa la búsqueda del DataTable (nombre + CP).
      id: "recipientName",
      accessorFn: (r) => `${r.shipmentData.recipientName ?? ""} ${r.shipmentData.recipientZip ?? ""}`,
      header: "Destinatario",
      cell: ({ row }) => <RecipientCell p={row.original} />,
    },
    {
      id: "ubicacion",
      accessorFn: (r) => (r.packageDispatch ? String(r.packageDispatch.driver ?? "") : "En bodega"),
      header: "Ubicación",
      cell: ({ row }) => <WhereCell p={row.original} />,
    },
    {
      id: "vence",
      accessorFn: (r) => r.shipmentData.commitDateTime ?? "",
      header: "Vence",
      cell: ({ row }) => <DueCell p={row.original} />,
    },
    {
      id: "evento",
      accessorFn: (r) => eventTime(r),
      header: "Últ. evento",
      cell: ({ row }) => <span className="whitespace-nowrap text-xs tabular-nums text-muted-foreground">{hmoDateTime(row.original.shipmentData.lastEventDate) || "—"}</span>,
    },
  ], [showScan, no67, code])

  return (
    <div className="space-y-3 rounded-xl border bg-card p-4">
      <div className="flex flex-wrap gap-1.5">
        {CHIPS.map((ch) => {
          const n = counts[ch.key] ?? 0
          if (ch.hideEmpty && !n && filter !== ch.key) return null
          const on = filter === ch.key
          return (
            <button
              key={ch.key}
              type="button"
              aria-pressed={on}
              onClick={() => onFilter(on && ch.key !== "todo" ? "todo" : ch.key)}
              className={cn(
                "flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs transition-colors",
                on ? "border-foreground bg-foreground text-background" : "bg-background text-muted-foreground hover:border-slate-400 hover:text-foreground",
              )}
            >
              {ch.label}<span className={cn("tabular-nums", on ? "opacity-70" : "text-muted-foreground/70")}>{n}</span>
            </button>
          )
        })}
      </div>

      <DataTable
        columns={columns}
        data={data}
        searchPlaceholder="Guía, destinatario o CP"
        initialPageSize={25}
        dense
        hideSelectionCount
        onRowClick={onOpen}
        activeRowId={(r) => r.shipmentData.id === selectedId}
        rowClassName={() => "align-top"}
        toolbarExtra={
          <Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => setSort(sort === "attention" ? "event" : "attention")} title="Cambiar orden">
            <ArrowDownUp className="mr-1.5 h-3.5 w-3.5" />{sort === "attention" ? "Lo que requiere atención primero" : "Último movimiento"}
          </Button>
        }
      />
    </div>
  )
}
