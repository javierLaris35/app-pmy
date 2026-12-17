"use client"

import * as React from "react"
import { type LucideIcon, AlertCircle, Banknote, CheckCircle2, ChevronRight, CircleX, Gauge, ScanLine } from "lucide-react"
import { Card } from "@/components/ui/card"
import { cn } from "@/lib/utils"
import { PackageStats, MonitoringInfo } from "./monitoring-types"
import { AllPaymentsDialog, PaymentsToSettleDialog, UndeliveredPackagesDialog, getEfficiencyStatus } from "./packages-stadistics"
import { ExpiringTodayDialog, No67Dialog, useOperationAlerts, type EntityType } from "./expiring-today-card"
import { STATUS_NO_ENTREGADOS } from "./monitoring-stats"

export interface SelectionDetail {
  label: string
  value: React.ReactNode
}

interface MonitoringLayoutProps {
  title: string
  icon: LucideIcon
  selectionType: EntityType
  /** Id real de la entidad; sin él (historial) no se consulta el sin 67. */
  entityId?: string
  details: SelectionDetail[]
  stats: PackageStats
  packagesData: MonitoringInfo[]
  subsidiaryId?: string
}

const money = (n: number) => n.toLocaleString("es-MX", { style: "currency", currency: "MXN", minimumFractionDigits: 2 })
const pct = (n: number) => `${n.toFixed(1)}%`

function Tile({ icon: Icon, iconClass, label, value, sub, valueClass, onClick, children }: {
  icon: LucideIcon
  iconClass: string
  label: string
  value: React.ReactNode
  sub?: React.ReactNode
  valueClass?: string
  onClick?: () => void
  children?: React.ReactNode
}) {
  const Comp = onClick ? "button" : "div"
  return (
    <Comp
      type={onClick ? "button" : undefined}
      onClick={onClick}
      className={cn(
        "group flex min-w-0 flex-col rounded-lg border bg-card p-3.5 text-left transition-colors",
        onClick && "cursor-pointer hover:border-foreground/25 hover:bg-muted/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
      )}
    >
      <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
        <Icon className={cn("h-3.5 w-3.5", iconClass)} />
        <span className="truncate">{label}</span>
        {onClick && <ChevronRight className="ml-auto h-3.5 w-3.5 opacity-0 transition-opacity group-hover:opacity-60" />}
      </span>
      <span className={cn("mt-1.5 text-2xl font-semibold tracking-tight tabular-nums", valueClass)}>{value}</span>
      {sub && <span className="mt-0.5 text-xs text-muted-foreground tabular-nums">{sub}</span>}
      {children}
    </Comp>
  )
}

/** Barra de distribución por estatus de la selección. */
function StatusBar({ stats }: { stats: PackageStats }) {
  const total = Math.max(1, stats.total)
  const segments = [
    { key: "Entregados", value: stats.entregados, cls: "bg-emerald-500" },
    { key: "En ruta", value: stats.enRuta, cls: "bg-sky-500" },
    { key: "En bodega", value: stats.enBodega, cls: "bg-amber-400" },
    { key: "DEX", value: stats.noEntregados, cls: "bg-red-500" },
  ]
  const otros = Math.max(0, stats.total - segments.reduce((s, x) => s + x.value, 0))
  if (otros) segments.push({ key: "Otros", value: otros, cls: "bg-muted-foreground/30" })
  return (
    <div>
      <div className="flex h-2 overflow-hidden rounded-full bg-muted">
        {segments.map((s) => s.value > 0 && (
          <div key={s.key} className={s.cls} style={{ width: `${(s.value / total) * 100}%` }} title={`${s.key}: ${s.value}`} />
        ))}
      </div>
      <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground">
        {segments.map((s) => (
          <span key={s.key} className="inline-flex items-center gap-1.5 tabular-nums">
            <span className={cn("h-2 w-2 rounded-full", s.cls)} />
            {s.key} <span className="font-medium text-foreground">{s.value}</span>
            <span>({((s.value / total) * 100).toFixed(0)}%)</span>
          </span>
        ))}
      </div>
    </div>
  )
}

export function MonitoringLayout({ title, icon: Icon, selectionType, entityId, details, stats, packagesData, subsidiaryId }: MonitoringLayoutProps) {
  const [dialog, setDialog] = React.useState<"" | "dex" | "today" | "no67" | "payments" | "settle">("")
  const close = () => setDialog("")
  const { expiringToday, no67, isLoadingNo67, code, canCheckNo67 } = useOperationAlerts({ packagesData, entityId, entityType: selectionType, subsidiaryId })

  const efficiency = getEfficiencyStatus(stats.eficiencia)

  const undelivered = React.useMemo(
    () => packagesData.filter((p) => STATUS_NO_ENTREGADOS.includes(p.shipmentData.shipmentStatus?.toLowerCase().trim() ?? "")),
    [packagesData],
  )
  const withPayment = React.useMemo(() => packagesData.filter((p) => (p.shipmentData?.payment?.amount ?? 0) > 0), [packagesData])
  const toSettle = React.useMemo(
    () => withPayment.filter((p) => p.shipmentData.shipmentStatus?.toLowerCase().trim() === "entregado"),
    [withPayment],
  )

  return (
    <Card className="overflow-hidden">
      <UndeliveredPackagesDialog isOpen={dialog === "dex"} onClose={close} packages={undelivered} count={stats.noEntregados} />
      <AllPaymentsDialog isOpen={dialog === "payments"} onClose={close} packages={withPayment} totalAmount={stats.totalPaymentAmount} />
      <PaymentsToSettleDialog isOpen={dialog === "settle"} onClose={close} packages={toSettle} totalAmount={stats.totalAmountToSettle} />
      <ExpiringTodayDialog open={dialog === "today"} onOpenChange={(v) => setDialog(v ? "today" : "")} packages={expiringToday} />
      <No67Dialog open={dialog === "no67"} onOpenChange={(v) => setDialog(v ? "no67" : "")} data={no67} isLoading={isLoadingNo67} code={code} />

      {/* Encabezado de la selección */}
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3 border-b px-5 py-4">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
            <Icon className="h-[18px] w-[18px]" />
          </span>
          <h2 className="truncate text-base font-semibold tracking-tight">{title}</h2>
        </div>
        <dl className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
          {details.map((d) => (
            <div key={d.label} className="min-w-0">
              <dt className="text-[11px] text-muted-foreground">{d.label}</dt>
              <dd className="truncate font-medium">{d.value}</dd>
            </div>
          ))}
        </dl>
        <div className="ml-auto text-right">
          <p className="text-[11px] text-muted-foreground">Paquetes</p>
          <p className="text-2xl font-semibold leading-none tracking-tight tabular-nums">{stats.total}</p>
        </div>
      </div>

      <div className="space-y-4 p-5">
        <StatusBar stats={stats} />

        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          <Tile
            icon={Gauge}
            iconClass={efficiency.valueColor}
            label="Eficiencia"
            value={pct(stats.eficiencia)}
            valueClass={efficiency.valueColor}
            sub={<span className={cn("inline-flex rounded-full border px-1.5 py-px text-[11px] font-medium", efficiency.badgeClasses)}>{efficiency.text}</span>}
          />
          <Tile
            icon={CheckCircle2}
            iconClass="text-emerald-600"
            label="Entregados"
            value={stats.entregados}
            sub={`${pct(stats.porcentajeEntrega)} del total`}
          />
          <Tile
            icon={CircleX}
            iconClass="text-red-600"
            label="DEX"
            value={stats.noEntregados}
            valueClass={stats.noEntregados ? "text-red-600" : undefined}
            sub={`${pct(stats.tasaDex)} de intentos · no entregados`}
            onClick={stats.noEntregados ? () => setDialog("dex") : undefined}
          />
          <Tile
            icon={AlertCircle}
            iconClass="text-orange-600"
            label="Vencen hoy"
            value={expiringToday.length}
            valueClass={expiringToday.length ? "text-orange-600" : undefined}
            sub="Compromiso hoy, sin entregar"
            onClick={expiringToday.length ? () => setDialog("today") : undefined}
          />
          <Tile
            icon={ScanLine}
            iconClass="text-indigo-600"
            label={`Sin ${code}`}
            value={!canCheckNo67 ? "—" : isLoadingNo67 && !no67 ? "…" : (no67?.count ?? 0)}
            valueClass={no67?.count ? "text-indigo-600" : undefined}
            sub={canCheckNo67 ? `Pendientes sin escaneo ${code}` : "No aplica en historial"}
            onClick={canCheckNo67 && !isLoadingNo67 ? () => setDialog("no67") : undefined}
          />
          <Tile
            icon={Banknote}
            iconClass="text-blue-600"
            label="Cobros"
            value={money(stats.totalPaymentAmount)}
            sub={`${stats.packagesWithPayment} guías con cobro`}
            onClick={stats.packagesWithPayment ? () => setDialog("payments") : undefined}
          >
            <span
              role="button"
              tabIndex={0}
              onClick={(e) => { e.stopPropagation(); if (stats.packagesToSettle) setDialog("settle") }}
              onKeyDown={(e) => { if (e.key === "Enter") { e.stopPropagation(); if (stats.packagesToSettle) setDialog("settle") } }}
              className="mt-2 flex flex-col gap-0.5 border-t pt-2 text-xs hover:text-foreground"
            >
              <span className="text-muted-foreground">A liquidar a FedEx</span>
              <span className="font-semibold text-emerald-700 tabular-nums">{money(stats.totalAmountToSettle)} <span className="font-normal text-muted-foreground">({stats.packagesToSettle})</span></span>
            </span>
          </Tile>
        </div>
      </div>
    </Card>
  )
}
