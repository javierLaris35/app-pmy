"use client";

import { cn } from "@/lib/utils";
import { STOP_COLOR, durLabel, hm, titleCase, vehicleLabel } from "@/lib/services/monitoring/live-v2";
import { axisTicks, laneModel } from "@/lib/services/monitoring/live-v2-geo";
import { PhaseBadge, SeverityPill, VehicleChip, elapsedMinutes } from "./route-card";
import type { RouteModel } from "./live-tower";

const H = 3_600_000;

/** Ventana del carril: 08:00–20:00 Hermosillo, ampliada si hay actividad fuera de ese rango. */
export function laneWindow(date: string, models: RouteModel[], now: number): [number, number] {
  const d0 = Date.parse(`${date}T08:00:00-07:00`), d1 = Date.parse(`${date}T20:00:00-07:00`);
  let lo = d0, hi = d1;
  for (const m of models) {
    const lm = laneModel(m.route, now);
    lo = Math.min(lo, lm.start);
    hi = Math.max(hi, ...(lm.dots.length ? [lm.dots[lm.dots.length - 1].at] : []), lm.closeAt ?? 0);
  }
  lo = Math.floor((lo + 7 * H) / H) * H - 7 * H; // redondeo a la hora (HMO)
  hi = Math.min(Math.ceil((hi + 7 * H) / H) * H - 7 * H, lo + 24 * H);
  return [lo, hi];
}

export function LanesDock({ models, date, now, selectedRouteId, selectedStopKey, onSelectRoute, onSelectStop }: {
  models: RouteModel[];
  date: string;
  now: number;
  selectedRouteId: string | null;
  selectedStopKey: string | null;
  onSelectRoute: (id: string) => void;
  onSelectStop: (routeId: string, stopKey: string) => void;
}) {
  if (!models.length) return <p className="p-6 text-center text-sm text-muted-foreground">No hay rutas para esta sucursal en la fecha seleccionada.</p>;
  const [t0, t1] = laneWindow(date, models, now);
  const X = (t: number) => Math.max(0, Math.min(100, ((t - t0) / (t1 - t0)) * 100));
  // Sin encimarse: una ruta sin cierre estira el eje varios días.
  const ticks = axisTicks(t0, t1);
  const dayLabel = (t: number) => new Date(t).toLocaleDateString("es-MX", { timeZone: "America/Hermosillo", day: "numeric", month: "short" });
  const showNow = now >= t0 && now <= t1;

  return (
    <div className="relative px-4 pt-2">
      <div className="grid grid-cols-[230px_1fr] gap-3 px-2 pb-1">
        <div className="text-[11px] text-muted-foreground">Ruta · chofer · fase</div>
        <div className="relative h-4 text-[10px] text-muted-foreground">
          {ticks.map(({ t, dayStart }) => {
            const x = X(t);
            return (
              <span key={t} className={cn("absolute whitespace-nowrap", x < 3 ? "" : x > 97 ? "-translate-x-full" : "-translate-x-1/2", dayStart && "font-semibold text-foreground")} style={{ left: `${x}%` }}>
                {dayStart ? dayLabel(t) : hm(t)}
              </span>
            );
          })}
        </div>
      </div>
      <div className="space-y-1">
        {models.map((m) => {
          const r = m.route, lm = laneModel(r, now), on = selectedRouteId === r.id;
          const visited = lm.dots.length;
          return (
            <div key={r.id} onClick={() => onSelectRoute(r.id)}
              className={cn("grid cursor-pointer grid-cols-[230px_1fr] items-center gap-3 rounded-lg px-2 py-1.5", on ? "bg-amber-50 ring-1 ring-amber-300" : "hover:bg-muted/50")}>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  {vehicleLabel(r) ? <VehicleChip route={r} color={m.color} className="px-1 py-0 text-[10px]" /> : <span className="h-2.5 w-2.5 rounded-full" style={{ background: m.color }} />}
                  <span className="truncate text-sm font-semibold">{titleCase(r.routeNames) || r.trackingNumber}</span>
                  <span className="ml-auto text-xs font-semibold tabular-nums">{visited}/{r.stops.length}</span>
                </div>
                <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                  <span className="truncate">{titleCase(r.driverNames)}</span>
                  {(() => { const m = elapsedMinutes(r, now); return m == null ? null : <span className="ml-auto shrink-0 font-mono text-[10px] font-semibold tabular-nums text-foreground" title={r.routeClosedAt ? "Duración total" : "Tiempo desde la salida"}>⏱ {durLabel(m)}</span>; })()}
                </div>
                <div className="mt-0.5 flex items-center gap-1">{r.severity && <SeverityPill severity={r.severity} />}<PhaseBadge route={r} /></div>
              </div>
              <div className="relative h-11 rounded-md bg-slate-100">
                <div className="absolute inset-y-3.5 rounded" style={{ left: `${X(lm.start)}%`, width: `${X(lm.end) - X(lm.start)}%`, background: `${m.color}22`, border: `1px solid ${m.color}66` }} />
                <div className="absolute -top-0.5 whitespace-nowrap text-[9px] text-muted-foreground" style={{ left: `${X(lm.start)}%` }}>Salida {hm(lm.start)}</div>
                {lm.gaps.filter(([a]) => a < t1).map(([a, b]) => (
                  <div key={a} className="lv2-gap absolute inset-y-1.5 overflow-hidden rounded" style={{ left: `${X(a)}%`, width: `${X(b) - X(a)}%` }} title={`Sin actividad ${durLabel((b - a) / 60000)}`}>
                    {X(b) - X(a) >= 2.5 && <span className="absolute -top-0.5 left-1 whitespace-nowrap text-[9px] font-semibold text-red-700">{durLabel((b - a) / 60000)}</span>}
                  </div>
                ))}
                {lm.noClose && (
                  <>
                    <div className="lv2-noclose absolute inset-y-1.5 rounded" style={{ left: `${X(lm.noClose[0])}%`, width: `${X(lm.noClose[1]) - X(lm.noClose[0])}%` }}>
                      <span className="absolute -top-0.5 left-1 whitespace-nowrap text-[9px] font-semibold text-amber-800">sin cierre {durLabel((lm.noClose[1] - lm.noClose[0]) / 60000)}</span>
                    </div>
                    <div className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded bg-green-700 px-1 text-[9px] font-semibold text-white" style={{ left: `${X(lm.noClose[0])}%` }}>✓ {hm(lm.noClose[0])}</div>
                  </>
                )}
                {lm.projection && (
                  <>
                    <div className="absolute top-1/2 border-t-2 border-dashed border-slate-400" style={{ left: `${X(lm.projection[0])}%`, width: `${X(lm.projection[1]) - X(lm.projection[0])}%` }} />
                    <div className="absolute -bottom-0.5 whitespace-nowrap rounded bg-slate-700 px-1 text-[9px] font-semibold text-white"
                      style={{ left: `min(calc(${X(lm.projection[1])}% - 40px), calc(100% - 96px))` }}>
                      🔒 Cierre est. {hm(lm.projection[1])}{lm.projection[1] > t1 ? " →" : ""}
                    </div>
                  </>
                )}
                {lm.closeAt && (
                  <div className="absolute bottom-0 top-0 w-0.5 bg-slate-800" style={{ left: `${X(lm.closeAt)}%` }}>
                    <span className="absolute -top-0.5 left-1 whitespace-nowrap rounded bg-slate-800 px-1 text-[9px] font-semibold text-white">🔒 Cierre {hm(lm.closeAt)}</span>
                  </div>
                )}
                {lm.dots.map((d) => (
                  <button key={d.stopKey} type="button" title={`#${d.seq} ${hm(d.at)} · ${d.label}${d.dex ? ` · ${d.dex}` : ""}`}
                    onClick={(e) => { e.stopPropagation(); onSelectStop(r.id, d.stopKey); }}
                    className={cn("absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow transition hover:scale-150", on && selectedStopKey === d.stopKey && "ring-2 ring-black")}
                    style={{ left: `${X(d.at)}%`, background: STOP_COLOR[d.state] }} />
                ))}
              </div>
            </div>
          );
        })}
      </div>
      {showNow && (
        <div className="pointer-events-none absolute bottom-0 left-4 right-4 top-6 grid grid-cols-[230px_1fr] gap-3 px-2">
          <div />
          <div className="relative">
            <div className="absolute bottom-0 top-0 w-0.5 bg-primary" style={{ left: `${X(now)}%` }}>
              <span className="absolute -top-4 -translate-x-1/2 whitespace-nowrap rounded bg-primary px-1 text-[9px] font-semibold text-white">AHORA {hm(now)}</span>
            </div>
          </div>
        </div>
      )}
      <style>{`.lv2-gap{background:repeating-linear-gradient(45deg,rgba(220,38,38,.2) 0 6px,rgba(220,38,38,.06) 6px 12px);border:1px dashed rgba(220,38,38,.6)}
        .lv2-noclose{background:repeating-linear-gradient(45deg,rgba(217,119,6,.25) 0 6px,rgba(217,119,6,.08) 6px 12px);border:1px dashed rgba(217,119,6,.8)}`}</style>
    </div>
  );
}
