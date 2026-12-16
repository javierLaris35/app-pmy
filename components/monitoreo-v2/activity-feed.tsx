"use client";

import { cn } from "@/lib/utils";
import { DEX_STATUSES, hm, statusLabel, titleCase, type LiveEvent, type LiveRoute } from "@/lib/services/monitoring/live-v2";

/** Día calendario en Hermosillo (UTC-7 fijo) de un instante ISO. */
const dayOf = (iso: string) => new Date(Date.parse(iso) - 7 * 3_600_000).toISOString().slice(0, 10);
const dayLabel = (iso: string) => new Date(Date.parse(iso)).toLocaleDateString("es-MX", { timeZone: "America/Hermosillo", day: "2-digit", month: "short" });

export function ActivityFeed({ events, freshIds, routes, colorOf, onPick, date }: {
  /** Fecha del tablero (YYYY-MM-DD): los eventos de otro día muestran su fecha. */
  date: string;
  events: LiveEvent[];
  freshIds: Set<string>;
  routes: LiveRoute[];
  colorOf: (routeId: string) => string;
  onPick: (e: LiveEvent) => void;
}) {
  if (!events.length) return <p className="p-4 text-center text-xs text-muted-foreground">Aún sin entregas ni DEX hoy.</p>;
  const nameOf = new Map(routes.map((r) => [r.id, titleCase(r.routeNames || r.trackingNumber)]));
  return (
    <>
      <style>{`@keyframes lv2flash{0%{background:#fef9c3}100%{background:transparent}}.lv2-flash{animation:lv2flash 2.2s ease-out}`}</style>
      {events.map((e) => (
        <button
          key={e.id}
          type="button"
          onClick={() => onPick(e)}
          className={cn("flex w-full gap-2.5 border-b px-3 py-2 text-left text-xs hover:bg-muted/50", freshIds.has(e.id) && "lv2-flash")}
        >
          <span className="w-9 shrink-0 font-mono leading-tight text-muted-foreground">
            {hm(e.at)}
            {dayOf(e.at) !== date && <span className="block text-[9px]">{dayLabel(e.at)}</span>}
          </span>
          <span className={cn("mt-1 h-2 w-2 shrink-0 rounded-full", DEX_STATUSES.has(e.status) ? "bg-red-600" : "bg-green-600")} />
          <span className="min-w-0 flex-1">
            <span className="font-medium">{statusLabel(e.status)}</span>{" "}
            <span className="rounded px-1 text-[10px] text-white" style={{ background: colorOf(e.dispatchId) }}>{nameOf.get(e.dispatchId)}</span>
            <span className="block truncate text-muted-foreground">{e.trackingNumber}{e.isCharge ? " · F2" : ""} · {e.recipientName} · {e.recipientAddress}</span>
          </span>
        </button>
      ))}
    </>
  );
}
