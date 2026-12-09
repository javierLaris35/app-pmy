"use client";

import { useMemo, useState } from "react";
import { format, startOfMonth } from "date-fns";
import { AlertTriangle, ArrowLeft, Check, CheckCircle2, History, Loader2, PackageSearch, PackageX, RotateCcw, Search, Trash2, X } from "lucide-react";
import { AppLayout } from "@/components/app-layout";
import { OperationHeader } from "@/components/shared/operation-header";
import { SucursalSelector } from "@/components/sucursal-selector";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { withAuth } from "@/hoc/withAuth";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import type { UserRole } from "@/lib/types";
import {
  executeDeletion,
  previewDeletion,
  type DeletionPreview,
  type DeletionResultItem,
  type PackageTypeFilter,
} from "@/lib/services/package-deletion";
import { DeletionResultsTable, TypeBadge } from "@/components/package-deletion/deletion-results-table";
import { ConfirmDeletionDialog } from "@/components/package-deletion/confirm-deletion-dialog";
import { DeletionHistoryView } from "@/components/package-deletion/deletion-history-view";

const TYPE_OPTIONS: { value: PackageTypeFilter; label: string }[] = [
  { value: "all", label: "Todos" },
  { value: "shipment", label: "Paquetes" },
  { value: "charge_shipment", label: "Guías de carga F2" },
];

const countTrackings = (raw: string) => new Set(raw.split(/[\s,;]+/).map((t) => t.trim()).filter(Boolean)).size;

function Metric({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div className="rounded-xl border bg-card p-4">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className={cn("mt-1 text-xl font-semibold", tone)}>{value}</div>
    </div>
  );
}

function EliminarPaquetes() {
  const [view, setView] = useState<"search" | "history">("search");

  // Búsqueda
  const [type, setType] = useState<PackageTypeFilter>("all");
  const [subsidiaryId, setSubsidiaryId] = useState<string>("");
  const [raw, setRaw] = useState("");
  const [preview, setPreview] = useState<DeletionPreview | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [searching, setSearching] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [results, setResults] = useState<DeletionResultItem[] | null>(null);

  // Historial
  const [from, setFrom] = useState(format(startOfMonth(new Date()), "yyyy-MM-dd"));
  const [to, setTo] = useState(format(new Date(), "yyyy-MM-dd"));
  const [q, setQ] = useState("");

  const selectable = useMemo(() => (preview?.rows ?? []).filter((r) => !r.blockedReason), [preview]);
  const selectedRows = useMemo(() => (preview?.rows ?? []).filter((r) => selected.has(r.id)), [preview, selected]);
  const blocked = (preview?.rows ?? []).length - selectable.length;

  const reset = () => {
    setRaw("");
    setPreview(null);
    setSelected(new Set());
    setResults(null);
  };

  const search = async () => {
    if (!countTrackings(raw)) return toast.error("Pega al menos una guía.");
    setSearching(true);
    setResults(null);
    try {
      const res = await previewDeletion({ trackingNumbers: raw, type, subsidiaryId: subsidiaryId || null });
      setPreview(res);
      setSelected(new Set());
      if (!res.rows.length) toast.info("No se encontró ninguna de esas guías.");
    } catch (e: any) {
      toast.error(e?.response?.data?.message || "No se pudo buscar.");
    } finally {
      setSearching(false);
    }
  };

  const toggle = (id: string, checked: boolean) =>
    setSelected((prev) => {
      const next = new Set(prev);
      checked ? next.add(id) : next.delete(id);
      return next;
    });

  const confirmDeletion = async (reason: string) => {
    setDeleting(true);
    try {
      const res = await executeDeletion({ items: selectedRows.map((r) => ({ type: r.type, id: r.id })), reason });
      // El backend no siempre sabe la guía de un fallo: se completa con lo que se mostró.
      const byId = new Map(selectedRows.map((r) => [r.id, r]));
      setResults(res.results.map((r) => ({ ...r, trackingNumber: r.trackingNumber ?? byId.get(r.id)?.trackingNumber ?? null })));
      setConfirmOpen(false);
      setSelected(new Set());
      if (res.deleted === res.total) toast.success(`Se eliminaron ${res.deleted} registro(s).`);
      else toast.warning(`Se eliminaron ${res.deleted} de ${res.total}. Revisa los que fallaron.`);
    } catch (e: any) {
      toast.error(e?.response?.data?.message || "No se pudo eliminar.");
    } finally {
      setDeleting(false);
    }
  };

  const isHistory = view === "history";

  return (
    <AppLayout>
      <div className="space-y-4">
        <OperationHeader
          icon={isHistory ? History : PackageX}
          title={isHistory ? "Historial de paquetes eliminados" : "Eliminar paquetes"}
          description={
            isHistory
              ? "Quién eliminó qué, cuándo y por qué, con el respaldo de cada registro"
              : "Borra paquetes o guías de carga (F2) y todo lo que depende de ellos"
          }
          titleAccessory={
            <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-medium text-red-700 ring-1 ring-inset ring-red-600/20">
              Superadmin
            </span>
          }
          actions={
            isHistory ? (
              <div className="flex flex-wrap items-center gap-2">
                <Button variant="outline" size="sm" className="h-9 gap-2" onClick={() => setView("search")}>
                  <ArrowLeft className="h-4 w-4" />
                  Volver a eliminar
                </Button>
                <div className="relative">
                  <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input className="h-9 w-[220px] pl-8" placeholder="Buscar guía o consolidado…" value={q} onChange={(e) => setQ(e.target.value)} />
                </div>
                <Input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} className="h-9 w-[140px]" aria-label="Desde" />
                <Input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} className="h-9 w-[140px]" aria-label="Hasta" />
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex h-9 items-center rounded-md border bg-muted p-1 text-sm">
                  {TYPE_OPTIONS.map((o) => (
                    <button
                      key={o.value}
                      type="button"
                      onClick={() => setType(o.value)}
                      className={cn("rounded-sm px-3 py-1", type === o.value ? "bg-background font-medium shadow-sm" : "text-muted-foreground hover:text-foreground")}
                    >
                      {o.label}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-1">
                  <div className="w-[220px]">
                    <SucursalSelector
                      value={subsidiaryId}
                      autoSelectDefault={false}
                      onValueChange={(v) => setSubsidiaryId(typeof v === "string" ? v : "")}
                    />
                  </div>
                  {subsidiaryId && (
                    <Button variant="ghost" size="icon" className="h-9 w-9" onClick={() => setSubsidiaryId("")} aria-label="Todas las sucursales" title="Todas las sucursales">
                      <X className="h-4 w-4" />
                    </Button>
                  )}
                </div>
                <Button variant="outline" size="sm" className="h-9 gap-2" onClick={() => setView("history")}>
                  <History className="h-4 w-4" />
                  Historial
                </Button>
              </div>
            )
          }
        />

        {isHistory ? (
          <DeletionHistoryView from={from} to={to} q={q} />
        ) : (
          <>
            <div className="grid gap-4 lg:grid-cols-[minmax(0,420px)_1fr]">
              <div className="rounded-xl border bg-card p-4">
                <label htmlFor="guias" className="text-sm font-medium">
                  Guías a buscar
                </label>
                <p className="mt-0.5 text-xs text-muted-foreground">Una por línea o separadas por coma. Puedes pegar desde Excel.</p>
                <Textarea
                  id="guias"
                  rows={5}
                  className="mt-2 font-mono"
                  placeholder={"385578335630\n399812047766"}
                  value={raw}
                  onChange={(e) => setRaw(e.target.value)}
                  onKeyDown={(e) => (e.ctrlKey || e.metaKey) && e.key === "Enter" && search()}
                />
                <div className="mt-3 flex items-center justify-between">
                  <span className="text-xs text-muted-foreground">
                    {countTrackings(raw)} guía{countTrackings(raw) === 1 ? "" : "s"}
                  </span>
                  <div className="flex gap-2">
                    <Button variant="ghost" onClick={reset} disabled={searching || deleting}>
                      Limpiar
                    </Button>
                    <Button className="gap-2" onClick={search} disabled={searching || deleting}>
                      {searching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
                      Buscar
                    </Button>
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <Metric label="Guías buscadas" value={preview ? String(preview.searched) : "—"} />
                <Metric label="Registros encontrados" value={preview ? String(preview.rows.length) : "—"} />
                <Metric label="Bloqueados" value={preview ? String(blocked) : "—"} tone={blocked ? "text-red-600" : undefined} />
                <Metric label="No encontradas" value={preview ? String(preview.notFound.length) : "—"} tone={preview?.notFound.length ? "text-amber-600" : undefined} />
              </div>
            </div>

            {results ? (
              <div className="space-y-3">
                {(() => {
                  const ok = results.filter((r) => r.ok).length;
                  return (
                    <div
                      className={cn(
                        "flex items-start gap-2 rounded-xl border px-4 py-3 text-sm",
                        ok === results.length ? "border-emerald-200 bg-emerald-50 text-emerald-900" : "border-amber-200 bg-amber-50 text-amber-900",
                      )}
                    >
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                      <div>
                        <strong>
                          {ok} de {results.length}
                        </strong>{" "}
                        registros eliminados. Se respaldaron en el Historial.{" "}
                        <button type="button" className="font-medium underline" onClick={() => setView("history")}>
                          Ver historial
                        </button>
                      </div>
                    </div>
                  );
                })()}
                <div className="overflow-x-auto rounded-xl border">
                  <table className="w-full border-collapse text-sm">
                    <thead>
                      <tr className="bg-muted/50 text-left">
                        <th className="px-3 py-2 font-medium">Resultado</th>
                        <th className="px-3 py-2 font-medium">Tipo</th>
                        <th className="px-3 py-2 font-medium">Guía</th>
                        <th className="px-3 py-2 font-medium">Qué se borró</th>
                      </tr>
                    </thead>
                    <tbody>
                      {results.map((r) => (
                        <tr key={r.id} className="border-t">
                          <td className="whitespace-nowrap px-3 py-2">
                            {r.ok ? (
                              <span className="inline-flex items-center gap-1 text-emerald-700">
                                <Check className="h-4 w-4" />
                                Eliminado
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-red-600">
                                <X className="h-4 w-4" />
                                No se eliminó
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2">
                            <TypeBadge type={r.type} />
                          </td>
                          <td className="px-3 py-2 font-mono text-xs">{r.trackingNumber ?? "—"}</td>
                          <td className={cn("px-3 py-2", r.ok ? "text-muted-foreground" : "text-red-600")}>
                            {r.ok
                              ? `${r.summary?.dependencies ?? ""}${r.summary?.annulledAmount ? ` · ingreso ${r.summary.annulledAmount.toLocaleString("es-MX", { style: "currency", currency: "MXN" })} anulado` : ""}`
                              : r.error}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="flex justify-end">
                  <Button variant="outline" className="gap-2" onClick={reset}>
                    <RotateCcw className="h-4 w-4" />
                    Nueva búsqueda
                  </Button>
                </div>
              </div>
            ) : !preview ? (
              <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed py-16 text-center">
                <PackageSearch className="h-8 w-8 text-muted-foreground" />
                <p className="text-sm font-medium">Pega las guías y presiona Buscar</p>
                <p className="max-w-md text-xs text-muted-foreground">
                  Verás cada registro que coincide (paquete o guía de carga), con todo lo que depende de él, antes de eliminar nada.
                </p>
              </div>
            ) : (
              preview.rows.length > 0 && (
                <div className="space-y-3">
                  {(preview.duplicated.length > 0 || preview.notFound.length > 0) && (
                    <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                      <div className="space-y-1">
                        {preview.duplicated.map((d) => (
                          <div key={d.trackingNumber}>
                            La guía <span className="font-mono font-medium">{d.trackingNumber}</span> aparece <strong>{d.count} veces</strong>. Elige cuál
                            registro eliminar.
                          </div>
                        ))}
                        {preview.notFound.length > 0 && (
                          <div className="text-amber-700 dark:text-amber-300">
                            No encontradas: <span className="font-mono">{preview.notFound.join(", ")}</span>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="flex items-center gap-2 text-sm text-muted-foreground">
                      <Checkbox
                        checked={selectable.length > 0 && selectable.every((r) => selected.has(r.id))}
                        disabled={!selectable.length}
                        onCheckedChange={(c) => setSelected(c ? new Set(selectable.map((r) => r.id)) : new Set())}
                      />
                      Seleccionar todos los que se pueden eliminar
                    </label>
                    <Button variant="destructive" className="gap-2" disabled={!selectedRows.length} onClick={() => setConfirmOpen(true)}>
                      <Trash2 className="h-4 w-4" />
                      Eliminar seleccionados ({selectedRows.length})
                    </Button>
                  </div>

                  <DeletionResultsTable rows={preview.rows} selected={selected} onToggle={toggle} />
                  <p className="text-xs text-muted-foreground">
                    Se elimina el registro y todo lo que depende de él. Su ingreso se anula (no se borra) y todo queda respaldado en el Historial.
                  </p>
                </div>
              )
            )}
          </>
        )}
      </div>

      <ConfirmDeletionDialog open={confirmOpen} rows={selectedRows} busy={deleting} onOpenChange={setConfirmOpen} onConfirm={confirmDeletion} />
    </AppLayout>
  );
}

export default withAuth(EliminarPaquetes, ["superadmin"] as unknown as UserRole[]);
