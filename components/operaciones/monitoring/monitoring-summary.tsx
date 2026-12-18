"use client"

import * as React from "react"
import { AlarmClock, Banknote, CheckCircle2, CircleX, HandCoins, PanelRightOpen, ScanLine } from "lucide-react"
import { cn } from "@/lib/utils"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { MonitoringInfo, PackageStats } from "./monitoring-types"
import { FilterKey, PanelKind, StopStats, amountOf, dueOf, getEfficiencyStatus, hasPayment, isCollected, isToCollect, money } from "./monitoring-model"

export interface ContextItem { label?: string; value: React.ReactNode; icon?: React.ElementType }

/** Franja de contexto (qué se está viendo) + barra de distribución por estatus. */
export function ContextStrip({ lead, items, stats, stops }: { lead: React.ReactNode; items: ContextItem[]; stats: PackageStats; stops?: StopStats }) {
  const otros = Math.max(0, stats.total - stats.entregados - stats.noEntregados - stats.enRuta - stats.enBodega)
  const seg = [
    { label: "Entregados", v: stats.entregados, c: "bg-emerald-600" },
    { label: "DEX", v: stats.noEntregados, c: "bg-red-500" },
    { label: "En ruta", v: stats.enRuta, c: "bg-sky-400" },
    { label: "En bodega", v: stats.enBodega, c: "bg-amber-400" },
    { label: "Otros", v: otros, c: "bg-slate-300" },
  ]
  const pct = (v: number) => (stats.total ? (v / stats.total) * 100 : 0)
  return (
    <div className="rounded-xl border bg-card px-4 py-3">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
        {lead}
        {items.map((it, i) => {
          const Icon = it.icon
          return (
            <span key={i} className="text-sm text-muted-foreground">
              {it.label && <span className="block text-xs">{it.label}</span>}
              <span className={cn("flex items-center gap-1", it.label && "font-medium text-foreground")}>
                {Icon && <Icon className="h-3.5 w-3.5" />}{it.value}
              </span>
            </span>
          )
        })}
        <span className="ml-auto flex items-center gap-5 text-right">
          {stops && (
            <>
              <StopsFigure stops={stops} />
              <span className="h-8 w-px bg-border" aria-hidden />
            </>
          )}
          <span>
            <span className="block text-xs text-muted-foreground">Paquetes</span>
            <span className="block text-2xl font-semibold leading-none tabular-nums">{stats.total}</span>
          </span>
        </span>
      </div>
      <div className="mt-3 flex h-2 overflow-hidden rounded-full bg-muted" role="img" aria-label="Distribución por estatus">
        {seg.map((s) => <span key={s.label} className={s.c} style={{ width: `${pct(s.v)}%` }} />)}
      </div>
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        {seg.map((s) => (
          <span key={s.label} className="flex items-center gap-1.5">
            <span className={cn("h-2 w-2 rounded-full", s.c)} />
            {s.label} <span className="font-semibold tabular-nums text-foreground">{s.v}</span>
            <span className="tabular-nums">({Math.round(pct(s.v))}%)</span>
          </span>
        ))}
      </div>
    </div>
  )
}

/** Paradas de la salida (mismo CP + dirección); el desglose va en el tooltip para no ocupar alto. */
function StopsFigure({ stops }: { stops: StopStats }) {
  const perStop = stops.total ? (stops.packages / stops.total).toFixed(1) : "0"
  const rows: [string, React.ReactNode][] = [
    ["Visitadas", stops.total - stops.pending],
    ["Por visitar", stops.pending],
    ["Con varios paquetes", stops.multi],
    ["Máximo en una parada", stops.max],
    ["Paquetes por parada", perStop],
  ]
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button type="button" className="cursor-default rounded-md text-right focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <span className="block text-xs text-muted-foreground">Paradas</span>
          <span className="block text-2xl font-semibold leading-none tabular-nums">{stops.total}</span>
        </button>
      </TooltipTrigger>
      <TooltipContent side="bottom" align="end" className="w-72 max-w-none p-3">
        <p className="font-medium">{stops.total} {stops.total === 1 ? "parada" : "paradas"} para {stops.packages} paquetes</p>
        <p className="mt-0.5 text-muted-foreground">Una parada = mismo CP y dirección. Por visitar = le queda algún paquete en ruta.</p>
        <div className="mt-2 grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 tabular-nums">
          {rows.map(([k, v]) => (
            <React.Fragment key={k}><span className="text-muted-foreground">{k}</span><span className="text-right font-medium">{v}</span></React.Fragment>
          ))}
        </div>
      </TooltipContent>
    </Tooltip>
  )
}

function VerButton({ onClick, label = "Ver" }: { onClick: () => void; label?: string }) {
  return (
    <button
      type="button"
      onClick={(e) => { e.stopPropagation(); onClick() }}
      className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
      aria-label={label === "Ver" ? undefined : label}
    >
      {label === "Ver" && "Ver"}<PanelRightOpen className="h-3.5 w-3.5" />
    </button>
  )
}

function Tile({
  active, onClick, title, icon: Icon, iconClass, value, valueClass, sub, children, onVer, className,
}: {
  active?: boolean
  onClick?: () => void
  title: string
  icon: React.ElementType
  iconClass: string
  value: React.ReactNode
  valueClass?: string
  sub: React.ReactNode
  children?: React.ReactNode
  onVer?: () => void
  className?: string
}) {
  return (
    <div
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      onClick={onClick}
      onKeyDown={(e) => { if (onClick && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); onClick() } }}
      className={cn(
        "flex flex-col rounded-xl border bg-card p-4 text-left transition-[border-color,box-shadow]",
        onClick && "cursor-pointer hover:border-slate-400",
        active && "border-primary ring-1 ring-primary",
        className,
      )}
    >
      <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
        <Icon className={cn("h-4 w-4 shrink-0", iconClass)} /><span className="whitespace-nowrap">{title}</span>
        {onVer && <span className="ml-auto"><VerButton onClick={onVer} /></span>}
      </span>
      <span className={cn("mt-1 text-2xl font-semibold tracking-tight tabular-nums", valueClass)}>{value}</span>
      <span className="mt-0.5 text-xs text-muted-foreground tabular-nums">{sub}</span>
      {children}
    </div>
  )
}

/** Los 5 indicadores. Clic en el indicador filtra la tabla; "Ver" abre su panel. */
export function SummaryTiles({
  stats, packages, filter, onFilter, onPanel, no67Count, no67Loading, code, canCheckNo67,
}: {
  stats: PackageStats
  packages: MonitoringInfo[]
  filter: FilterKey
  onFilter: (f: FilterKey) => void
  onPanel: (k: PanelKind) => void
  no67Count: number
  no67Loading: boolean
  code: string
  canCheckNo67: boolean
}) {
  const ef = getEfficiencyStatus(stats.eficiencia)
  const toggle = (f: FilterKey) => onFilter(filter === f ? "todo" : f)

  const m = React.useMemo(() => {
    const due = packages.filter((p) => dueOf(p) !== null)
    const porRec = packages.filter(isToCollect)
    const recog = packages.filter(isCollected)
    const cob = packages.filter(hasPayment)
    const dexBy: Record<string, number> = {}
    packages.forEach((p) => {
      const c = p.shipmentData.dexCode
      if (c) dexBy[c] = (dexBy[c] || 0) + 1
    })
    const dexTop = Object.entries(dexBy).sort((a, b) => b[1] - a[1]).slice(0, 3)
    return {
      due: due.length, late: due.filter((p) => dueOf(p) === "late").length,
      cob: cob.length, cobAmt: amountOf(cob), porRec: porRec.length, porRecAmt: amountOf(porRec), recog: recog.length, recogAmt: amountOf(recog), dexTop,
    }
  }, [packages])

  const intentos = stats.entregados + stats.noEntregados

  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
      <Tile
        active={filter === "ent"} onClick={() => toggle("ent")}
        title="Entregas" icon={CheckCircle2} iconClass="text-emerald-600"
        value={<>{stats.entregados}<span className="text-base font-normal text-muted-foreground"> / {stats.total}</span></>}
        sub={<>Eficiencia <span className={cn("font-semibold", ef.value)}>{stats.eficiencia.toFixed(1)}%</span></>}
      >
        <span className={cn("mt-2 inline-flex w-fit rounded-full px-2 py-0.5 text-[11px] font-medium ring-1", ef.badge)}>{ef.text}</span>
      </Tile>

      <Tile
        active={filter === "dex"} onClick={() => toggle("dex")} onVer={() => onPanel("dex")}
        title="DEX" icon={CircleX} iconClass="text-red-600"
        value={stats.noEntregados} valueClass={stats.noEntregados ? "text-red-700" : undefined}
        sub={`${intentos ? Math.round((stats.noEntregados / intentos) * 100) : 0}% de los intentos`}
      >
        <span className="mt-2 text-[11px] text-muted-foreground">
          {m.dexTop.length ? m.dexTop.map(([k, v]) => `DEX ${k} · ${v}`).join("   ") : "Sin códigos DEX"}
        </span>
      </Tile>

      <Tile
        active={filter === "hoy"} onClick={() => toggle("hoy")} onVer={() => onPanel("hoy")}
        title="Vencen hoy" icon={AlarmClock} iconClass="text-orange-600"
        value={m.due} valueClass={m.due ? "text-orange-700" : undefined}
        sub={m.late ? <><span className="font-medium text-red-700">{m.late} ya vencidas</span> · sin entregar</> : "Compromiso hoy, sin entregar"}
      />

      {canCheckNo67 ? (
        <Tile
          active={filter === "sin67"} onClick={() => toggle("sin67")} onVer={() => onPanel("sin67")}
          title={`Sin ${code}`} icon={ScanLine} iconClass="text-indigo-600"
          value={no67Loading ? "…" : no67Count} valueClass={no67Count ? "text-indigo-700" : undefined}
          sub={no67Count ? <span className="font-medium text-red-700">salieron sin escaneo {code}</span> : `Todas con ${code}`}
        />
      ) : (
        <div className="flex flex-col rounded-xl border border-dashed bg-muted/40 p-4">
          <span className="flex items-center gap-1.5 text-sm text-muted-foreground"><ScanLine className="h-4 w-4" />Escaneo {code}</span>
          <span className="mt-1 text-2xl font-semibold text-muted-foreground/50">—</span>
          <span className="mt-0.5 text-xs text-muted-foreground">Elige una ruta, consolidado o desembarque</span>
        </div>
      )}

      <div className="flex flex-col rounded-xl border bg-card p-4 md:col-span-2">
        <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
          <Banknote className="h-4 w-4 text-blue-600" />Cobros
          {m.cob > 0 && <span className="ml-auto"><VerButton onClick={() => onPanel("cob")} /></span>}
        </span>
        <span className="mt-1 text-2xl font-semibold tracking-tight tabular-nums">{money(m.cobAmt)}</span>
        <span className="mt-0.5 text-xs text-muted-foreground tabular-nums">{m.cob} guías con cobro</span>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button
            type="button" onClick={() => toggle("porRec")}
            className={cn("rounded-lg border bg-amber-50/60 p-2.5 text-left", filter === "porRec" ? "border-primary ring-1 ring-primary" : "border-transparent")}
          >
            <span className="flex items-center gap-1 text-xs text-amber-800"><HandCoins className="h-3.5 w-3.5" />Por recoger</span>
            <span className="block font-semibold tabular-nums">{money(m.porRecAmt)}</span>
            <span className="text-[11px] text-muted-foreground tabular-nums">{m.porRec} guías sin entregar</span>
          </button>
          <div
            role="button" tabIndex={0} onClick={() => toggle("recog")}
            onKeyDown={(e) => { if (e.key === "Enter") toggle("recog") }}
            className={cn("cursor-pointer rounded-lg border bg-emerald-50/60 p-2.5 text-left", filter === "recog" ? "border-primary ring-1 ring-primary" : "border-transparent")}
          >
            <span className="flex items-center gap-1 text-xs text-emerald-800">
              <Banknote className="h-3.5 w-3.5" />A liquidar a FedEx
              {m.recog > 0 && <span className="ml-auto"><VerButton onClick={() => onPanel("liq")} label="Ver a liquidar a FedEx" /></span>}
            </span>
            <span className="block font-semibold tabular-nums text-emerald-700">{money(m.recogAmt)}</span>
            <span className="text-[11px] text-muted-foreground tabular-nums">{m.recog} recogidos</span>
          </div>
        </div>
      </div>
    </div>
  )
}
