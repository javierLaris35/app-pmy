"use client"

import * as React from "react"
import { ArrowDownUp, ChevronLeft, ChevronRight, Columns3, Search } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuLabel, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { cn } from "@/lib/utils"
import { MonitoringInfo } from "./monitoring-types"
import { hmoDateTime } from "./monitoring-dates"
import { FilterKey, attentionRank, eventTime, matchesFilter } from "./monitoring-model"
import { DueCell, PayCell, RecipientCell, Scan67Cell, StatusCell, TrackingCell, WhereCell } from "./monitoring-cells"

const PAGE = 25

type ColId = "status" | "scan" | "pay" | "recipient" | "where" | "due" | "event"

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
  const [q, setQ] = React.useState("")
  const [sort, setSort] = React.useState<"attention" | "event">("attention")
  const [page, setPage] = React.useState(1)
  const [hidden, setHidden] = React.useState<Set<ColId>>(new Set())

  const COLS: { id: ColId; label: string }[] = [
    { id: "status", label: "Estatus" },
    ...(showScan ? [{ id: "scan" as ColId, label: `Escaneo ${code}` }] : []),
    { id: "pay", label: "Cobro" },
    { id: "recipient", label: "Destinatario" },
    { id: "where", label: "Ubicación" },
    { id: "due", label: "Vence" },
    { id: "event", label: "Últ. evento" },
  ]
  const visible = COLS.filter((c) => !hidden.has(c.id))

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

  const list = React.useMemo(() => {
    const term = q.trim().toLowerCase()
    let l = packages.filter((p) => matchesFilter(p, filter, no67))
    if (term) {
      l = l.filter((p) => {
        const s = p.shipmentData
        return s.trackingNumber?.toLowerCase().includes(term) || s.recipientName?.toLowerCase().includes(term) || s.recipientZip?.includes(term)
      })
    }
    return [...l].sort(sort === "attention"
      ? (a, b) => attentionRank(a, no67) - attentionRank(b, no67) || eventTime(b) - eventTime(a)
      : (a, b) => eventTime(b) - eventTime(a))
  }, [packages, filter, no67, q, sort])

  React.useEffect(() => setPage(1), [filter, q, sort, packages])
  const pages = Math.max(1, Math.ceil(list.length / PAGE))
  const cur = Math.min(page, pages)
  const rows = list.slice((cur - 1) * PAGE, cur * PAGE)

  const cell = (id: ColId, p: MonitoringInfo) => {
    switch (id) {
      case "status": return <StatusCell p={p} />
      case "scan": return <Scan67Cell p={p} no67={no67} code={code} />
      case "pay": return <PayCell p={p} />
      case "recipient": return <RecipientCell p={p} />
      case "where": return <WhereCell p={p} />
      case "due": return <DueCell p={p} />
      case "event": return <span className="whitespace-nowrap text-xs tabular-nums text-muted-foreground">{hmoDateTime(p.shipmentData.lastEventDate) || "—"}</span>
    }
  }

  return (
    <div className="overflow-hidden rounded-xl border bg-card">
      <div className="flex flex-wrap items-center gap-2 border-b px-4 py-2.5">
        <div className="flex flex-wrap gap-1.5">
          {CHIPS.map((ch) => {
            const n = counts[ch.key] ?? 0
            if (ch.hideEmpty && !n && filter !== ch.key) return null
            const on = filter === ch.key
            return (
              <button
                key={ch.key}
                type="button"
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
        <div className="ml-auto flex items-center gap-2">
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Guía, destinatario o CP" className="h-8 w-52 pl-8 text-sm" />
          </div>
          <Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => setSort(sort === "attention" ? "event" : "attention")} title="Cambiar orden">
            <ArrowDownUp className="mr-1.5 h-3.5 w-3.5" />{sort === "attention" ? "Lo que requiere atención primero" : "Último movimiento"}
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="icon" className="h-8 w-8" aria-label="Columnas"><Columns3 className="h-3.5 w-3.5" /></Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              <DropdownMenuLabel className="text-xs text-muted-foreground">Columnas</DropdownMenuLabel>
              {COLS.map((c) => (
                <DropdownMenuCheckboxItem
                  key={c.id}
                  checked={!hidden.has(c.id)}
                  onSelect={(e) => e.preventDefault()}
                  onCheckedChange={(v) => setHidden((h) => { const n = new Set(h); if (v) n.delete(c.id); else n.add(c.id); return n })}
                >{c.label}</DropdownMenuCheckboxItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
            <tr>
              <th className="px-4 py-2 font-medium">Guía</th>
              {visible.map((c) => <th key={c.id} className="whitespace-nowrap px-3 py-2 font-medium">{c.label}</th>)}
              <th className="w-8" />
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => (
              <tr
                key={p.shipmentData.id}
                tabIndex={0}
                onClick={() => onOpen(p)}
                onKeyDown={(e) => { if (e.key === "Enter") onOpen(p) }}
                className={cn("cursor-pointer border-b align-top last:border-0 hover:bg-muted/40 focus-visible:bg-muted/40 focus-visible:outline-none", selectedId === p.shipmentData.id && "bg-orange-50")}
              >
                <td className="px-4 py-2.5"><TrackingCell p={p} /></td>
                {visible.map((c) => <td key={c.id} className="px-3 py-2.5">{cell(c.id, p)}</td>)}
                <td className="pr-3 pt-3"><ChevronRight className="h-4 w-4 text-muted-foreground/50" /></td>
              </tr>
            ))}
            {!rows.length && (
              <tr><td colSpan={visible.length + 2} className="px-4 py-10 text-center text-sm text-muted-foreground">Ninguna guía con este filtro.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-between border-t px-4 py-2 text-xs text-muted-foreground">
        <span className="tabular-nums">{list.length} guías · clic en una guía para ver su historial</span>
        <span className="flex items-center gap-1">
          <Button variant="outline" size="icon" className="h-7 w-7" disabled={cur <= 1} onClick={() => setPage(cur - 1)} aria-label="Página anterior"><ChevronLeft className="h-3.5 w-3.5" /></Button>
          <span className="px-2 tabular-nums">Página {cur} de {pages}</span>
          <Button variant="outline" size="icon" className="h-7 w-7" disabled={cur >= pages} onClick={() => setPage(cur + 1)} aria-label="Página siguiente"><ChevronRight className="h-3.5 w-3.5" /></Button>
        </span>
      </div>
    </div>
  )
}
