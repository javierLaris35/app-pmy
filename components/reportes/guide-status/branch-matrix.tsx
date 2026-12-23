"use client"

import { useMemo } from "react"
import type { ColumnDef } from "@tanstack/react-table"
import { Button } from "@/components/ui/button"
import { DataTable } from "@/components/data-table/data-table"
import type { GuideStatusRow } from "@/lib/types/guide-status"
import { guideStatusLabel, statusesIn, summarizeByBranch, type BranchSummary } from "@/lib/guide-status"

const TOTAL = "Total"

/** Conteo por sucursal y estatus; cada número abre esas guías en la lista. */
export function BranchMatrix({ rows, onPick }: { rows: GuideStatusRow[]; onPick: (branch: string, status: string) => void }) {
  const statuses = useMemo(() => statusesIn(rows), [rows])
  const data = useMemo<BranchSummary[]>(() => {
    const branches = summarizeByBranch(rows)
    const counts = Object.fromEntries(statuses.map((s) => [s, branches.reduce((n, b) => n + (b.counts[s] ?? 0), 0)]))
    return [...branches, { branch: TOTAL, counts, total: rows.length }]
  }, [rows, statuses])

  const columns = useMemo<ColumnDef<BranchSummary>[]>(() => [
    { id: "branch", accessorKey: "branch", header: "Sucursal", enableSorting: false },
    ...statuses.map((status): ColumnDef<BranchSummary> => ({
      id: `s_${status}`,
      header: guideStatusLabel(status),
      accessorFn: (r) => r.counts[status] ?? 0,
      enableSorting: false,
      cell: ({ row }) => {
        const n = row.original.counts[status] ?? 0
        if (!n) return <span className="px-2 text-muted-foreground">—</span>
        if (row.original.branch === TOTAL) return <span className="px-2 tabular-nums">{n}</span>
        return (
          <Button
            variant="ghost"
            size="sm"
            className="h-7 px-2 tabular-nums hover:underline"
            onClick={() => onPick(row.original.branch, status)}
            aria-label={`Ver ${n} guías de ${row.original.branch} en ${guideStatusLabel(status)}`}
          >
            {n}
          </Button>
        )
      },
    })),
    { id: "total", accessorKey: "total", header: TOTAL, enableSorting: false, cell: ({ getValue }) => <span className="font-semibold tabular-nums">{String(getValue())}</span> },
  ], [statuses, onPick])

  return (
    <DataTable
      dense
      hideToolbar
      hideSelectionCount
      columns={columns}
      data={data}
      initialPageSize={50}
      rowClassName={(r) => (r.branch === TOTAL ? "bg-muted font-semibold hover:bg-muted" : undefined)}
    />
  )
}
