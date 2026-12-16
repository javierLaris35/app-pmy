"use client";

import Link from "next/link";
import { ExternalLink, Lock, MessageCircle, Phone, Route as RouteIcon, Truck, Wrench, X } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  alertText, daysUntil, durLabel, hm, money, prettyPhone, titleCase, vehicleLabel,
  type LiveContact, type LiveRoute,
} from "@/lib/services/monitoring/live-v2";
import { AlertIcon, DexChips, PhaseBadge, SeverityPill, elapsedMinutes, type DetailKind } from "./route-card";

const dmy = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleDateString("es-MX", { timeZone: "America/Hermosillo", day: "2-digit", month: "2-digit", year: "numeric" }) : "—";

/** Vigencia de una fecha (mantenimiento, póliza, licencia). */
function ExpiryBadge({ iso }: { iso: string | null | undefined }) {
  const d = daysUntil(iso);
  if (d == null) return null;
  const [cls, text] = d < 0 ? ["bg-red-100 text-red-800", `Vencido hace ${-d} días`]
    : d <= 45 ? ["bg-amber-100 text-amber-800", d === 0 ? "Vence hoy" : `Vence en ${d} días`]
    : ["bg-green-100 text-green-800", "Vigente"];
  return <span className={cn("mt-0.5 inline-block rounded-full px-2 py-0.5 text-[11px] font-medium", cls)}>{text}</span>;
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 py-1">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-right font-medium">{children}</span>
    </div>
  );
}

const fmt = (n: number | null | undefined, unit = "") => (n == null ? "—" : `${n.toLocaleString("es-MX")}${unit}`);

/**
 * Panel de detalle a un lado de las tarjetas: datos de la ruta (salida, chofer,
 * avance, cierre, contactos) o del vehículo (placas, odómetro, mantenimiento, póliza).
 */
export function DetailPanel({ route, color, kind, contacts, onClose, onContactDriver }: {
  route: LiveRoute;
  color: string;
  kind: DetailKind;
  contacts: LiveContact[];
  onClose: () => void;
  onContactDriver: (channel: "call" | "whatsapp") => void;
}) {
  const v = route.vehicle;
  const head = (icon: React.ReactNode, title: React.ReactNode, sub: React.ReactNode) => (
    <div className="flex items-start gap-2 border-b px-4 py-3">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-white" style={{ background: color }}>{icon}</span>
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-semibold">{title}</div>
        <div className="truncate text-xs text-muted-foreground">{sub}</div>
      </div>
      <button type="button" onClick={onClose} aria-label="Cerrar" className="grid h-7 w-7 place-items-center rounded-md text-muted-foreground hover:bg-muted"><X className="h-4 w-4" /></button>
    </div>
  );
  const footBtn = "flex h-8 flex-1 items-center justify-center gap-1.5 rounded-md border text-xs hover:bg-muted";

  if (kind === "vehicle") {
    const kmToMaint = v && v.lastMaintenanceKms != null && v.maintenanceIntervalKms && v.kms != null
      ? v.lastMaintenanceKms + v.maintenanceIntervalKms - v.kms : null;
    return (
      <div className="overflow-hidden rounded-xl border bg-white shadow-xl animate-in fade-in slide-in-from-left-2 duration-150">
        {head(<Truck className="h-4 w-4" />,
          v ? [vehicleLabel(route), v.name].filter(Boolean).join(" · ") : "Sin vehículo asignado",
          v ? [titleCase(v.brand), titleCase(v.model), titleCase(v.type)].filter(Boolean).join(" · ") : `Salida ${route.trackingNumber}`)}
        {v ? (
          <>
            <div className="px-4 py-2 text-xs">
              <Row label="Placas"><span className="font-mono">{v.plate || "—"}</span></Row>
              <Row label="Estatus"><span className="rounded-full bg-muted px-2 py-0.5 text-[11px]">{titleCase(v.status) || "—"}</span></Row>
              <Row label="Capacidad">{fmt(v.capacity, " kg")}</Row>
              <Row label="Odómetro">{fmt(v.kms, " km")}</Row>
              <div className="my-1 border-t" />
              <Row label="Próximo mantenimiento"><div>{dmy(v.nextMaintenanceDate)}</div><ExpiryBadge iso={v.nextMaintenanceDate} /></Row>
              <Row label="Mantenimiento por km">
                {kmToMaint == null ? <span className="font-normal text-muted-foreground">Sin registro del último servicio</span>
                  : kmToMaint < 0 ? <span className="text-red-700">Pasado por {fmt(-kmToMaint, " km")}</span> : `${fmt(kmToMaint, " km")} restantes`}
              </Row>
              <Row label="Póliza de seguro"><div>{dmy(v.policyExpirationDate)}</div><ExpiryBadge iso={v.policyExpirationDate} /></Row>
              <div className="my-1 border-t" />
              <Row label="En ruta hoy">{titleCase(route.routeNames)} · {titleCase(route.driverNames)}</Row>
            </div>
            <div className="flex gap-2 border-t px-4 py-2.5">
              <Link href="/administracion/vehiculos" className={footBtn}><ExternalLink className="h-3.5 w-3.5" />Abrir en Vehículos</Link>
              <Link href="/programacion-mtto" className={footBtn}><Wrench className="h-3.5 w-3.5" />Mantenimiento</Link>
            </div>
          </>
        ) : <p className="px-4 py-6 text-center text-xs text-muted-foreground">Esta salida no tiene vehículo asignado.</p>}
      </div>
    );
  }

  const t = route.totals;
  const visited = route.stops.filter((s) => s.arrivalAt).length;
  const needsClosure = route.phase === "atbase" || route.phase === "returning";
  const mine = contacts.filter((c) => c.dispatchId === route.id);
  const hasPhone = route.drivers.some((d) => d.phone);
  return (
    <div className="overflow-hidden rounded-xl border bg-white shadow-xl animate-in fade-in slide-in-from-left-2 duration-150">
      {head(<RouteIcon className="h-4 w-4" />,
        <>{titleCase(route.routeNames) || "Sin ruta"}{route.routeCodes.length > 0 && <span className="font-normal text-muted-foreground"> · ruta {route.routeCodes.join(", ")}</span>}</>,
        [`Salida ${route.trackingNumber}`, vehicleLabel(route)].filter(Boolean).join(" · "))}
      {route.alerts?.length > 0 && (
        <div className="border-b bg-slate-50/60 px-4 py-2">
          <div className="mb-1 flex items-center gap-2 text-[11px] font-semibold text-muted-foreground">Alertas <SeverityPill severity={route.severity} /></div>
          {route.alerts.map((a) => (
            <div key={a.code} className="flex items-start gap-1.5 py-0.5 text-[11px]"><AlertIcon a={a} className="mt-px" /><span>{alertText(a, route.scanCode).long}</span></div>
          ))}
        </div>
      )}
      <div className="max-h-[52vh] overflow-y-auto px-4 py-2 text-xs">
        {route.drivers.length ? route.drivers.map((d) => (
          <div key={d.id}>
            <Row label="Chofer">{titleCase(d.name)}</Row>
            <Row label="Teléfono"><span className="font-mono">{d.phone ? prettyPhone(d.phone) : "—"}</span></Row>
            <Row label="Licencia"><div>{dmy(d.licenseExpiration)}</div><ExpiryBadge iso={d.licenseExpiration} /></Row>
          </div>
        )) : <Row label="Chofer">Sin chofer asignado</Row>}
        <div className="my-1 border-t" />
        <Row label="Salida creada">{hm(route.createdAt)}{route.createdByName ? ` · ${titleCase(route.createdByName)}` : ""}</Row>
        <Row label={route.routeClosedAt ? "Duración (salida → cierre)" : "Tiempo en ruta"}>{(() => { const m = elapsedMinutes(route, Date.now()); return m == null ? "—" : <span className="font-mono">{durLabel(m)}</span>; })()}</Row>
        <Row label="Paradas">{visited} de {route.stops.length} visitadas</Row>
        <Row label="Guías">
          {t.packages} · <span className="text-green-700">{t.delivered} entreg.</span> · <span className="text-red-700">{t.dex} DEX</span> · {t.pending} pend.
        </Row>
        {t.dex > 0 && <Row label="DEX"><DexChips packages={route.stops.flatMap((s) => s.packages)} full className="justify-end" /></Row>}
        {route.risk && (
          <Row label="Riesgo de Local Delay">
            <span className="text-red-700">{route.risk.overdue} vencidas</span> · <span className="text-amber-700">{route.risk.dueSoon} por vencer</span> · {route.risk.dueToday} vencen hoy
            {route.risk.backlog > 0 && <div className="text-[10px] font-normal text-muted-foreground">+ {route.risk.backlog} de rezago (días anteriores)</div>}
          </Row>
        )}
        {route.cash && (
          <Row label="Cobros">
            {route.cash.count ? <><span className="text-teal-700">{money(route.cash.collected)} en mano</span><div className="text-[10px] font-normal text-muted-foreground">de {money(route.cash.total)} ({route.cash.count} guía{route.cash.count > 1 ? "s" : ""}) · {money(route.cash.pending)} pendiente</div></> : "Sin cobros"}
          </Row>
        )}
        {route.counts && (
          <Row label="Tipo de guías">{route.counts.normal} normales · {route.counts.f2} F2<div className="text-[10px] font-normal text-muted-foreground">{route.counts.fedex} FedEx · {route.counts.dhl} DHL</div></Row>
        )}
        {route.scanApplies && (
          <Row label={`Escaneo ${route.scanCode ?? ""} de hoy`}>{route.noScan ? <span className="text-amber-700">{route.noScan} FedEx pendientes sin escaneo</span> : <span className="text-green-700">Todas con escaneo</span>}</Row>
        )}
        <Row label="Ritmo">{route.paceCompletedPerHour ? `${route.paceCompletedPerHour} paradas/h` : "—"}</Row>
        {route.gaps && <>
          <Row label="Promedio entre paradas">{route.gaps.avgMinutes != null ? durLabel(route.gaps.avgMinutes) : "—"}</Row>
          <Row label="Hueco más largo">
            {route.gaps.longest ? <><span className={route.gaps.longest.minutes >= 30 ? "text-red-700" : ""}>{durLabel(route.gaps.longest.minutes)}</span><div className="text-[10px] font-normal text-muted-foreground">{titleCase(route.gaps.longest.from) || "—"} → {titleCase(route.gaps.longest.to) || "—"}</div></> : "—"}
          </Row>
        </>}
        <Row label="Último escaneo">{hm(route.lastActivityAt) || "—"}</Row>
        <Row label="Fase"><PhaseBadge route={route} /></Row>
        <Row label="Cierre">{route.routeClosedAt ? hm(route.routeClosedAt) : route.closeEta ? `Estimado ${hm(route.closeEta)}` : "—"}</Row>
        {mine.length > 0 && (
          <>
            <div className="my-1 border-t" />
            <div className="py-1 text-muted-foreground">Contactos de hoy ({mine.length})</div>
            {mine.slice(0, 5).map((c) => (
              <div key={c.id} className="flex items-center gap-2 py-0.5">
                <span className="w-9 font-mono text-muted-foreground">{hm(c.at)}</span>
                {c.channel === "whatsapp" ? <MessageCircle className="h-3 w-3 text-green-700" /> : <Phone className="h-3 w-3" />}
                <span className="min-w-0 flex-1 truncate">{c.targetType === "driver" ? "Chofer" : titleCase(c.targetName)}</span>
                <span className="truncate text-muted-foreground">{titleCase(c.createdByName)}</span>
              </div>
            ))}
          </>
        )}
      </div>
      <div className="flex gap-2 border-t px-4 py-2.5">
        {hasPhone && <button type="button" onClick={() => onContactDriver("call")} className={footBtn}><Phone className="h-3.5 w-3.5" />Llamar</button>}
        {hasPhone && (
          <button type="button" onClick={() => onContactDriver("whatsapp")} className="flex h-8 flex-1 items-center justify-center gap-1.5 rounded-md bg-green-600 text-xs text-white hover:bg-green-700">
            <MessageCircle className="h-3.5 w-3.5" />WhatsApp
          </button>
        )}
        {needsClosure ? (
          <Link href={`/operaciones/salidas-a-ruta/cierre?salida=${route.id}`} className="flex h-8 items-center justify-center gap-1.5 rounded-md bg-amber-500 px-2 text-xs font-medium text-white hover:bg-amber-600" title="Hacer el cierre de esta ruta">
            <Lock className="h-3.5 w-3.5" />Ir al cierre
          </Link>
        ) : (
          <Link href="/operaciones/salidas-a-ruta" className="grid h-8 w-8 place-items-center rounded-md border hover:bg-muted" title="Abrir Salidas a ruta"><ExternalLink className="h-3.5 w-3.5" /></Link>
        )}
      </div>
    </div>
  );
}
