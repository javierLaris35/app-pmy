"use client";

import { Fragment, useState } from "react";
import { format } from "date-fns";
import { Activity, ChevronRight, ClipboardCheck, Lock, Truck, Undo2, Wallet, Warehouse } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { StatusPill } from "@/components/shared/status-pill";
import { cn } from "@/lib/utils";
import type { DeletionRow, PackageType } from "@/lib/services/package-deletion";

const fmtDay = (d?: string | null) => (d ? format(new Date(d), "dd/MM/yyyy") : "—");
const fmtDateTime = (d?: string | null) => (d ? format(new Date(d), "dd/MM/yyyy HH:mm") : "—");
const money = (n: number) => n.toLocaleString("es-MX", { style: "currency", currency: "MXN" });

export function TypeBadge({ type }: { type: PackageType }) {
  return type === "charge_shipment" ? (
    <span className="whitespace-nowrap rounded-md bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800 ring-1 ring-inset ring-amber-600/20">Carga F2</span>
  ) : (
    <span className="whitespace-nowrap rounded-md bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-700 ring-1 ring-inset ring-blue-700/10">Paquete</span>
  );
}

function DetailCard({ icon: Icon, label, children }: { icon: React.ComponentType<{ className?: string }>; label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-2 rounded-lg border bg-background px-3 py-2">
      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
      <div className="min-w-0">
        <div className="text-xs text-muted-foreground">{label}</div>
        <div className="text-sm">{children}</div>
      </div>
    </div>
  );
}

function RowDetails({ row }: { row: DeletionRow }) {
  const d = row.details;
  return (
    <div className="grid gap-1.5 sm:grid-cols-2">
      {(d.dispatches ?? []).map((s) => (
        <DetailCard key={s.id} icon={Truck} label="Salida a ruta">
          <span className="font-mono">{s.trackingNumber}</span> · {fmtDay(s.routeDate ?? s.createdAt)}
          {s.drivers ? ` · ${s.drivers}` : ""}
          {s.status ? ` · ${s.status}` : ""}
        </DetailCard>
      ))}
      {(d.closures ?? []).map((c) => (
        <DetailCard key={c.id} icon={ClipboardCheck} label="Cierre de ruta">
          {fmtDateTime(c.closeDate)} · se borra el renglón de la guía (el cierre se queda)
        </DetailCard>
      ))}
      {(d.inventories ?? []).map((i) => (
        <DetailCard key={i.id} icon={Warehouse} label="Inventario">
          {i.folio ? <span className="font-mono">{i.folio}</span> : "Inventario"} · {fmtDay(i.date)}
        </DetailCard>
      ))}
      {d.lastEvent && (
        <DetailCard icon={Activity} label="Eventos de estatus">
          {row.counts["shipment_status:delete"] ?? 0} (último: {d.lastEvent.status}
          {d.lastEvent.exceptionCode ? ` ${d.lastEvent.exceptionCode}` : ""} · {fmtDateTime(d.lastEvent.timestamp)})
        </DetailCard>
      )}
      {row.type === "shipment" ? (
        <DetailCard icon={Wallet} label="Ingreso">
          {d.income ? (
            <>
              {money(d.income.total)} · {fmtDay(d.income.date)} → <span className="font-medium text-rose-600">se anula</span>
            </>
          ) : (
            "Ninguno"
          )}
        </DetailCard>
      ) : (
        <DetailCard icon={Wallet} label="Ingreso">
          Ninguno (la carga cobra por la F2, no por guía)
        </DetailCard>
      )}
      {(d.devolutions ?? []).map((v) => (
        <DetailCard key={v.id} icon={Undo2} label="Devolución (bloquea)">
          {fmtDateTime(v.date)}
          {v.reason ? ` · ${v.reason}` : ""}
        </DetailCard>
      ))}
    </div>
  );
}

interface Props {
  rows: DeletionRow[];
  selected: Set<string>;
  onToggle: (id: string, checked: boolean) => void;
}

/** Registros encontrados: uno por fila (una misma guía puede venir como paquete y como carga). */
export function DeletionResultsTable({ rows, selected, onToggle }: Props) {
  const [open, setOpen] = useState<Set<string>>(new Set());
  const toggleOpen = (id: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });

  return (
    <div className="overflow-x-auto rounded-xl border">
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="bg-muted/50 text-left">
            <th className="w-10 px-3 py-2" />
            <th className="w-8 px-1 py-2" />
            <th className="px-3 py-2 font-medium">Tipo</th>
            <th className="px-3 py-2 font-medium">Guía</th>
            <th className="px-3 py-2 font-medium">Consolidado</th>
            <th className="px-3 py-2 font-medium">Sucursal</th>
            <th className="px-3 py-2 font-medium">Estatus</th>
            <th className="px-3 py-2 font-medium">Alta</th>
            <th className="px-3 py-2 font-medium">Depende de él</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const isSel = selected.has(r.id);
            const isOpen = open.has(r.id);
            return (
              <Fragment key={r.id}>
                <tr className={cn("border-t", r.blockedReason ? "bg-muted/30" : isSel && "bg-red-50/40 dark:bg-red-950/20")}>
                  <td className="px-3 py-2">
                    <Checkbox
                      checked={isSel}
                      disabled={!!r.blockedReason}
                      onCheckedChange={(c) => onToggle(r.id, Boolean(c))}
                      aria-label={`Seleccionar ${r.trackingNumber}`}
                    />
                  </td>
                  <td className="px-1 py-2">
                    <button
                      type="button"
                      className="grid h-6 w-6 place-items-center rounded hover:bg-muted"
                      onClick={() => toggleOpen(r.id)}
                      aria-label={isOpen ? "Ocultar detalle" : "Ver detalle"}
                    >
                      <ChevronRight className={cn("h-4 w-4 transition-transform", isOpen && "rotate-90")} />
                    </button>
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex items-center gap-1.5">
                      <TypeBadge type={r.type} />
                      {!r.active && <span className="whitespace-nowrap text-xs text-muted-foreground">(inactivo)</span>}
                    </div>
                  </td>
                  <td className="px-3 py-2 font-mono text-xs">{r.trackingNumber}</td>
                  <td className="px-3 py-2 font-mono text-xs">{r.consNumber ?? "—"}</td>
                  <td className="whitespace-nowrap px-3 py-2">{r.subsidiaryName ?? "—"}</td>
                  <td className="px-3 py-2">
                    <StatusPill status={r.status} />
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-muted-foreground">{fmtDay(r.createdAt)}</td>
                  <td className="px-3 py-2">
                    {r.blockedReason ? (
                      <span className="inline-flex items-start gap-1 text-xs font-medium text-red-600">
                        <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        {r.blockedReason}
                      </span>
                    ) : (
                      <span className="text-muted-foreground">{r.dependencies}</span>
                    )}
                  </td>
                </tr>
                {isOpen && (
                  <tr className="border-t bg-muted/20">
                    <td />
                    <td />
                    <td colSpan={7} className="px-3 py-2">
                      <RowDetails row={r} />
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
