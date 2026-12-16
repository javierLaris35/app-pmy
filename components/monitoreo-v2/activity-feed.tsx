"use client";

import { MessageCircle, Phone } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  DEX_STATUSES, dexLabel, hm, titleCase,
  type LiveContact, type LiveEvent, type LiveRoute,
} from "@/lib/services/monitoring/live-v2";

/** Día calendario en Hermosillo (UTC-7 fijo) de un instante ISO. */
const dayOf = (iso: string) => new Date(Date.parse(iso) - 7 * 3_600_000).toISOString().slice(0, 10);
const dayLabel = (iso: string) => new Date(Date.parse(iso)).toLocaleDateString("es-MX", { timeZone: "America/Hermosillo", day: "2-digit", month: "short" });

type Item = { kind: "event"; at: string; e: LiveEvent } | { kind: "contact"; at: string; c: LiveContact };

/** Entregas / DEX y los contactos registrados, intercalados por hora (lo más nuevo arriba). */
export function ActivityFeed({ events, contacts, freshIds, routes, colorOf, onPick, onPickContact, date }: {
  /** Fecha del tablero (YYYY-MM-DD): los eventos de otro día muestran su fecha. */
  date: string;
  events: LiveEvent[];
  contacts: LiveContact[];
  freshIds: Set<string>;
  routes: LiveRoute[];
  colorOf: (routeId: string) => string;
  onPick: (e: LiveEvent) => void;
  onPickContact: (c: LiveContact) => void;
}) {
  const items: Item[] = [
    ...events.map((e) => ({ kind: "event" as const, at: e.at, e })),
    ...contacts.map((c) => ({ kind: "contact" as const, at: c.at, c })),
  ].sort((a, b) => b.at.localeCompare(a.at));
  if (!items.length) return <p className="p-4 text-center text-xs text-muted-foreground">Aún sin entregas ni DEX hoy.</p>;
  const nameOf = new Map(routes.map((r) => [r.id, titleCase(r.routeNames || r.trackingNumber)]));
  const when = (at: string) => (
    <span className="w-9 shrink-0 font-mono leading-tight text-muted-foreground">
      {hm(at)}
      {dayOf(at) !== date && <span className="block text-[9px]">{dayLabel(at)}</span>}
    </span>
  );
  const tag = (id: string) => <span className="rounded px-1 text-[10px] text-white" style={{ background: colorOf(id) }}>{nameOf.get(id)}</span>;
  return (
    <>
      <style>{`@keyframes lv2flash{0%{background:#fef9c3}100%{background:transparent}}.lv2-flash{animation:lv2flash 2.2s ease-out}`}</style>
      {items.map((it) => it.kind === "event" ? (
        <button key={it.e.id} type="button" onClick={() => onPick(it.e)}
          className={cn("flex w-full gap-2.5 border-b px-3 py-2 text-left text-xs hover:bg-muted/50", freshIds.has(it.e.id) && "lv2-flash")}>
          {when(it.at)}
          <span className={cn("mt-1 h-2 w-2 shrink-0 rounded-full", DEX_STATUSES.has(it.e.status) ? "bg-red-600" : "bg-green-600")} />
          <span className="min-w-0 flex-1">
            <span className="font-medium">{dexLabel(it.e.status, it.e.exceptionCode)}</span>{" "}{tag(it.e.dispatchId)}
            <span className="block truncate text-muted-foreground">{it.e.trackingNumber}{it.e.isCharge ? " · F2" : ""} · {it.e.recipientName} · {it.e.recipientAddress}</span>
          </span>
        </button>
      ) : (
        <button key={it.c.id} type="button" onClick={() => onPickContact(it.c)}
          className="flex w-full gap-2.5 border-b bg-sky-50/50 px-3 py-2 text-left text-xs hover:bg-muted/50">
          {when(it.at)}
          {it.c.channel === "whatsapp" ? <MessageCircle className="mt-0.5 h-3 w-3 shrink-0 text-green-700" /> : <Phone className="mt-0.5 h-3 w-3 shrink-0 text-sky-700" />}
          <span className="min-w-0 flex-1">
            <span className="font-medium">{it.c.channel === "whatsapp" ? "WhatsApp" : "Llamada"} a {it.c.targetType === "driver" ? "chofer" : "cliente"}</span>{" "}{tag(it.c.dispatchId)}
            <span className="block truncate text-muted-foreground">
              {titleCase(it.c.targetName)}{it.c.trackingNumber ? ` · ${it.c.trackingNumber}` : ""}{it.c.createdByName ? ` · por ${titleCase(it.c.createdByName)}` : ""}
            </span>
          </span>
        </button>
      ))}
    </>
  );
}
