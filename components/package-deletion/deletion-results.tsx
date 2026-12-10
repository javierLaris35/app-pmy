"use client";

import { format } from "date-fns";
import { ArrowUpRight, Boxes, CheckCircle2, ChevronRight, Copy, Lock, Package, Plus, ScanBarcode, SearchX, ShieldCheck, Trash2, X } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { StatusPill } from "@/components/shared/status-pill";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import { getStatusBadge } from "@/utils/shipment-status.utils";
import { deleteGroups, money } from "@/lib/package-deletion/groups";
import type { DeletionPreview, DeletionRow, PackageType } from "@/lib/services/package-deletion";

const fmtDay = (d?: string | null) => (d ? format(new Date(d), "dd/MM/yyyy") : "—");
const fmtShort = (d?: string | null) => (d ? format(new Date(d), "dd/MM HH:mm") : "—");

export function TypeBadge({ type }: { type: PackageType | "consolidated" }) {
  if (type === "consolidated") {
    return <span className="whitespace-nowrap rounded px-1.5 py-0.5 text-[11px] font-medium bg-violet-50 text-violet-700 dark:bg-violet-950/40 dark:text-violet-300">Consolidado</span>;
  }
  return type === "charge_shipment" ? (
    <span className="whitespace-nowrap rounded px-1.5 py-0.5 text-[11px] font-medium bg-orange-50 text-orange-700 dark:bg-orange-950/40 dark:text-orange-300">Guía de carga F2</span>
  ) : (
    <span className="whitespace-nowrap rounded px-1.5 py-0.5 text-[11px] font-medium bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300">Paquete</span>
  );
}

function CopyTag({ label }: { label?: string }) {
  if (!label) return null;
  return <span className="whitespace-nowrap rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-medium text-amber-800 dark:bg-amber-950/50 dark:text-amber-200">{label}</span>;
}

// ───────────── Resumen de la búsqueda (escáner compacto) ─────────────

export function ScanSummary({ preview, rows, onEdit, onReset }: { preview: DeletionPreview; rows: DeletionRow[]; onEdit: () => void; onReset: () => void }) {
  const ok = rows.filter((r) => !r.blockedReason).length;
  const blocked = rows.length - ok;
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl border bg-card px-3 py-2.5 shadow-sm">
      <span className="grid h-8 w-8 place-items-center rounded-lg bg-red-50 text-primary dark:bg-red-950/40">
        <ScanBarcode className="h-4 w-4" />
      </span>
      <span className="text-sm">
        Buscaste <b>{preview.searched} guía{preview.searched === 1 ? "" : "s"}</b>
      </span>
      <span className="mx-1 h-5 w-px bg-border" />
      <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-sm font-medium text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
        <CheckCircle2 className="h-3.5 w-3.5" />
        {ok} se pueden eliminar
      </span>
      {blocked > 0 && (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-red-50 px-2.5 py-0.5 text-sm font-medium text-red-700 dark:bg-red-950/40 dark:text-red-300">
          <Lock className="h-3.5 w-3.5" />
          {blocked} bloqueada{blocked === 1 ? "" : "s"}
        </span>
      )}
      {preview.notFound.length > 0 && (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-0.5 text-sm font-medium text-amber-700 dark:bg-amber-950/40 dark:text-amber-300">
          <SearchX className="h-3.5 w-3.5" />
          {preview.notFound.length} no encontrada{preview.notFound.length === 1 ? "" : "s"}
        </span>
      )}
      <Button variant="outline" size="sm" className="ml-auto gap-1.5" onClick={onEdit}>
        <Plus className="h-4 w-4" />
        Agregar o quitar guías
      </Button>
      <Button variant="ghost" size="sm" className="text-muted-foreground" onClick={onReset}>
        Nueva búsqueda
      </Button>
    </div>
  );
}

// ───────────── Grupos de resultados ─────────────

interface GroupsProps {
  rows: DeletionRow[];
  notFound: string[];
  copies: Map<string, string>;
  selected: Set<string>;
  activeId: string | null;
  onToggle: (id: string, checked: boolean) => void;
  onToggleAll: (checked: boolean) => void;
  onOpen: (id: string) => void;
}

function RowLine({ row, copy }: { row: DeletionRow; copy?: string }) {
  return (
    <div className="min-w-0 flex-1">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-mono text-[15px] font-semibold">{row.trackingNumber}</span>
        <TypeBadge type={row.type} />
        <CopyTag label={copy} />
        {!row.active && <span className="text-xs text-muted-foreground">(inactivo)</span>}
      </div>
      <p className="mt-0.5 text-xs text-muted-foreground">
        Consolidado <span className="font-mono">{row.consNumber ?? "—"}</span> · {row.subsidiaryName ?? "Sin sucursal"} · {getStatusBadge(row.status ?? "").label ?? row.status ?? "—"}{" "}
        {fmtDay(row.createdAt)}
      </p>
    </div>
  );
}

export function ResultGroups({ rows, notFound, copies, selected, activeId, onToggle, onToggleAll, onOpen }: GroupsProps) {
  const ready = rows.filter((r) => !r.blockedReason);
  const blocked = rows.filter((r) => r.blockedReason);
  const allOn = ready.length > 0 && ready.every((r) => selected.has(r.id));

  const copyNotFound = async () => {
    try {
      await navigator.clipboard.writeText(notFound.join("\n"));
      toast.success("Copiadas.");
    } catch {
      toast.error("No se pudo copiar.");
    }
  };

  return (
    <div className="space-y-4">
      {ready.length > 0 && (
        <div className="overflow-hidden rounded-xl border bg-card">
          <label className="flex cursor-pointer items-center gap-3 border-b bg-muted/40 px-4 py-2.5">
            <Checkbox checked={allOn} onCheckedChange={(c) => onToggleAll(Boolean(c))} aria-label="Seleccionar todas las que se pueden eliminar" />
            <span className="text-sm font-semibold">Se pueden eliminar</span>
            <span className="text-xs text-muted-foreground">{ready.length}</span>
          </label>
          <div className="divide-y">
            {ready.map((r) => (
              <div
                key={r.id}
                role="button"
                tabIndex={0}
                onClick={() => onOpen(r.id)}
                onKeyDown={(e) => e.key === "Enter" && onOpen(r.id)}
                className={cn("flex cursor-pointer items-start gap-4 px-4 py-3.5 hover:bg-muted/30", activeId === r.id && "bg-red-50/60 ring-2 ring-inset ring-primary/50 dark:bg-red-950/20")}
              >
                <span className="pt-1" onClick={(e) => e.stopPropagation()}>
                  <Checkbox checked={selected.has(r.id)} onCheckedChange={(c) => onToggle(r.id, Boolean(c))} aria-label={`Seleccionar ${r.trackingNumber}`} />
                </span>
                <div className="min-w-0 flex-1">
                  <RowLine row={r} copy={copies.get(r.id)} />
                  <p className="mt-1 text-sm text-muted-foreground">
                    Se borra con: <span className="text-foreground">{r.dependencies || "nada más"}</span>
                    {r.details.income && <span className="text-amber-700 dark:text-amber-400"> · ingreso {money(r.details.income.total)} se anula</span>}
                  </p>
                </div>
                <ChevronRight className="mt-1 h-4 w-4 text-muted-foreground" />
              </div>
            ))}
          </div>
        </div>
      )}

      {blocked.length > 0 && (
        <div className="overflow-hidden rounded-xl border border-red-200 bg-red-50/40 dark:border-red-900 dark:bg-red-950/20">
          <div className="flex items-center gap-2 border-b border-red-200 px-4 py-2.5 text-sm font-semibold text-red-800 dark:border-red-900 dark:text-red-300">
            <Lock className="h-4 w-4" />
            No se pueden eliminar todavía <span className="font-normal opacity-70">{blocked.length}</span>
          </div>
          <div className="divide-y divide-red-200 dark:divide-red-900">
            {blocked.map((r) => (
              <div
                key={r.id}
                role="button"
                tabIndex={0}
                onClick={() => onOpen(r.id)}
                onKeyDown={(e) => e.key === "Enter" && onOpen(r.id)}
                className={cn("flex cursor-pointer items-start gap-4 px-4 py-3.5 hover:bg-red-50 dark:hover:bg-red-950/30", activeId === r.id && "ring-2 ring-inset ring-primary/50")}
              >
                <div className="min-w-0 flex-1">
                  <RowLine row={r} copy={copies.get(r.id)} />
                  <p className="mt-1 text-sm text-red-700 dark:text-red-400">{r.blockedReason}</p>
                </div>
                <ChevronRight className="mt-1 h-4 w-4 text-muted-foreground" />
              </div>
            ))}
          </div>
        </div>
      )}

      {notFound.length > 0 && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50/50 px-4 py-3 text-sm dark:border-amber-900 dark:bg-amber-950/20">
          <SearchX className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
          <span className="text-amber-900 dark:text-amber-200">
            No existe{notFound.length === 1 ? "" : "n"} en el sistema: <span className="font-mono font-medium">{notFound.join(", ")}</span>
          </span>
          <button type="button" className="ml-auto inline-flex shrink-0 items-center gap-1 text-xs text-amber-800 hover:underline dark:text-amber-300" onClick={copyNotFound}>
            <Copy className="h-3.5 w-3.5" />
            Copiar
          </button>
        </div>
      )}
    </div>
  );
}

// ───────────── Ficha de la guía ─────────────

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="rounded-lg bg-muted/50 p-2">
      <p className="text-muted-foreground">{label}</p>
      <div className="font-medium">{children}</div>
    </div>
  );
}

export function DetailPanel({
  row,
  copy,
  selected,
  onToggle,
  onClose,
}: {
  row: DeletionRow;
  copy?: string;
  selected: boolean;
  onToggle: (checked: boolean) => void;
  onClose: () => void;
}) {
  const d = row.details;
  const groups = deleteGroups([row]);
  const isCharge = row.type === "charge_shipment";
  const blocked = !!row.blockedReason;
  const Icon = blocked ? Lock : isCharge ? Boxes : Package;
  const events = d.recentEvents ?? (d.lastEvent ? [d.lastEvent] : []);

  return (
    <div>
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-3">
          <div
            className={cn(
              "grid h-10 w-10 place-items-center rounded-xl",
              blocked ? "bg-red-50 text-red-700" : isCharge ? "bg-orange-50 text-orange-700" : "bg-blue-50 text-blue-700",
            )}
          >
            <Icon className="h-5 w-5" />
          </div>
          <div>
            <p className="font-mono text-lg font-semibold leading-tight">{row.trackingNumber}</p>
            <p className="text-xs text-muted-foreground">
              {isCharge ? "Guía de carga F2" : "Paquete"}
              {copy ? ` · ${copy.replace("Repetida · ", "")}` : ""}
            </p>
          </div>
        </div>
        <Button variant="ghost" size="icon" className="h-8 w-8" onClick={onClose} aria-label="Cerrar ficha">
          <X className="h-4 w-4" />
        </Button>
      </div>

      {blocked && (
        <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-900 dark:border-red-900 dark:bg-red-950/30 dark:text-red-200">
          <p className="font-semibold">No se puede eliminar todavía</p>
          <p className="mt-1">
            <b>Por qué:</b> {row.blockedReason}
          </p>
          {(d.devolutions ?? []).length > 0 && (
            <>
              <p className="mt-1">
                <b>Cómo arreglarlo:</b> deshaz la devolución y vuelve a buscar la guía.
              </p>
              <Button asChild variant="outline" className="mt-3 w-full gap-1.5 border-red-200 bg-background text-red-700 hover:bg-red-50 hover:text-red-700">
                <Link href="/operaciones/devoluciones" target="_blank">
                  Ir a Devoluciones
                  <ArrowUpRight className="h-4 w-4" />
                </Link>
              </Button>
            </>
          )}
        </div>
      )}

      <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
        <Field label="Consolidado">
          <span className="font-mono">{row.consNumber ?? "—"}</span>
        </Field>
        <Field label="Sucursal">{row.subsidiaryName ?? "—"}</Field>
        <Field label="Estatus">
          <StatusPill status={row.status} />
        </Field>
        <Field label="Alta">{fmtDay(row.createdAt)}</Field>
      </div>

      {!blocked && (
        <>
          <div className="mt-4 rounded-xl border p-3">
            <p className="flex items-center gap-2 text-sm font-semibold text-red-700 dark:text-red-400">
              <Trash2 className="h-4 w-4" />
              Se borra
            </p>
            {groups.length ? (
              <ul className="mt-2 space-y-1.5 text-sm">
                {groups.map(([label, n]) => (
                  <li key={label} className="flex justify-between">
                    <span>{label}</span>
                    <b>{n}</b>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-muted-foreground">Solo la guía; no tiene nada más.</p>
            )}
          </div>

          {((d.dispatches ?? []).length > 0 || (d.closures ?? []).length > 0 || (d.inventories ?? []).length > 0 || d.income) && (
            <div className="mt-3 rounded-xl border p-3">
              <p className="flex items-center gap-2 text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                <ShieldCheck className="h-4 w-4" />
                Se conserva
              </p>
              <ul className="mt-2 space-y-2 text-sm">
                {(d.dispatches ?? []).map((s) => (
                  <li key={s.id}>
                    <b>
                      Salida <span className="font-mono">{s.trackingNumber}</span>
                    </b>
                    <br />
                    <span className="text-xs text-muted-foreground">
                      {fmtDay(s.routeDate ?? s.createdAt)}
                      {s.drivers ? ` · ${s.drivers}` : ""}
                      {s.status ? ` · ${s.status}` : ""} — solo pierde esta guía
                    </span>
                  </li>
                ))}
                {(d.closures ?? []).map((c) => (
                  <li key={c.id}>
                    <b>Cierre de ruta</b> <span className="text-xs text-muted-foreground">{fmtDay(c.closeDate)} — solo pierde el renglón</span>
                  </li>
                ))}
                {(d.inventories ?? []).map((i) => (
                  <li key={i.id}>
                    <b>Inventario {i.folio ? <span className="font-mono">{i.folio}</span> : ""}</b>{" "}
                    <span className="text-xs text-muted-foreground">{fmtDay(i.date)}</span>
                  </li>
                ))}
                {d.income && (
                  <li>
                    <b>Ingreso {money(d.income.total)}</b> <span className="text-amber-700 dark:text-amber-400">→ queda anulado</span>
                  </li>
                )}
              </ul>
            </div>
          )}
        </>
      )}

      {events.length > 0 && (
        <div className="mt-3 rounded-xl border p-3">
          <p className="text-sm font-semibold">Últimos movimientos</p>
          <ol className="mt-2 space-y-1.5 border-l pl-3 text-sm">
            {events.map((e, i) => (
              <li key={i}>
                <span className="text-xs text-muted-foreground">{fmtShort(e.timestamp)}</span> · {getStatusBadge(e.status).label ?? e.status}
                {e.exceptionCode ? ` (${e.exceptionCode})` : ""}
              </li>
            ))}
          </ol>
        </div>
      )}

      {!blocked && (
        <label className="mt-4 flex cursor-pointer items-center gap-2 rounded-lg border-2 border-primary/40 bg-red-50/40 px-3 py-2.5 text-sm font-medium dark:bg-red-950/20">
          <Checkbox checked={selected} onCheckedChange={(c) => onToggle(Boolean(c))} />
          Incluir en la eliminación
        </label>
      )}
    </div>
  );
}
