"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import * as XLSX from "xlsx";
import { ChevronDown, ChevronUp, FileSpreadsheet, Flame, MessageCircle, Phone, Siren } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn, formatCurrency } from "@/lib/utils";
import {
  DEX_STATUSES, STOP_LABEL, dexBreakdown, dexLabel, dexShort, dueBucket, hm, isFinalStatus, isMaxPriority, money, statusLabel, titleCase,
  type DueBucket,
  type LiveStop, type LivePackage,
} from "@/lib/services/monitoring/live-v2";
import { distDeg, stopLL } from "@/lib/services/monitoring/live-v2-geo";
import type { RouteModel } from "./live-tower";

const prevLabel = (pv: { status: string; exceptionCode: string | null; at: string }) =>
  `Intento anterior: ${dexLabel(pv.status, pv.exceptionCode)} · ${new Date(pv.at).toLocaleDateString("es-MX", { timeZone: "America/Hermosillo", day: "numeric", month: "short" })} ${hm(pv.at)}`;


export type StopsTab = "all" | "pend" | "done" | "dex" | "due" | "risk" | "noscan" | "max";
type Tab = StopsTab;

const dmy = (iso: string) => new Date(iso).toLocaleDateString("es-MX", { timeZone: "America/Hermosillo", day: "numeric", month: "short" });
/** Compromiso con semáforo: rezago (gris oscuro) · vencida hoy (rojo) · por vencer (ámbar fuerte) · hoy (ámbar) · otro día. */
function DueChip({ b, iso, now }: { b: DueBucket | null; iso: string | null; now: number }) {
  if (!b || !iso) return <span className="text-muted-foreground">—</span>;
  const c = Date.parse(iso);
  const [cls, text, tip] =
    b === "backlog" ? ["bg-slate-200 text-slate-700", `Rezago · ${dmy(iso)}`, "Su compromiso venció en un día anterior; no cuenta para el semáforo"]
    : b === "overdue" ? ["bg-red-100 text-red-800 font-semibold", `Vencida · ${hm(iso)}`, "Compromiso de hoy ya vencido: riesgo de Local Delay"]
    : b === "soon" ? ["bg-amber-200 text-amber-900 font-semibold", `Vence en ${Math.max(1, Math.round((c - now) / 60_000))} min`, "Vence en menos de 45 min"]
    : b === "today" ? ["bg-amber-100 text-amber-800", `Vence hoy ${hm(iso)}`, ""]
    : ["text-muted-foreground", dmy(iso), ""];
  return <span title={tip || undefined} className={cn("whitespace-nowrap rounded px-1.5 py-0.5 text-[11px]", cls)}>{text}</span>;
}
const RANK: Record<DueBucket, number> = { overdue: 0, soon: 1, today: 2, backlog: 3, later: 4 };
const CARRIER_CLS: Record<string, string> = { fedex: "bg-violet-100 text-violet-700", dhl: "bg-red-100 text-red-700" };
const CarrierChip = ({ c }: { c: string }) => <span className={cn("rounded px-1 text-[10px] font-bold uppercase", CARRIER_CLS[c] ?? "bg-slate-100 text-slate-600")}>{c}</span>;

const STOP_CHIP: Record<LiveStop["state"], string> = {
  done: "bg-green-100 text-green-800", dex: "bg-red-100 text-red-800", partial: "bg-amber-100 text-amber-800", pending: "bg-slate-100 text-slate-700",
};
const pkgChip = (s: string) => (s.startsWith("entregado") ? "bg-green-100 text-green-800" : DEX_STATUSES.has(s) ? "bg-red-100 text-red-800" : "bg-slate-100 text-slate-700");

export function StopsTable({ model, date, now, jump, onPrio, selectedStopKey, onSelectStop, onContact }: {
  model: RouteModel;
  date: string;
  now: number;
  /** Cambiar de pestaña desde fuera (resumen → "En riesgo LD" / "Sin scan"). */
  jump?: { tab: StopsTab; n: number } | null;
  /** "Avisar al chofer" con la plantilla Prioridad de entrega. */
  onPrio: (stop: LiveStop) => void;
  selectedStopKey: string | null;
  onSelectStop: (stopKey: string) => void;
  /** Llamar / WhatsApp al cliente de la parada. */
  onContact: (stop: LiveStop, channel: "call" | "whatsapp") => void;
}) {
  const [tab, setTab] = useState<Tab>("all");
  const [open, setOpen] = useState<Set<string>>(new Set());
  const dayEnd = Date.parse(`${date}T23:59:59-07:00`);
  const isDue = (p: LivePackage) => !isFinalStatus(p.status) && !!p.commitDateTime && Date.parse(p.commitDateTime) >= Date.parse(`${date}T00:00:00-07:00`) && Date.parse(p.commitDateTime) <= dayEnd;
  const pb = (p: LivePackage) => (isFinalStatus(p.status) ? null : dueBucket(p.commitDateTime, now, date));
  const atRisk = (p: LivePackage) => { const b = pb(p); return b === "overdue" || b === "soon"; };
  const scanApplies = model.route.scanApplies, scanCode = model.route.scanCode ?? "";
  const noScan = (p: LivePackage) => scanApplies && p.carrier === "fedex" && !isFinalStatus(p.status) && !p.hasScanToday;
  /** El compromiso más urgente de lo pendiente de la parada. */
  const stopDue = (st: LiveStop) => {
    const l = st.packages.map((p) => ({ b: pb(p), iso: p.commitDateTime })).filter((x): x is { b: DueBucket; iso: string } => !!x.b && !!x.iso);
    return l.sort((a, b) => RANK[a.b] - RANK[b.b] || Date.parse(a.iso) - Date.parse(b.iso))[0] ?? null;
  };
  useEffect(() => { if (jump) setTab(jump.tab); }, [jump]);

  // Al seleccionar una parada desde el mapa/carril/búsqueda: se abre y se hace visible.
  useEffect(() => {
    if (!selectedStopKey) return;
    setOpen((o) => new Set(o).add(selectedStopKey));
    // Scroll SOLO dentro del dock (scrollIntoView movería también la página).
    setTimeout(() => {
      const row = document.querySelector<HTMLElement>(`[data-lv2-stop="${CSS.escape(selectedStopKey)}"]`);
      const box = row?.closest<HTMLElement>(".overflow-y-auto");
      if (!row || !box) return;
      const top = row.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop;
      box.scrollTo({ top: top - box.clientHeight / 2 + row.offsetHeight / 2, behavior: "smooth" });
    }, 50);
  }, [selectedStopKey]);

  // Pendientes primero (la siguiente probable arriba, luego por cercanía al chofer); después las visitadas, la más reciente primero.
  const ordered = useMemo(() => {
    const r = model.route, from = model.est.pos;
    const pend = r.stops.filter((s) => s.state === "pending" || s.state === "partial").sort((a, b) => {
      const ma = a.packages.some(isMaxPriority), mb = b.packages.some(isMaxPriority);
      if (ma !== mb) return ma ? -1 : 1;
      if (a.stopKey === model.next?.stopKey) return -1;
      if (b.stopKey === model.next?.stopKey) return 1;
      const la = stopLL(a), lb = stopLL(b);
      return la && lb ? distDeg(from, la) - distDeg(from, lb) : la ? -1 : lb ? 1 : 0;
    });
    const vis = r.stops.filter((s) => s.arrivalAt && !pend.includes(s)).sort((a, b) => b.arrivalAt!.localeCompare(a.arrivalAt!));
    return [...pend, ...vis];
  }, [model]);

  const F: Record<Tab, (s: LiveStop) => boolean> = {
    all: () => true,
    pend: (s) => s.state === "pending" || s.state === "partial",
    done: (s) => s.state === "done",
    dex: (s) => s.packages.some((p) => DEX_STATUSES.has(p.status)),
    due: (s) => s.packages.some(isDue),
    risk: (s) => s.packages.some(atRisk),
    noscan: (s) => s.packages.some(noScan),
    max: (s) => s.packages.some((p) => !!p.maxPriority),
  };
  const rows = ordered.filter(F[tab]);
  const TABS: [Tab, string][] = [["all", "Todas"], ...(ordered.some(F.max) ? [["max", "Prioridad máxima"] as [Tab, string]] : []), ["pend", "Pendientes"], ["done", "Entregadas"], ["dex", "DEX"], ["due", "Vencen hoy"], ["risk", "En riesgo LD"], ...(scanApplies ? [["noscan", `Sin scan ${scanCode}`] as [Tab, string]] : [])];

  const exportXlsx = () => {
    const data = ordered.flatMap((s) => s.packages.map((p) => ({
      Parada: s.sequence ?? "", Llegada: hm(s.arrivalAt), Destinatario: s.recipientName, Dirección: s.recipientAddress, CP: s.recipientZip,
      Guía: p.trackingNumber, Paquetería: (p.carrier ?? "").toUpperCase(), Tipo: p.isCharge ? "F2" : "Normal", "Escaneo hoy": !scanApplies || p.carrier !== "fedex" ? "" : p.hasScanToday ? "Sí" : "No", Estatus: dexLabel(p.status, p.exceptionCode), "Intento anterior": p.previous ? prevLabel(p.previous).replace("Intento anterior: ", "") : "", "Hora estatus": hm(p.statusAt),
      Compromiso: p.commitDateTime ? new Date(p.commitDateTime).toLocaleString("es-MX", { timeZone: "America/Hermosillo" }) : "",
      "Prioridad máxima": p.maxPriority ? "Sí" : "",
      Teléfono: p.recipientPhone ?? "",
      Cobro: p.payment?.amount ?? "",
    })));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data), "Paradas");
    XLSX.writeFile(wb, `monitoreo_${(model.route.routeNames || model.route.trackingNumber).trim().replace(/\s+/g, "_")}_${date}.xlsx`);
  };

  return (
    <div>
      <div className="sticky top-0 z-20 flex items-center gap-1 border-b bg-white px-4 py-1.5">
        {TABS.map(([k, l]) => (
          <button key={k} type="button" onClick={() => setTab(k)}
            className={cn("whitespace-nowrap rounded-md px-3 py-1 text-sm", tab === k ? "bg-foreground text-white" : "text-muted-foreground hover:bg-muted")}>
            {l} <span className={cn("ml-1 rounded-full px-1.5 text-[11px]", tab === k ? "bg-white/20" : "bg-muted")}>{ordered.filter(F[k]).length}</span>
          </button>
        ))}
        <Button variant="outline" size="sm" className="ml-auto h-8" onClick={exportXlsx}><FileSpreadsheet className="mr-1.5 h-3.5 w-3.5 text-emerald-600" />Exportar</Button>
      </div>
      {!rows.length ? (
        <p className="p-8 text-center text-sm text-muted-foreground">Sin paradas en este filtro.</p>
      ) : (
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-muted-foreground">
            <tr className="border-b"><th className="w-12 px-4 py-2 font-medium">#</th><th className="w-14 font-medium">Llegó</th><th className="font-medium">Destinatario / dirección</th><th className="w-16 text-center font-medium">Guías</th><th className="w-28 font-medium">Estatus</th><th className="w-32 font-medium">Paquetería · scan</th><th className="w-32 font-medium">Compromiso</th><th className="w-20 font-medium">Cobro</th><th className="w-28 pr-4 text-right font-medium">Contactar</th></tr>
          </thead>
          <tbody>
            {rows.map((s) => {
              const isOpen = open.has(s.stopKey), sel = selectedStopKey === s.stopKey, sd = stopDue(s), risky = s.packages.some(atRisk), isMax = s.packages.some(isMaxPriority);
              const carriers = [...new Set(s.packages.map((p) => p.carrier).filter(Boolean))] as string[];
              const pay = s.packages.reduce((a, p) => a + (p.payment?.amount ?? 0), 0), payAllIn = s.packages.every((p) => !(p.payment?.amount) || p.status.startsWith("entregado"));
              const sNoScan = s.packages.some(noScan), sScan = scanApplies && s.packages.some((p) => p.carrier === "fedex" && p.hasScanToday);
              return (
                <Fragment key={s.stopKey}>
                  <tr data-lv2-stop={s.stopKey}
                    onClick={() => { if (sel) setOpen((o) => { const n = new Set(o); n.has(s.stopKey) ? n.delete(s.stopKey) : n.add(s.stopKey); return n; }); else onSelectStop(s.stopKey); }}
                    className={cn("cursor-pointer border-b hover:bg-muted/40", isMax && "bg-red-50/70", sel && "bg-amber-50 shadow-[inset_3px_0_0_hsl(39_100%_50%)]")}>
                    <td className="px-4 py-1.5 text-xs text-muted-foreground">
                      {s.sequence ?? (s.stopKey === model.next?.stopKey ? <span className="rounded bg-sky-600 px-1 text-[10px] font-semibold text-white">SIG</span> : "—")}
                    </td>
                    <td className="font-mono text-xs">{hm(s.arrivalAt)}</td>
                    <td className="max-w-0 py-1.5 pr-2">
                      <div className="truncate font-medium">{isMax && <span className="mr-1.5 inline-flex items-center gap-0.5 rounded bg-red-600 px-1 align-middle text-[10px] font-bold text-white"><Flame className="h-2.5 w-2.5" />MÁXIMA</span>}{titleCase(s.recipientName) || "Sin nombre"}</div>
                      <div className="truncate text-xs text-muted-foreground">
                        {s.recipientAddress} · CP {s.recipientZip}
                        {s.lat == null ? <span className="text-amber-700"> · sin ubicación</span> : s.approx ? <span className="text-amber-700"> · aprox.</span> : null}
                      </div>
                    </td>
                    <td className="text-center"><span className="inline-flex items-center gap-1 rounded border px-1.5 text-xs">{s.packages.length}{isOpen ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}</span></td>
                    <td>
                      {(() => {
                        // DEX: decir CUÁL (DEX08…), no solo "DEX".
                        const dx = s.state === "dex" || s.state === "partial" ? dexBreakdown(s.packages) : [];
                        const text = s.state === "dex" && dx.length ? dx.map((d) => dexShort(d.label)).join(" · ") : STOP_LABEL[s.state];
                        return <span title={dx.map((d) => `${d.label}${d.n > 1 ? ` ×${d.n}` : ""}`).join("\n") || undefined} className={cn("whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium", STOP_CHIP[s.state])}>{text}</span>;
                      })()}
                    </td>
                    <td>
                      <span className="flex flex-wrap gap-1">
                        {carriers.map((c) => <CarrierChip key={c} c={c} />)}
                        {sNoScan ? <span className="rounded bg-rose-100 px-1 text-[10px] font-bold text-rose-700">SIN SCAN {scanCode}</span>
                          : sScan ? <span className="rounded bg-emerald-100 px-1 text-[10px] font-bold text-emerald-700">SCAN {scanCode} HOY</span> : null}
                      </span>
                    </td>
                    <td><DueChip b={sd?.b ?? null} iso={sd?.iso ?? null} now={now} /></td>
                    <td className="text-xs">{pay > 0 ? <span className={cn("font-semibold", payAllIn ? "text-teal-700" : "text-amber-700")} title={payAllIn ? "Cobrado (en mano)" : "Por cobrar"}>{money(pay)}</span> : <span className="text-muted-foreground">—</span>}</td>
                    <td className="pr-3">
                      {s.recipientPhone || risky || isMax ? (
                        <span className="flex items-center justify-end gap-0.5">
                          {(risky || isMax) && (
                            <button type="button" title="Avisar al chofer: Prioridad de entrega" onClick={(e) => { e.stopPropagation(); onPrio(s); }}
                              className="mr-0.5 flex h-[26px] items-center gap-1 rounded-md border border-rose-300 px-1.5 text-[10.5px] font-semibold text-rose-700 hover:bg-rose-600 hover:text-white">
                              <Siren className="h-3 w-3" />Avisar
                            </button>
                          )}
                          {s.recipientPhone && <>
                          <button type="button" title="Llamar al cliente" onClick={(e) => { e.stopPropagation(); onContact(s, "call"); }} className="grid h-7 w-7 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"><Phone className="h-3.5 w-3.5" /></button>
                          <button type="button" title="WhatsApp al cliente" onClick={(e) => { e.stopPropagation(); onContact(s, "whatsapp"); }} className="grid h-7 w-7 place-items-center rounded-md text-green-700 hover:bg-muted"><MessageCircle className="h-3.5 w-3.5" /></button>
                          </>}
                        </span>
                      ) : <span className="block text-right text-[11px] text-muted-foreground">sin tel.</span>}
                    </td>
                  </tr>
                  {isOpen && s.packages.map((p) => (
                    <tr key={p.trackingNumber} className="border-b bg-muted/30 text-xs">
                      <td />
                      <td className="py-1 font-mono">{isFinalStatus(p.status) ? hm(p.statusAt) : ""}</td>
                      <td className="py-1">
                        <span className="font-mono">{p.trackingNumber}</span>{p.isCharge && <span className="ml-1 rounded bg-violet-100 px-1 text-[10px] text-violet-800">F2</span>}
                        {p.maxPriority && <a href={`/correos/bandeja?modo=solicitudes&solicitud=${p.maxPriority.requestId}`} title={p.maxPriority.subject} className="ml-2 font-medium text-red-700 hover:underline">Ver solicitud{p.maxPriority.driverNotified ? " · chofer avisado" : ""}</a>}
                        {p.payment && p.payment.amount > 0 && <span className="ml-2 font-medium text-amber-700">COD {formatCurrency(p.payment.amount)}</span>}
                      </td>
                      <td />
                      <td className="py-1">
                        <span className={cn("whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium", pkgChip(p.status))}>{dexLabel(p.status, p.exceptionCode)}</span>
                        {p.previous && <div className="mt-0.5 text-[10.5px] text-muted-foreground">{prevLabel(p.previous)}</div>}
                      </td>
                      <td className="py-1">
                        <span className="flex flex-wrap gap-1">
                          {p.carrier && <CarrierChip c={p.carrier} />}
                          {scanApplies && p.carrier === "fedex" && (p.hasScanToday
                            ? <span className="rounded bg-emerald-100 px-1 text-[10px] font-bold text-emerald-700">SCAN {scanCode} HOY</span>
                            : !isFinalStatus(p.status) && <span className="rounded bg-rose-100 px-1 text-[10px] font-bold text-rose-700">SIN SCAN {scanCode}</span>)}
                        </span>
                      </td>
                      <td className="py-1"><DueChip b={pb(p)} iso={p.commitDateTime} now={now} /></td>
                      <td colSpan={2} />
                    </tr>
                  ))}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      )}
    </div>
  );
}
