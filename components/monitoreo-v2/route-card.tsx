"use client";

import { cn } from "@/lib/utils";
import { durLabel, hm, titleCase, type LiveRoute } from "@/lib/services/monitoring/live-v2";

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

export function RouteCard({ route, color, selected, onClick }: { route: LiveRoute; color: string; selected: boolean; onClick: () => void }) {
  const t = route.totals;
  return (
    <button
      type="button"
      onClick={onClick}
      // Selección DENTRO de la caja (borde + sombra interior + barra lateral): un ring
      // exterior lo recorta el contenedor con scroll.
      className={cn("relative w-full overflow-hidden rounded-xl border bg-white p-3 text-left shadow-sm transition hover:shadow-md", selected && "shadow-md")}
      style={selected ? { borderColor: color, boxShadow: `inset 0 0 0 1px ${color}`, background: `color-mix(in srgb, ${color} 5%, white)` } : undefined}
    >
      {selected && <span className="absolute inset-y-0 left-0 w-1" style={{ background: color }} />}
      <div className="flex items-center gap-2">
        <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: color }} />
        <span className="truncate text-sm font-semibold">{titleCase(route.routeNames) || "Sin ruta"}</span>
        <span className="ml-auto font-mono text-[10px] text-muted-foreground">{route.trackingNumber}</span>
      </div>
      <div className="mt-0.5 truncate text-xs text-muted-foreground">{titleCase(route.driverNames)}{route.vehiclePlate ? ` · ${route.vehiclePlate}` : ""}</div>
      <div className="mt-2"><ProgressBar route={route} /></div>
      <div className="mt-1.5 flex items-center justify-between text-[11px] tabular-nums">
        <span><b className="text-green-700">{t.delivered}</b> entreg. · <b className="text-red-700">{t.dex}</b> DEX · <b>{t.pending}</b> pend.</span>
        <span className="font-semibold">{t.packages ? Math.round((t.delivered / t.packages) * 100) : 0}%</span>
      </div>
      <div className="mt-2 flex items-center justify-between gap-2">
        <PhaseBadge route={route} />
        {route.phase !== "closed" && route.closeEta && (
          <span className="whitespace-nowrap text-[11px] text-muted-foreground">Cierre est. <b className="text-foreground">{hm(route.closeEta)}</b></span>
        )}
      </div>
    </button>
  );
}
