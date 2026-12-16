"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import * as XLSX from "xlsx";
import { ChevronDown, ChevronUp, FileSpreadsheet, MessageCircle, Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn, formatCurrency } from "@/lib/utils";
import {
  DEX_STATUSES, STOP_LABEL, dexBreakdown, dexLabel, dexShort, hm, isFinalStatus, statusLabel, titleCase,
  type LiveStop, type LivePackage,
} from "@/lib/services/monitoring/live-v2";
import { distDeg, stopLL } from "@/lib/services/monitoring/live-v2-geo";
import type { RouteModel } from "./live-tower";

const prevLabel = (pv: { status: string; exceptionCode: string | null; at: string }) =>
  `Intento anterior: ${dexLabel(pv.status, pv.exceptionCode)} · ${new Date(pv.at).toLocaleDateString("es-MX", { timeZone: "America/Hermosillo", day: "numeric", month: "short" })} ${hm(pv.at)}`;


type Tab = "all" | "pend" | "done" | "dex" | "due";

const STOP_CHIP: Record<LiveStop["state"], string> = {
  done: "bg-green-100 text-green-800", dex: "bg-red-100 text-red-800", partial: "bg-amber-100 text-amber-800", pending: "bg-slate-100 text-slate-700",
};
const pkgChip = (s: string) => (s.startsWith("entregado") ? "bg-green-100 text-green-800" : DEX_STATUSES.has(s) ? "bg-red-100 text-red-800" : "bg-slate-100 text-slate-700");

export function StopsTable({ model, date, selectedStopKey, onSelectStop, onContact }: {
  model: RouteModel;
  date: string;
  selectedStopKey: string | null;
  onSelectStop: (stopKey: string) => void;
  /** Llamar / WhatsApp al cliente de la parada. */
  onContact: (stop: LiveStop, channel: "call" | "whatsapp") => void;
}) {
  const [tab, setTab] = useState<Tab>("all");
  const [open, setOpen] = useState<Set<string>>(new Set());
  const dayEnd = Date.parse(`${date}T23:59:59-07:00`);
  const isDue = (p: LivePackage) => !isFinalStatus(p.status) && !!p.commitDateTime && Date.parse(p.commitDateTime) <= dayEnd;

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
  };
  const rows = ordered.filter(F[tab]);
  const TABS: [Tab, string][] = [["all", "Todas"], ["pend", "Pendientes"], ["done", "Entregadas"], ["dex", "DEX"], ["due", "Vencen hoy"]];

  const exportXlsx = () => {
    const data = ordered.flatMap((s) => s.packages.map((p) => ({
      Parada: s.sequence ?? "", Llegada: hm(s.arrivalAt), Destinatario: s.recipientName, Dirección: s.recipientAddress, CP: s.recipientZip,
      Guía: p.trackingNumber, Tipo: p.isCharge ? "F2" : "Normal", Estatus: dexLabel(p.status, p.exceptionCode), "Intento anterior": p.previous ? prevLabel(p.previous).replace("Intento anterior: ", "") : "", "Hora estatus": hm(p.statusAt),
      Compromiso: p.commitDateTime ? new Date(p.commitDateTime).toLocaleString("es-MX", { timeZone: "America/Hermosillo" }) : "",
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
            <tr className="border-b"><th className="w-12 px-4 py-2 font-medium">#</th><th className="w-14 font-medium">Llegó</th><th className="font-medium">Destinatario / dirección</th><th className="w-16 text-center font-medium">Guías</th><th className="w-28 font-medium">Estatus</th><th className="w-28 font-medium">Compromiso</th><th className="w-20 pr-4 text-right font-medium">Contactar</th></tr>
          </thead>
          <tbody>
            {rows.map((s) => {
              const isOpen = open.has(s.stopKey), due = s.packages.filter(isDue).length, sel = selectedStopKey === s.stopKey;
              return (
                <Fragment key={s.stopKey}>
                  <tr data-lv2-stop={s.stopKey}
                    onClick={() => { if (sel) setOpen((o) => { const n = new Set(o); n.has(s.stopKey) ? n.delete(s.stopKey) : n.add(s.stopKey); return n; }); else onSelectStop(s.stopKey); }}
                    className={cn("cursor-pointer border-b hover:bg-muted/40", sel && "bg-amber-50 shadow-[inset_3px_0_0_hsl(39_100%_50%)]")}>
                    <td className="px-4 py-1.5 text-xs text-muted-foreground">
                      {s.sequence ?? (s.stopKey === model.next?.stopKey ? <span className="rounded bg-sky-600 px-1 text-[10px] font-semibold text-white">SIG</span> : "—")}
                    </td>
                    <td className="font-mono text-xs">{hm(s.arrivalAt)}</td>
                    <td className="max-w-0 py-1.5 pr-2">
                      <div className="truncate font-medium">{titleCase(s.recipientName) || "Sin nombre"}</div>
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
                    <td className="text-xs">{due ? <span className="rounded bg-red-50 px-1.5 py-0.5 font-medium text-red-700">{due} vence hoy</span> : <span className="text-muted-foreground">—</span>}</td>
                    <td className="pr-3">
                      {s.recipientPhone ? (
                        <span className="flex justify-end gap-0.5">
                          <button type="button" title="Llamar al cliente" onClick={(e) => { e.stopPropagation(); onContact(s, "call"); }} className="grid h-7 w-7 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"><Phone className="h-3.5 w-3.5" /></button>
                          <button type="button" title="WhatsApp al cliente" onClick={(e) => { e.stopPropagation(); onContact(s, "whatsapp"); }} className="grid h-7 w-7 place-items-center rounded-md text-green-700 hover:bg-muted"><MessageCircle className="h-3.5 w-3.5" /></button>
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
                        {p.payment && p.payment.amount > 0 && <span className="ml-2 font-medium text-amber-700">COD {formatCurrency(p.payment.amount)}</span>}
                      </td>
                      <td />
                      <td colSpan={3} className="py-1">
                        <span className={cn("whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium", pkgChip(p.status))}>{dexLabel(p.status, p.exceptionCode)}</span>
                        {p.previous && <span className="ml-2 text-[11px] text-muted-foreground">{prevLabel(p.previous)}</span>}
                      </td>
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
