"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { Activity, ChevronDown, ChevronsDown, ChevronsUp, Download, FileSpreadsheet, FileText, Flame, GanttChart, List, Radar, RefreshCw, ScanLine, Search, Wallet } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { exportBoardExcel, exportBoardPdf } from "@/lib/services/monitoring/live-v2-export";
import { OperationHeader } from "@/components/shared/operation-header";
import { SucursalSelector } from "@/components/sucursal-selector";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { PmyLoader, PmySpinner } from "@/components/ui/pmy-loader";
import { cn } from "@/lib/utils";
import { toast } from "@/lib/toast";
import { useAuthStore } from "@/store/auth.store";
import {
  ROUTE_COLORS, hm, dexLabel, titleCase, DEX_STATUSES, SEVERITY_LABEL, SEVERITY_RANK, money, todayHmo,
  maxPriorityCount, type LiveRoute, type LiveStop,
} from "@/lib/services/monitoring/live-v2";
import {
  estimateDriver, nextProbableStop, stopLL, visitedInOrder, type DriverEstimate, type LL,
} from "@/lib/services/monitoring/live-v2-geo";
import { useLiveBoard } from "./use-live-board";
import { useRoadLegs, type RouteRoads } from "./use-road-legs";
import { RouteCard } from "./route-card";
import { ActivityFeed } from "./activity-feed";
import { LanesDock } from "./lanes-dock";
import { StopsTable } from "./stops-table";
import { DetailPanel } from "./detail-panel";
import { ContactDialog, type ContactTarget } from "./contact-dialog";
import { DexChips, SeverityPill, type DetailKind } from "./route-card";
import type { StopsTab } from "./stops-table";

const LiveMap = dynamic(() => import("./live-map").then((m) => m.LiveMap), { ssr: false });

export interface RouteModel {
  route: LiveRoute;
  color: string;
  roads: RouteRoads;
  next: LiveStop | null;
  est: DriverEstimate;
}

const DOCK_MIN = 46, DOCK_DEFAULT = 300;

/**
 * Monitoreo en vivo: torre de control (mapa) + carriles (dock inferior).
 * Pantalla NUEVA — no reemplaza Monitoreo de Rutas ni el monitoreo de operaciones.
 */
/** Mensajes del loader institucional mientras llega el tablero. */
const LIVE_LOADER_MESSAGES = ["Consultando las salidas a ruta", "Leyendo los escaneos de paquetes", "Calculando avance y ritmo", "Preparando el mapa"] as const;

export function LiveTower() {
  const user = useAuthStore((s) => s.user);
  const [subsidiaryId, setSubsidiaryId] = useState<string>("");
  const [date, setDate] = useState<string>(todayHmo());
  useEffect(() => { if (!subsidiaryId && user?.subsidiary?.id) setSubsidiaryId(user.subsidiary.id); }, [user, subsidiaryId]);

  const { board, loading, offline, events, contacts, addContact, freshIds, error, isValidating, refresh, hmLoaded } = useLiveBoard(subsidiaryId, date);

  // Panel de detalle (ruta / vehículo) y contacto (chofer / cliente).
  const [detail, setDetail] = useState<{ routeId: string; kind: DetailKind } | null>(null);
  const [contact, setContact] = useState<ContactTarget | null>(null);
  useEffect(() => { setDetail(null); setContact(null); }, [subsidiaryId, date]);
  const routeById = (id: string) => board?.routes.find((r) => r.id === id);
  const contactDriver = (routeId: string, prio?: LiveStop) => { const r = routeById(routeId); if (r) setContact({ type: "driver", route: r, prio }); };
  const contactStop = (routeId: string, stopKey: string) => {
    const r = routeById(routeId), st = r?.stops.find((x) => x.stopKey === stopKey);
    if (r && st) setContact({ type: "customer", route: r, stop: st });
  };
  const roads = useRoadLegs(board);

  // Reloj para mover la posición estimada entre refrescos.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 15_000); return () => clearInterval(id); }, []);

  const base: LL | null = board?.subsidiary.lat != null && board?.subsidiary.lng != null ? [board.subsidiary.lat, board.subsidiary.lng] : null;
  const models: RouteModel[] = useMemo(() => (board?.routes ?? []).map((route, i) => {
    const color = ROUTE_COLORS[i % ROUTE_COLORS.length];
    const r = roads.get(route.id) ?? { path: [], next: null, ret: null, roads: false };
    const vis = visitedInOrder(route).filter((s) => stopLL(s));
    const last = vis[vis.length - 1];
    const lastPoint = last ? stopLL(last) : base;
    const next = nextProbableStop(route, lastPoint);
    const est = estimateDriver({
      phase: route.phase, now, startMs: Date.parse(route.startTime || route.createdAt), base, lastPoint,
      lastArrivalMs: last?.arrivalAt ? Date.parse(last.arrivalAt) : null, nextLeg: r.next, returnLeg: r.ret,
    });
    return { route, color, roads: r, next, est };
  }), [board, roads, now]); // eslint-disable-line react-hooks/exhaustive-deps
  const colorOf = (id: string) => models.find((m) => m.route.id === id)?.color ?? "#64748b";

  // Selección
  const [selRoute, setSelRoute] = useState<string | null>(null);
  const [selStop, setSelStop] = useState<string | null>(null);
  const [focus, setFocus] = useState<{ routeId: string; stopKey: string; n: number } | null>(null);
  const [fit, setFit] = useState<{ routeId: string; n: number } | null>(null);
  useEffect(() => { if (models.length && (!selRoute || !models.some((m) => m.route.id === selRoute))) setSelRoute(models[0].route.id); }, [models, selRoute]);
  useEffect(() => { setSelRoute(null); setSelStop(null); }, [subsidiaryId, date]);
  const selectRoute = (id: string) => { setSelRoute(id); setSelStop(null); setFit((f) => ({ routeId: id, n: (f?.n ?? 0) + 1 })); };
  const selectStop = (routeId: string, stopKey: string, fly = true) => {
    setSelRoute(routeId); setSelStop(stopKey);
    if (fly) setFocus((f) => ({ routeId, stopKey, n: (f?.n ?? 0) + 1 }));
  };
  const selModel = models.find((m) => m.route.id === selRoute) ?? null;

  // Alto disponible: del borde superior del contenedor al fondo de la ventana (el
  // encabezado cambia de alto cuando los filtros bajan a una segunda línea).
  const wrapRef = useRef<HTMLDivElement>(null);
  const [wrapH, setWrapH] = useState<number | null>(null);
  useEffect(() => {
    const measure = () => {
      const el = wrapRef.current;
      if (!el) return;
      const scroller = el.closest(".overflow-auto");
      setWrapH(Math.max(560, Math.floor(window.innerHeight - el.getBoundingClientRect().top - (scroller?.scrollTop ?? 0))));
    };
    measure();
    const ro = new ResizeObserver(measure);
    const hdr = document.querySelector("header");
    if (hdr) ro.observe(hdr);
    window.addEventListener("resize", measure);
    return () => { ro.disconnect(); window.removeEventListener("resize", measure); };
  }, []);

  // Dock
  const [dock, setDock] = useState<"lanes" | "stops">("lanes");
  const [dockH, setDockH] = useState(DOCK_DEFAULT);
  const dragRef = useRef<{ y: number; h: number } | null>(null);
  useEffect(() => {
    const mv = (e: MouseEvent) => { if (dragRef.current) setDockH(Math.max(DOCK_MIN, Math.min(window.innerHeight - 260, dragRef.current.h + dragRef.current.y - e.clientY))); };
    const up = () => { dragRef.current = null; };
    window.addEventListener("mousemove", mv); window.addEventListener("mouseup", up);
    return () => { window.removeEventListener("mousemove", mv); window.removeEventListener("mouseup", up); };
  }, []);

  // Orden de tarjetas: por urgencia (semáforo) o por hora de salida.
  const [sortBy, setSortBy] = useState<"sev" | "dep">("sev");
  const [onlyPrio, setOnlyPrio] = useState(false);
  useEffect(() => { setOnlyPrio(false); }, [subsidiaryId, date]);
  // El filtro no aplica si ya no quedan rutas con prioridad máxima.
  const prioModels = useMemo(() => models.filter((m) => maxPriorityCount(m.route) > 0), [models]);
  const shown = onlyPrio && prioModels.length ? prioModels : models;
  const cards = useMemo(() => sortBy === "dep" ? shown : shown.slice().sort((a, b) =>
    Number(maxPriorityCount(b.route) > 0) - Number(maxPriorityCount(a.route) > 0) || SEVERITY_RANK[a.route.severity ?? "normal"] - SEVERITY_RANK[b.route.severity ?? "normal"] || (b.route.alerts?.length ?? 0) - (a.route.alerts?.length ?? 0)), [shown, sortBy]);
  const togglePrio = () => {
    if (onlyPrio) { setOnlyPrio(false); return; }
    setOnlyPrio(true);
    if (!prioModels.some((m) => m.route.id === selRoute)) selectRoute(prioModels[0].route.id);
    setDock("stops"); if (dockH < 120) setDockH(DOCK_DEFAULT);
    setStopsJump((j) => ({ tab: "max", n: (j?.n ?? 0) + 1 }));
  };
  // Saltar a una pestaña de la tabla de paradas desde el resumen.
  const [stopsJump, setStopsJump] = useState<{ tab: StopsTab; n: number } | null>(null);
  const jumpTo = (tab: StopsTab) => {
    if (!selRoute) { const first = cards.find((m) => tab === "risk" ? (m.route.risk?.overdue || m.route.risk?.dueSoon) : m.route.noScan) ?? cards[0]; if (first) setSelRoute(first.route.id); }
    setDock("stops"); if (dockH < 120) setDockH(DOCK_DEFAULT);
    setStopsJump((j) => ({ tab, n: (j?.n ?? 0) + 1 }));
  };

  // Totales
  const t = useMemo(() => {
    const x = { packages: 0, delivered: 0, dex: 0, closed: 0, noClose: 0, idle: 0, overdue: 0, dueSoon: 0, dueToday: 0, backlog: 0, cash: 0, cashTotal: 0, noScan: 0, scanApplies: false, scanCode: null as string | null,
      sev: { crit: 0, warn: 0, normal: 0, done: 0 } };
    for (const { route: r } of models) {
      if (r.risk) { x.overdue += r.risk.overdue; x.dueSoon += r.risk.dueSoon; x.dueToday += r.risk.dueToday; x.backlog += r.risk.backlog; }
      if (r.cash) { x.cash += r.cash.collected; x.cashTotal += r.cash.total; }
      if (r.scanApplies) { x.scanApplies = true; x.noScan += r.noScan; x.scanCode = x.scanCode ?? r.scanCode; }
      if (r.severity) x.sev[r.severity]++;
      x.packages += r.totals.packages; x.delivered += r.totals.delivered; x.dex += r.totals.dex;
      if (r.phase === "closed") x.closed++;
      if (r.phase === "atbase" || r.phase === "returning") x.noClose++;
      if (r.phase === "route" && r.stops.some((s) => s.arrivalAt) && r.idleMinutes >= 30) x.idle++;
    }
    return x;
  }, [models]);

  // Búsqueda (guía, destinatario o dirección)
  const [q, setQ] = useState("");
  const qRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const tag = (document.activeElement?.tagName || "").toLowerCase();
      if (e.key === "/" && tag !== "input" && tag !== "textarea") { e.preventDefault(); qRef.current?.focus(); }
      if (e.key === "Escape") { setQ(""); qRef.current?.blur(); }
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, []);
  const hits = useMemo(() => {
    const v = q.trim().toLowerCase();
    if (v.length < 3) return [];
    const out: { routeId: string; stop: LiveStop; tn: string; status: string; code: string | null }[] = [];
    for (const { route } of models) for (const s of route.stops) for (const p of s.packages) {
      if (p.trackingNumber.includes(v) || (s.recipientName || "").toLowerCase().includes(v) || (s.recipientAddress || "").toLowerCase().includes(v)) out.push({ routeId: route.id, stop: s, tn: p.trackingNumber, status: p.status, code: p.exceptionCode ?? null });
      if (out.length >= 8) return out;
    }
    return out;
  }, [q, models]);
  const pick = (routeId: string, stopKey: string) => { setQ(""); setDock("stops"); if (dockH < 120) setDockH(DOCK_DEFAULT); selectStop(routeId, stopKey); };

  const searchBox = (
    <div className="relative">
      <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
      <Input ref={qRef} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar guía o destinatario…" className="h-9 w-64 pl-8 pr-8" />
      <kbd className="absolute right-2 top-2 rounded border bg-muted px-1 text-[10px] text-muted-foreground">/</kbd>
      {q.trim().length >= 3 && (
        <div className="absolute left-0 right-0 top-10 z-[1200] overflow-hidden rounded-md border bg-white shadow-lg">
          {hits.length ? hits.map((h) => (
            <button key={h.tn} type="button" onClick={() => pick(h.routeId, h.stop.stopKey)} className="flex w-full items-center gap-2 border-b px-3 py-2 text-left text-xs hover:bg-muted">
              <span className="font-mono">{h.tn}</span>
              <span className="min-w-0 flex-1 truncate text-muted-foreground">{titleCase(h.stop.recipientName)} · {titleCase(models.find((m) => m.route.id === h.routeId)?.route.routeNames)}</span>
              <span className={cn("whitespace-nowrap rounded-full px-1.5 text-[10px]", h.status.startsWith("entregado") ? "bg-green-100 text-green-800" : DEX_STATUSES.has(h.status) ? "bg-red-100 text-red-800" : "bg-slate-100")}>{dexLabel(h.status, h.code)}</span>
            </button>
          )) : <p className="p-3 text-xs text-muted-foreground">Sin coincidencias</p>}
        </div>
      )}
    </div>
  );

  const filters = (
    <>
      {searchBox}
      <div className="w-44">
        <SucursalSelector value={subsidiaryId} returnObject={false}
          onValueChange={(v) => setSubsidiaryId(typeof v === "string" ? v : Array.isArray(v) ? (v[0] as any)?.id ?? "" : (v as any)?.id ?? "")} />
      </div>
      <Input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} className="h-9 w-[150px]" />
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" className="h-9 gap-1.5 px-3" disabled={!board?.routes.length}><Download className="h-4 w-4" />Exportar<ChevronDown className="h-3.5 w-3.5 text-muted-foreground" /></Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="z-[1300] w-72">
          <DropdownMenuLabel className="text-[11px] font-medium text-muted-foreground">Tablero completo · todas las rutas del día</DropdownMenuLabel>
          <DropdownMenuItem onClick={() => board && exportBoardExcel(board).catch(() => toast.error("No se pudo generar el Excel"))} className="items-start gap-2">
            <FileSpreadsheet className="mt-0.5 h-4 w-4 text-emerald-600" /><span><span className="font-medium">Excel (.xlsx)</span><span className="block text-[11px] text-muted-foreground">Una fila por ruta + hoja con todas las guías</span></span>
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => board && exportBoardPdf(board)} className="items-start gap-2">
            <FileText className="mt-0.5 h-4 w-4 text-rose-600" /><span><span className="font-medium">PDF</span><span className="block text-[11px] text-muted-foreground">Resumen para gerencia, listo para imprimir</span></span>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <Button variant="outline" size="icon" className="h-9 w-9" onClick={refresh} disabled={isValidating} title="Actualizar ahora">
        {isValidating ? <PmySpinner className="h-4 w-4" /> : <RefreshCw className="h-4 w-4" />}
      </Button>
      {offline || (error && !board) ? (
        <div className="flex h-9 items-center gap-2 rounded-md border border-red-200 bg-red-50 px-3 text-xs text-red-800" title="No hay respuesta del servidor; se reintenta solo">
          <span className="h-2 w-2 rounded-full bg-red-600" />
          <span className="font-semibold">SIN CONEXIÓN</span><span className="text-red-700">reintentando…</span>
        </div>
      ) : loading ? (
        <div className="flex h-9 items-center gap-2 rounded-md border bg-muted/40 px-3 text-xs text-muted-foreground">
          <PmySpinner className="h-3.5 w-3.5 text-primary" /><span className="font-semibold">CARGANDO</span>
        </div>
      ) : (
        <div className="flex h-9 items-center gap-2 rounded-md border border-green-200 bg-green-50 px-3 text-xs text-green-800">
          <span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-500 opacity-75" /><span className="relative inline-flex h-2 w-2 rounded-full bg-green-600" /></span>
          <span className="font-semibold">EN VIVO</span>{hmLoaded && <span className="tabular-nums text-green-700">act. {hmLoaded}</span>}
        </div>
      )}
    </>
  );

  return (
    <>
      <OperationHeader
        icon={Radar}
        title="Monitoreo en vivo"
        description={board ? `${t.delivered}/${t.packages} entregados · ${t.dex} DEX · ${t.closed}/${models.length} rutas cerradas` : "Rutas, paquetes y choferes en tiempo real"}
        subsidiaryName={board?.subsidiary.name}
        actions={<div className="hidden items-center gap-2 lg:flex">{filters}</div>}
      />
      <div className="mb-2 flex flex-wrap items-center gap-2 lg:hidden">{filters}</div>

      <div ref={wrapRef} style={{ height: wrapH ?? undefined }} className="isolate -mx-4 -mb-4 -mt-3 flex h-[calc(100dvh-8rem)] flex-col overflow-hidden md:-mx-6 md:-mb-6 md:-mt-4">
        {!!board?.priority?.total && (
          <div className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1 border-b border-red-200 bg-red-50 px-4 py-1.5 text-sm">
            <Link href="/correos/bandeja?modo=solicitudes" className="flex items-center gap-1.5 font-semibold text-red-800 hover:underline"><Flame className="h-4 w-4" />Prioridad máxima</Link>
            <span><b>{board.priority.total}</b> {board.priority.total === 1 ? "guía" : "guías"}</span>
            {([["delivered", "entregadas", "text-green-700"], ["onRoute", "en ruta", ""], ["inWarehouse", "en bodega", ""], ["review", "por revisar", "text-amber-800"], ["notLocated", "sin localizar", "text-red-700"], ["returned", "devueltas a FedEx", "text-slate-600"]] as const)
              .filter(([k]) => board.priority![k] > 0)
              .map(([k, l, c]) => <span key={k} className={c}><b>{board.priority![k]}</b> {l}</span>)}
            {prioModels.length > 0 && (
              <button type="button" aria-pressed={onlyPrio} onClick={togglePrio} className={cn("ml-auto rounded-full border px-3 py-0.5 text-xs font-semibold", onlyPrio ? "border-red-600 bg-red-600 text-white" : "bg-white hover:bg-red-100")}>
                {onlyPrio ? "Ver todas las rutas" : "Ver solo prioridad máxima"}
              </button>
            )}
          </div>
        )}
        {/* MAPA */}
        <section className="relative min-h-0 flex-1">
          <LiveMap board={board} models={shown} selectedRouteId={selRoute} selectedStopKey={selStop}
            onSelectRoute={selectRoute} onSelectStop={(r, s) => selectStop(r, s, false)} onContactStop={(r, s) => contactStop(r, s)} focus={focus} fitRoute={fit} sizeKey={dockH} />

          <div className="absolute bottom-3 left-3 top-3 z-[500] flex w-80 flex-col gap-2.5">
            <div className="rounded-xl border bg-white/95 px-3.5 py-3 shadow-md backdrop-blur">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-muted-foreground">{board?.subsidiary.name ?? "—"} · {models.length} rutas</span>
                <span className="font-semibold">{t.packages ? Math.round((t.delivered / t.packages) * 100) : 0}%</span>
              </div>
              <div className="mt-2 grid grid-cols-4 gap-1 text-center">
                {[["Paquetes", t.packages, ""], ["Entregados", t.delivered, "text-green-700"], ["DEX", t.dex, "text-red-700"], ["Cerradas", `${t.closed}/${models.length}`, ""]].map(([l, v, c]) => (
                  <div key={l as string}><div className={cn("text-xl font-bold leading-tight tabular-nums", c as string)}>{v}</div><div className="text-[10.5px] text-muted-foreground">{l}</div></div>
                ))}
              </div>
              {t.dex > 0 && <DexChips packages={models.flatMap((m) => m.route.stops.flatMap((s) => s.packages))} className="mt-2" />}
              {board && models.length > 0 && (
                <>
                  <div className="mt-2.5 grid grid-cols-3 gap-1.5">
                    <button type="button" onClick={() => jumpTo("risk")} title={`Riesgo de Local Delay: ${t.overdue} vencidas hoy · ${t.dueSoon} por vencer (<45 min) · ${t.dueToday} vencen hoy · ${t.backlog} de rezago (días anteriores)`}
                      className="rounded-lg border border-rose-200 bg-rose-50 px-2 py-1.5 text-left hover:bg-rose-100">
                      <div className="flex items-center gap-1 text-[10.5px] font-semibold text-rose-700"><Flame className="h-3 w-3" />Riesgo LD</div>
                      <div className="text-lg font-bold leading-tight tabular-nums text-rose-700">{t.overdue}</div>
                      <div className="truncate text-[10.5px] text-rose-700/80">{t.dueSoon} por vencer · {t.backlog} rezago</div>
                    </button>
                    <div title="Guías con cobro ya entregadas: dinero que los choferes deben traer" className="rounded-lg border border-teal-200 bg-teal-50 px-2 py-1.5">
                      <div className="flex items-center gap-1 text-[10.5px] font-semibold text-teal-700"><Wallet className="h-3 w-3" />En mano</div>
                      <div className="truncate text-lg font-bold leading-tight tabular-nums text-teal-700">{money(t.cash)}</div>
                      <div className="truncate text-[10.5px] text-teal-700/80">de {money(t.cashTotal)} · {money(t.cashTotal - t.cash)} pend.</div>
                    </div>
                    <button type="button" disabled={!t.scanApplies} onClick={() => jumpTo("noscan")} title={t.scanApplies ? `Guías FedEx pendientes sin el escaneo ${t.scanCode ?? ""} de hoy` : "El escaneo de hoy solo se evalúa viendo el día de hoy"}
                      className="rounded-lg border border-amber-200 bg-amber-50 px-2 py-1.5 text-left hover:bg-amber-100 disabled:cursor-default disabled:opacity-60 disabled:hover:bg-amber-50">
                      <div className="flex items-center gap-1 text-[10.5px] font-semibold text-amber-800"><ScanLine className="h-3 w-3" />Sin scan {t.scanCode ?? ""}</div>
                      <div className="text-lg font-bold leading-tight tabular-nums text-amber-800">{t.scanApplies ? t.noScan : "—"}</div>
                      <div className="truncate text-[10.5px] text-amber-800/80">{t.scanApplies ? "FedEx pendientes hoy" : "solo el día de hoy"}</div>
                    </button>
                  </div>
                  <div className="mt-2.5 flex flex-wrap items-center gap-1 text-[11px]">
                    <span className="text-muted-foreground">Rutas:</span>
                    {(["crit", "warn", "normal", "done"] as const).filter((k) => t.sev[k]).map((k) => (
                      <SeverityPill key={k} severity={k} className="normal-case">{`${t.sev[k]} ${SEVERITY_LABEL[k].toLowerCase()}`}</SeverityPill>
                    ))}
                  </div>
                </>
              )}
              {t.idle > 0 && <div className="mt-2 rounded-md bg-red-50 px-2 py-1 text-[11px] font-medium text-red-700">⚠ {t.idle} chofer(es) sin actividad &gt; 30 min</div>}
              {t.noClose > 0 && <div className="mt-1 rounded-md bg-amber-50 px-2 py-1 text-[11px] font-medium text-amber-800">⚠ {t.noClose} ruta(s) terminaron paradas y falta su cierre</div>}
              {!base && board && <div className="mt-1 rounded-md bg-slate-50 px-2 py-1 text-[11px] text-muted-foreground">La sucursal no tiene coordenadas: captúralas en Configuración → Sucursales para ver la bodega y el regreso.</div>}
            </div>
            <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto pr-1">
              {error && !board && (
                <div className="rounded-xl border bg-white/95 p-3 text-sm text-red-700">
                  No se pudo cargar el monitoreo. Se reintenta solo cada 20 s.
                  <Button variant="outline" size="sm" className="mt-2 h-7 w-full" onClick={refresh}>Reintentar ahora</Button>
                </div>
              )}
              {board && !models.length && <div className="rounded-xl border bg-white/95 p-3 text-sm text-muted-foreground">Sin rutas para esta fecha.</div>}
              {models.length > 1 && (
                <div className="flex items-center justify-end gap-1 px-1 text-[11px] text-muted-foreground">
                  Ordenar:
                  {([["sev", "Urgencia"], ["dep", "Salida"]] as const).map(([k, l]) => (
                    <button key={k} type="button" onClick={() => setSortBy(k)} className={cn("rounded-full px-2 py-0.5", sortBy === k ? "bg-foreground text-white" : "border bg-white hover:bg-muted")}>{l}</button>
                  ))}
                </div>
              )}
              {cards.map((m) => (
                <RouteCard key={m.route.id} route={m.route} color={m.color} now={now} selected={selRoute === m.route.id} onClick={() => selectRoute(m.route.id)}
                  detail={detail?.routeId === m.route.id ? detail.kind : null}
                  onDetail={(kind) => { setSelRoute(m.route.id); setDetail((d) => (d?.routeId === m.route.id && d.kind === kind ? null : { routeId: m.route.id, kind })); }}
                  onContactDriver={() => contactDriver(m.route.id)} />
              ))}
            </div>
          </div>

          <div className="absolute bottom-3 right-3 top-3 z-[500] flex w-80 flex-col overflow-hidden rounded-xl border bg-white/95 shadow-md backdrop-blur">
            <div className="flex items-center gap-2 border-b px-3 py-2 text-sm font-semibold">
              <Activity className="h-4 w-4 text-primary" />Actividad en vivo
              <span className="ml-auto text-[11px] font-normal text-muted-foreground">cada 20 s</span>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto">
              {loading ? (
                <div className="flex items-center justify-center gap-2 p-6 text-xs text-muted-foreground"><PmySpinner className="h-4 w-4 text-primary" />Cargando actividad…</div>
              ) : <ActivityFeed date={date} events={events} contacts={contacts} freshIds={freshIds} routes={models.map((m) => m.route)} colorOf={colorOf}
                onPick={(e) => pick(e.dispatchId, e.stopKey)}
                onPickContact={(c) => (c.stopKey ? pick(c.dispatchId, c.stopKey) : selectRoute(c.dispatchId))} />}
            </div>
          </div>

          {loading && (
            <div className="absolute inset-0 z-[650] grid place-items-center bg-white/55 backdrop-blur-[2px]">
              <div className="rounded-2xl border bg-white px-10 py-7 shadow-xl">
                <PmyLoader size="md" messages={LIVE_LOADER_MESSAGES} />
              </div>
            </div>
          )}

          {detail && (() => {
            const m = models.find((x) => x.route.id === detail.routeId);
            return m ? (
              <div className="absolute left-[340px] top-3 z-[700] max-h-[calc(100%-1.5rem)] w-80 overflow-y-auto">
                <DetailPanel route={m.route} color={m.color} kind={detail.kind} contacts={contacts}
                  onClose={() => setDetail(null)} onContactDriver={() => contactDriver(m.route.id)} />
              </div>
            ) : null;
          })()}

          {models.some((m) => m.route.coordsPending) && (
            <div className="absolute bottom-3 left-[344px] z-[500] flex items-center gap-2 rounded-md bg-white/90 px-2 py-1 text-[11px] text-muted-foreground shadow">
              <PmySpinner className="h-3 w-3" />Ubicando paradas en el mapa…
            </div>
          )}
        </section>

        {/* DOCK: carriles / paradas y guías */}
        <section className="relative z-[600] flex shrink-0 flex-col border-t bg-white shadow-[0_-4px_12px_rgba(0,0,0,.06)]" style={{ height: dockH }}>
          <div onMouseDown={(e) => { dragRef.current = { y: e.clientY, h: dockH }; e.preventDefault(); }} className="absolute -top-1.5 left-0 right-0 flex h-3 cursor-ns-resize justify-center">
            <span className="mt-1 h-1 w-12 rounded-full bg-slate-300" />
          </div>
          <div className="flex shrink-0 items-center gap-2 border-b px-4 py-2">
            <div className="flex rounded-md bg-muted p-0.5 text-sm">
              {([["lanes", "Carriles", GanttChart], ["stops", "Paradas y guías", List]] as const).map(([k, l, Icon]) => (
                <button key={k} type="button" onClick={() => { setDock(k); if (dockH < 120) setDockH(DOCK_DEFAULT); }}
                  className={cn("flex items-center gap-1.5 whitespace-nowrap rounded px-3 py-1", dock === k && "bg-white shadow-sm")}><Icon className="h-4 w-4" />{l}</button>
              ))}
            </div>
            {dock === "lanes" ? (
              <>
                <span className="ml-2 text-sm text-muted-foreground">La ruta termina con su cierre</span>
                <div className="ml-auto hidden items-center gap-3 text-[11px] text-muted-foreground xl:flex">
                  <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-green-600" />Entrega</span>
                  <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-red-600" />DEX</span>
                  <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-amber-500" />Parcial</span>
                  <span className="flex items-center gap-1"><span className="lv2-gap inline-block h-2.5 w-4 rounded-sm" />Sin actividad &gt; 30 min</span>
                  <span className="flex items-center gap-1"><span className="lv2-noclose inline-block h-2.5 w-4 rounded-sm" />Terminó paradas, sin cierre</span>
                  <span className="flex items-center gap-1"><span className="inline-block w-4 border-t-2 border-dashed border-slate-400" />Proyección al cierre</span>
                </div>
              </>
            ) : selModel ? (
              <span className="ml-2 truncate text-sm font-semibold">
                <span className="mr-1 inline-block h-2.5 w-2.5 rounded-full" style={{ background: selModel.color }} />
                {titleCase(selModel.route.routeNames)} · {titleCase(selModel.route.driverNames)}
                <span className="font-normal text-muted-foreground"> · {selModel.route.stops.length} paradas · {selModel.route.totals.packages} guías{selModel.route.paceCompletedPerHour ? ` · ${selModel.route.paceCompletedPerHour} paradas/h` : ""} · último escaneo {hm(selModel.route.lastActivityAt) || "—"}</span>
              </span>
            ) : null}
            <button type="button" onClick={() => setDockH(dockH > 60 ? DOCK_MIN : DOCK_DEFAULT)} className={cn("grid h-7 w-7 place-items-center rounded hover:bg-muted", dock === "stops" && "ml-auto")} title="Minimizar / restaurar">
              {dockH > 60 ? <ChevronsDown className="h-4 w-4" /> : <ChevronsUp className="h-4 w-4" />}
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden pb-2">
            {loading
              ? <div className="flex items-center justify-center gap-2 p-6 text-sm text-muted-foreground"><PmySpinner className="h-4 w-4 text-primary" />Cargando rutas…</div>
              : dock === "lanes"
              ? <LanesDock models={shown} date={date} now={now} selectedRouteId={selRoute} selectedStopKey={selStop} onSelectRoute={selectRoute} onSelectStop={(r, s) => selectStop(r, s)} />
              : selModel
                ? <StopsTable model={selModel} date={date} now={now} jump={stopsJump} onPrio={(st) => contactDriver(selModel.route.id, st)} selectedStopKey={selStop} onSelectStop={(s) => selectStop(selModel.route.id, s)} onContact={(st) => contactStop(selModel.route.id, st.stopKey)} />
                : <p className="p-6 text-center text-sm text-muted-foreground">Selecciona una ruta.</p>}
          </div>
        </section>
      </div>
      <ContactDialog target={contact} subsidiaryId={subsidiaryId} onClose={() => setContact(null)}
        onLogged={(c) => { addContact(c); toast.success(c.channel === "whatsapp" ? "WhatsApp abierto · contacto registrado" : "Llamada registrada"); }} />
    </>
  );
}
