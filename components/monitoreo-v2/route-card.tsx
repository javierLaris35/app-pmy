"use client";

import { cn } from "@/lib/utils";
import { CircleCheck, Flame, Info, MessageCircle, Phone, Timer, TriangleAlert, Truck } from "lucide-react";
import {
  SEVERITY_LABEL, alertText, dexBreakdown, dexShort, durLabel, hm, money, titleCase, vehicleLabel,
  type LivePackage, type LiveRoute, type RouteAlert, type RouteSeverity,
} from "@/lib/services/monitoring/live-v2";

const SEV_CLS: Record<RouteSeverity, string> = {
  crit: "bg-rose-600 text-rose-50", warn: "bg-amber-600 text-amber-50", normal: "bg-indigo-100 text-indigo-800", done: "bg-emerald-600 text-emerald-50",
};
/** Semáforo de la ruta: CRÍTICA / ATENCIÓN / EN CURSO / CERRADA. */
export function SeverityPill({ severity, className, children }: { severity: RouteSeverity; className?: string; children?: React.ReactNode }) {
  return <span className={cn("inline-flex items-center whitespace-nowrap rounded-full px-2 py-px text-[10px] font-extrabold tracking-wide", SEV_CLS[severity], className)}>{children ?? SEVERITY_LABEL[severity]}</span>;
}

const ALERT_CLS = { critical: "bg-rose-100 text-rose-800", warning: "bg-amber-100 text-amber-800", info: "bg-blue-100 text-blue-800" } as const;
const ALERT_ICON = { critical: Flame, warning: TriangleAlert, info: Info } as const;
export function AlertIcon({ a, className }: { a: RouteAlert; className?: string }) {
  const I = ALERT_ICON[a.severity];
  return <span className={cn("inline-grid h-4 w-4 shrink-0 place-items-center rounded", ALERT_CLS[a.severity], className)}><I className="h-3 w-3" /></span>;
}
/** Chips de las alertas (las 3 más graves + "+N"). */
export function AlertChips({ route, max = 3, className }: { route: LiveRoute; max?: number; className?: string }) {
  const list = route.alerts ?? [];
  if (!list.length) return null;
  return (
    <div className={cn("flex flex-wrap gap-1.5", className)}>
      {list.slice(0, max).map((a) => {
        const t = alertText(a, route.scanCode), I = ALERT_ICON[a.severity];
        return <span key={a.code} title={t.long} className={cn("inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-0.5 text-[11px] font-semibold", ALERT_CLS[a.severity])}><I className="h-3 w-3" />{t.short}</span>;
      })}
      {list.length > max && <span title={list.slice(max).map((a) => alertText(a, route.scanCode).long).join("\n")} className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">+{list.length - max}</span>}
    </div>
  );
}

/** Minutos desde la salida (o duración total si ya cerró). */
export function elapsedMinutes(r: LiveRoute, now: number): number | null {
  const start = Date.parse(r.startTime || r.createdAt);
  if (isNaN(start) || r.phase === "notstarted") return null;
  const end = r.routeClosedAt ? Date.parse(r.routeClosedAt) : now;
  return Math.max(0, Math.round((end - start) / 60_000));
}

/** Fase de la ruta (la ruta termina con su cierre, no con la última entrega). */
export function PhaseBadge({ route, className }: { route: LiveRoute; className?: string }) {
  const b = (cls: string, text: string) => <span className={cn("inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium", cls, className)}>{text}</span>;
  const r = route;
  if (r.phase === "closed") return b("bg-slate-800 text-white", `🔒 Cerrada ${hm(r.routeClosedAt)}`);
  if (r.phase === "notstarted") return b("bg-slate-100 text-slate-600", "Sin salir");
  if (r.phase === "atbase") return b("bg-amber-100 text-amber-800", `⚠ En bodega · sin cierre ${durLabel(r.minutesWithoutClosure ?? 0)}`);
  if (r.phase === "returning") return b("bg-amber-100 text-amber-800", "Regresando a bodega");
  const m = r.idleMinutes;
  if (!r.stops.some((s) => s.arrivalAt)) return b("bg-sky-100 text-sky-800", `En camino · ${durLabel(m)}`);
  if (m >= 40) return b("bg-red-100 text-red-800", `⚠ Sin actividad ${durLabel(m)}`);
  if (m >= 25) return b("bg-amber-100 text-amber-800", `Sin actividad ${durLabel(m)}`);
  return b("bg-green-100 text-green-800", "Activo");
}

export function ProgressBar({ route }: { route: LiveRoute }) {
  const t = route.totals, w = (n: number) => `${t.packages ? (n / t.packages) * 100 : 0}%`;
  return (
    <div className="flex h-2 overflow-hidden rounded-full bg-slate-200">
      <span className="bg-green-600" style={{ width: w(t.delivered) }} />
      <span className="bg-red-600" style={{ width: w(t.dex) }} />
    </div>
  );
}

export type DetailKind = "route" | "vehicle";

/** Qué DEX fueron: chips "DEX08 ×2" (el motivo completo al pasar el mouse, o `full`). */
export function DexChips({ packages, full, className }: { packages: Pick<LivePackage, "status" | "exceptionCode">[]; full?: boolean; className?: string }) {
  const list = dexBreakdown(packages);
  if (!list.length) return null;
  return (
    <div className={cn("flex flex-wrap gap-1", className)}>
      {list.map((d) => (
        <span key={d.label} title={d.label} className="whitespace-nowrap rounded bg-red-50 px-1.5 py-0.5 text-[10px] font-medium text-red-700 ring-1 ring-inset ring-red-200">
          {full ? d.label : dexShort(d.label)}{d.n > 1 ? ` ×${d.n}` : ""}
        </span>
      ))}
    </div>
  );
}

/** Botón de ícono pequeño (detalle / contacto) dentro de la tarjeta, sin seleccionar la ruta. */
function IconBtn({ title, onClick, active, className, children }: { title: string; onClick: () => void; active?: boolean; className?: string; children: React.ReactNode }) {
  return (
    <button type="button" title={title} aria-label={title}
      onClick={(e) => { e.stopPropagation(); onClick(); }}
      className={cn("grid h-7 w-7 place-items-center rounded-md text-muted-foreground transition hover:bg-muted hover:text-foreground", active && "bg-foreground text-white hover:bg-foreground hover:text-white", className)}>
      {children}
    </button>
  );
}

/** Chip con el código del vehículo (PMY-10…) en el color de la ruta. */
export function VehicleChip({ route, color, className }: { route: LiveRoute; color: string; className?: string }) {
  const label = vehicleLabel(route);
  if (!label) return null;
  return (
    <span className={cn("inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-bold text-white", className)} style={{ background: color }}>
      <Truck className="h-3 w-3" />{label}
    </span>
  );
}

/** Dato clave de la tarjeta (etiqueta pequeña + valor). */
function Stat({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <div className="min-w-0 rounded-lg bg-slate-50 px-2 py-1.5">
      <div className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">{label}</div>
      <div className={cn("truncate text-[13px] font-semibold tabular-nums", className)}>{children}</div>
    </div>
  );
}

export function RouteCard({ route, color, selected, onClick, detail, onDetail, onContactDriver, now }: {
  route: LiveRoute;
  /** Reloj para el cronómetro. */
  now: number;
  color: string;
  selected: boolean;
  onClick: () => void;
  /** Panel de detalle abierto para esta ruta (o null). */
  detail: DetailKind | null;
  onDetail: (kind: DetailKind) => void;
  onContactDriver: (channel: "call" | "whatsapp") => void;
}) {
  const t = route.totals;
  const hasPhone = route.drivers.some((d) => d.phone);
  const el = elapsedMinutes(route, now);
  const closed = route.phase === "closed";
  const pct = t.packages ? Math.round((t.delivered / t.packages) * 100) : 0;
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onClick}
      onKeyDown={(e) => { if (e.key === "Enter") onClick(); }}
      // Selección DENTRO de la caja (borde + sombra interior + barra lateral): un ring
      // exterior lo recorta el contenedor con scroll.
      className={cn("relative w-full cursor-pointer overflow-hidden rounded-xl border bg-white p-4 text-left shadow-sm transition hover:shadow-md", selected && "shadow-md")}
      style={selected ? { borderColor: color, boxShadow: `inset 0 0 0 1px ${color}`, background: `color-mix(in srgb, ${color} 5%, white)` } : undefined}
    >
      {selected && <span className="absolute inset-y-0 left-0 w-1" style={{ background: color }} />}

      {/* Encabezado: vehículo, ruta, chofer y accesos */}
      <div className="flex items-center gap-2">
        <VehicleChip route={route} color={color} />
        <span className="truncate text-[15px] font-semibold">{titleCase(route.routeNames) || "Sin ruta"}</span>
        <span className="ml-auto flex shrink-0 items-center">
          <IconBtn title="Datos de la ruta" active={detail === "route"} onClick={() => onDetail("route")}><Info className="h-4 w-4" /></IconBtn>
          <IconBtn title="Datos del vehículo" active={detail === "vehicle"} onClick={() => onDetail("vehicle")}><Truck className="h-4 w-4" /></IconBtn>
        </span>
      </div>
      <div className="mt-1 flex items-center gap-1.5 text-[13px] text-muted-foreground">
        <span className="truncate">{titleCase(route.driverNames) || "Sin chofer"}</span>
        {hasPhone && (
          <span className="ml-auto flex shrink-0 items-center">
            <IconBtn title="Llamar al chofer" onClick={() => onContactDriver("call")}><Phone className="h-3.5 w-3.5" /></IconBtn>
            <IconBtn title="WhatsApp al chofer" className="text-green-700" onClick={() => onContactDriver("whatsapp")}><MessageCircle className="h-3.5 w-3.5" /></IconBtn>
          </span>
        )}
      </div>

      {/* Semáforo + fase */}
      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        {route.severity && <SeverityPill severity={route.severity} className="px-2.5 py-0.5 text-[11px]" />}
        <PhaseBadge route={route} />
      </div>

      {/* Avance */}
      <div className="mt-3">
        <div className="mb-1.5 flex items-baseline justify-between text-xs tabular-nums">
          <span><b className="text-green-700">{t.delivered}</b> entregadas · <b className="text-red-700">{t.dex}</b> DEX · <b>{t.pending}</b> pendientes</span>
          <span className="text-sm font-bold">{pct}%</span>
        </div>
        <ProgressBar route={route} />
      </div>

      {/* Datos clave */}
      <div className="mt-3 grid grid-cols-3 gap-1.5">
        <Stat label={closed ? "Duración" : "En ruta"} className={cn("flex items-center gap-1 font-mono", route.severity === "crit" && "text-rose-700")}>
          {el == null ? "—" : <>{closed ? <CircleCheck className="h-3 w-3 shrink-0" /> : <Timer className="h-3 w-3 shrink-0" />}{durLabel(el)}</>}
        </Stat>
        <Stat label="Guías">{route.counts ? <>{route.counts.normal}{route.counts.f2 ? <span className="font-normal text-muted-foreground"> · {route.counts.f2} F2</span> : null}</> : t.packages}</Stat>
        <Stat label="En mano" className={route.cash?.count ? "text-teal-700" : "text-muted-foreground"}>
          <span title={route.cash?.count ? `De ${money(route.cash.total)} · ${money(route.cash.pending)} pendiente` : undefined}>{route.cash?.count ? money(route.cash.collected) : "—"}</span>
        </Stat>
      </div>

      {t.dex > 0 && <DexChips packages={route.stops.flatMap((s) => s.packages)} className="mt-3" />}
      <AlertChips route={route} className="mt-2.5" />

      {route.phase !== "closed" && route.closeEta && (
        <div className="mt-3 flex items-center justify-between border-t pt-2.5 text-xs text-muted-foreground">
          <span>Cierre estimado</span><b className="text-foreground">{hm(route.closeEta)}</b>
        </div>
      )}
    </div>
  );
}
