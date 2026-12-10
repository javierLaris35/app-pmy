"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { format, startOfMonth } from "date-fns";
import { ArchiveX, ArrowLeft, Check, CheckCircle2, History, PackageX, RotateCcw, Search, Trash2, X } from "lucide-react";
import { AppLayout } from "@/components/app-layout";
import { OperationHeader } from "@/components/shared/operation-header";
import { SucursalSelector } from "@/components/sucursal-selector";
import { Button } from "@/components/ui/button";
import { FilterChip } from "@/components/ui/filter-chip";
import { Input } from "@/components/ui/input";
import { withAuth } from "@/hoc/withAuth";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import type { UserRole } from "@/lib/types";
import { copyLabels, money } from "@/lib/package-deletion/groups";
import { executeDeletion, getInactiveConsolidatedCount, previewDeletion, type DeletionPreview, type DeletionResultItem, type PackageType } from "@/lib/services/package-deletion";
import { InactiveConsolidatedView } from "@/components/package-deletion/inactive-consolidated-view";
import { ScanBox } from "@/components/package-deletion/scan-box";
import { DetailPanel, ResultGroups, ScanSummary, TypeBadge } from "@/components/package-deletion/deletion-results";
import { ConfirmDeletionSheet } from "@/components/package-deletion/confirm-deletion-sheet";
import { DeletionHistoryView } from "@/components/package-deletion/deletion-history-view";

const TYPE_LABEL: Record<PackageType, string> = { shipment: "Paquete", charge_shipment: "Guía de carga F2" };
const HISTORY_TYPES = [
  { value: "consolidated", label: "Consolidado" },
  { value: "shipment", label: "Paquete" },
  { value: "charge_shipment", label: "Guía de carga F2" },
];

type View = "search" | "history" | "inactive";

/** `?view=history` (el enlace de la notificación) abre directo el Historial; `?view=inactive`, los dados de baja. */
function ViewFromUrl({ onView }: { onView: (v: View) => void }) {
  const view = useSearchParams().get("view");
  useEffect(() => {
    if (view === "history" || view === "inactive") onView(view);
  }, [view, onView]);
  return null;
}

function EliminarPaquetes() {
  const [view, setView] = useState<View>("search");
  const changeView = useCallback((v: View) => setView(v), []);
  const [inactiveCount, setInactiveCount] = useState<number | null>(null);
  const [historyTypes, setHistoryTypes] = useState<string[]>([]);

  useEffect(() => {
    getInactiveConsolidatedCount().then(setInactiveCount).catch(() => setInactiveCount(null));
  }, []);

  // Búsqueda
  const [types, setTypes] = useState<string[]>([]);
  const [subsidiaryId, setSubsidiaryId] = useState<string>("");
  const [list, setList] = useState<string[]>([]);
  const [preview, setPreview] = useState<DeletionPreview | null>(null);
  const [editing, setEditing] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [activeId, setActiveId] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [results, setResults] = useState<DeletionResultItem[] | null>(null);

  // Historial
  const [from, setFrom] = useState(format(startOfMonth(new Date()), "yyyy-MM-dd"));
  const [to, setTo] = useState(format(new Date(), "yyyy-MM-dd"));
  const [q, setQ] = useState("");

  const allRows = useMemo(() => preview?.rows ?? [], [preview]);
  const rows = useMemo(() => (types.length ? allRows.filter((r) => types.includes(r.type)) : allRows), [allRows, types]);
  const copies = useMemo(() => copyLabels(allRows), [allRows]);
  const selectedRows = useMemo(() => rows.filter((r) => selected.has(r.id)), [rows, selected]);
  const activeRow = rows.find((r) => r.id === activeId) ?? null;

  const typeOptions = (["shipment", "charge_shipment"] as PackageType[]).map((t) => ({
    value: t,
    label: TYPE_LABEL[t],
    count: preview ? allRows.filter((r) => r.type === t).length : undefined,
  }));

  const reset = () => {
    setList([]);
    setPreview(null);
    setSelected(new Set());
    setActiveId(null);
    setResults(null);
    setEditing(false);
  };

  const search = async () => {
    if (!list.length) return toast.error("Escanea o pega al menos una guía.");
    setSearching(true);
    setResults(null);
    try {
      const res = await previewDeletion({ trackingNumbers: list.join("\n"), type: "all", subsidiaryId: subsidiaryId || null });
      setPreview(res);
      setEditing(false);
      setActiveId(null);
      // Se marcan solas las que se pueden borrar; las repetidas las elige el usuario.
      const dup = new Set(res.duplicated.map((d) => d.trackingNumber));
      setSelected(new Set(res.rows.filter((r) => !r.blockedReason && !dup.has(r.trackingNumber)).map((r) => r.id)));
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

  const toggleAll = (checked: boolean) =>
    setSelected((prev) => {
      const next = new Set(prev);
      for (const r of rows) if (!r.blockedReason) checked ? next.add(r.id) : next.delete(r.id);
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
      setActiveId(null);
      if (res.deleted === res.total) toast.success(`Se eliminaron ${res.deleted} registro(s).`);
      else toast.warning(`Se eliminaron ${res.deleted} de ${res.total}. Revisa los que fallaron.`);
    } catch (e: any) {
      toast.error(e?.response?.data?.message || "No se pudo eliminar.");
    } finally {
      setDeleting(false);
    }
  };

  const isHistory = view === "history";
  const isInactive = view === "inactive";
  const inactiveButton = (
    <Button variant="outline" size="sm" className="h-9 gap-2" onClick={() => setView("inactive")}>
      <ArchiveX className="h-4 w-4" />
      Dados de baja
      {!!inactiveCount && <span className="rounded-full bg-red-100 px-1.5 text-xs font-semibold text-red-700">{inactiveCount}</span>}
    </Button>
  );
  const historyButton = (
    <Button variant="outline" size="sm" className="h-9 gap-2" onClick={() => setView("history")}>
      <History className="h-4 w-4" />
      Historial
    </Button>
  );
  const backButton = (
    <Button variant="outline" size="sm" className="h-9 gap-2" onClick={() => setView("search")}>
      <ArrowLeft className="h-4 w-4" />
      Volver a eliminar
    </Button>
  );
  const subsidiaryFilter = (
    <div className="flex items-center gap-1">
      <div className="w-[220px]">
        <SucursalSelector value={subsidiaryId} autoSelectDefault={false} onValueChange={(v) => setSubsidiaryId(typeof v === "string" ? v : "")} />
      </div>
      {subsidiaryId && (
        <Button variant="ghost" size="icon" className="h-9 w-9" onClick={() => setSubsidiaryId("")} aria-label="Todas las sucursales" title="Todas las sucursales">
          <X className="h-4 w-4" />
        </Button>
      )}
    </div>
  );
  const sel = {
    shipments: selectedRows.filter((r) => r.type === "shipment").length,
    charges: selectedRows.filter((r) => r.type === "charge_shipment").length,
    income: selectedRows.reduce((s, r) => s + (r.details.income?.total ?? 0), 0),
  };

  return (
    <AppLayout>
      <Suspense fallback={null}>
        <ViewFromUrl onView={changeView} />
      </Suspense>
      <div className="space-y-4">
        <OperationHeader
          icon={isHistory ? History : isInactive ? ArchiveX : PackageX}
          title={isHistory ? "Historial de eliminados" : isInactive ? "Consolidados dados de baja" : "Eliminar paquetes"}
          description={
            isHistory
              ? "Paquetes, guías de carga y consolidados borrados: quién, cuándo, por qué y su copia"
              : isInactive
                ? "Eliminados antes del borrado definitivo; siguen en la base"
                : "Borra paquetes o guías de carga (F2) y todo lo que depende de ellos"
          }
          titleAccessory={
            <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-medium text-red-700 ring-1 ring-inset ring-red-600/20">
              Superadmin
            </span>
          }
          actions={
            isInactive ? (
              <div className="flex flex-wrap items-center gap-2">
                {backButton}
                {subsidiaryFilter}
                {historyButton}
              </div>
            ) : isHistory ? (
              <div className="flex flex-wrap items-center gap-2">
                {backButton}
                <FilterChip title="Tipo" options={HISTORY_TYPES} selected={historyTypes} onChange={setHistoryTypes} searchable={false} align="end" />
                <div className="relative">
                  <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input className="h-9 w-[220px] pl-8" placeholder="Buscar guía o consolidado…" value={q} onChange={(e) => setQ(e.target.value)} />
                </div>
                <Input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} className="h-9 w-[140px]" aria-label="Desde" />
                <Input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} className="h-9 w-[140px]" aria-label="Hasta" />
                {inactiveButton}
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <FilterChip title="Tipo" options={typeOptions} selected={types} onChange={setTypes} searchable={false} align="end" />
                {subsidiaryFilter}
                {inactiveButton}
                {historyButton}
              </div>
            )
          }
        />

        {isHistory ? (
          <DeletionHistoryView from={from} to={to} q={q} types={historyTypes} />
        ) : isInactive ? (
          <InactiveConsolidatedView subsidiaryId={subsidiaryId} onLoaded={setInactiveCount} onShowHistory={() => setView("history")} />
        ) : results ? (
          <div className="space-y-4">
            {(() => {
              const ok = results.filter((r) => r.ok);
              const annulled = ok.reduce((s, r) => s + (r.summary?.annulledAmount ?? 0), 0);
              const all = ok.length === results.length;
              return (
                <div
                  className={cn(
                    "flex flex-wrap items-center gap-4 rounded-xl border px-5 py-4",
                    all ? "border-emerald-200 bg-emerald-50 dark:border-emerald-900 dark:bg-emerald-950/30" : "border-amber-200 bg-amber-50 dark:border-amber-900 dark:bg-amber-950/30",
                  )}
                >
                  <CheckCircle2 className={cn("h-7 w-7", all ? "text-emerald-600" : "text-amber-600")} />
                  <div className="flex-1">
                    <p className="font-semibold">
                      Se eliminaron {ok.length} de {results.length} registro{results.length === 1 ? "" : "s"}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {annulled > 0 ? `Ingreso anulado: ${money(annulled)} · ` : ""}respaldo guardado en el Historial.
                    </p>
                  </div>
                  <Button variant="outline" className="bg-background" onClick={() => setView("history")}>
                    Ver en Historial
                  </Button>
                  <Button className="gap-2" onClick={reset}>
                    <RotateCcw className="h-4 w-4" />
                    Buscar otras guías
                  </Button>
                </div>
              );
            })()}
            <div className="divide-y overflow-hidden rounded-xl border bg-card">
              {results.map((r) => (
                <div key={r.id} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
                  {r.ok ? (
                    <span className="inline-flex w-32 items-center gap-1 text-emerald-700">
                      <Check className="h-4 w-4" />
                      Eliminado
                    </span>
                  ) : (
                    <span className="inline-flex w-32 items-center gap-1 text-red-600">
                      <X className="h-4 w-4" />
                      No se eliminó
                    </span>
                  )}
                  <span className="font-mono font-semibold">{r.trackingNumber ?? "—"}</span>
                  <TypeBadge type={r.type} />
                  <span className={cn("min-w-0 flex-1", r.ok ? "text-muted-foreground" : "text-red-600")}>
                    {r.ok
                      ? `${r.summary?.dependencies ?? ""}${r.summary?.annulledAmount ? ` · ingreso ${money(r.summary.annulledAmount)} anulado` : ""}`
                      : r.error}
                  </span>
                </div>
              ))}
            </div>
          </div>
        ) : !preview || editing ? (
          <ScanBox list={list} onListChange={setList} onSearch={search} searching={searching} initialShowList={editing} />
        ) : (
          <div className={cn("grid items-start gap-4", activeRow && "lg:grid-cols-[minmax(0,1fr)_400px]")}>
            <div className="min-w-0 space-y-4">
              <ScanSummary preview={preview} rows={allRows} onEdit={() => setEditing(true)} onReset={reset} />
              <ResultGroups
                rows={rows}
                notFound={preview.notFound}
                copies={copies}
                selected={selected}
                activeId={activeId}
                onToggle={toggle}
                onToggleAll={toggleAll}
                onOpen={(id) => setActiveId((cur) => (cur === id ? null : id))}
              />
              {selectedRows.length > 0 && (
                <div className="sticky bottom-4 z-20 flex items-center gap-4 rounded-xl border bg-neutral-900 px-5 py-3 text-white shadow-2xl">
                  <span className="min-w-0 truncate text-sm">
                    <b>
                      {selectedRows.length} seleccionada{selectedRows.length === 1 ? "" : "s"}
                    </b>{" "}
                    <span className="text-white/60">
                      {sel.shipments > 0 && `· ${sel.shipments} paquete${sel.shipments === 1 ? "" : "s"} `}
                      {sel.charges > 0 && `· ${sel.charges} guía${sel.charges === 1 ? "" : "s"} de carga `}
                      {sel.income > 0 && `· ${money(sel.income)} de ingreso se anula`}
                    </span>
                  </span>
                  <Button variant="ghost" className="ml-auto whitespace-nowrap text-white/70 hover:bg-white/10 hover:text-white" onClick={() => setSelected(new Set())}>
                    Quitar selección
                  </Button>
                  <Button variant="destructive" className="shrink-0 gap-2" onClick={() => setConfirmOpen(true)}>
                    <Trash2 className="h-4 w-4" />
                    Eliminar {selectedRows.length}
                  </Button>
                </div>
              )}
            </div>
            {activeRow && (
              <aside className="rounded-xl border bg-card p-5 lg:sticky lg:top-24 lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto">
                <DetailPanel
                  row={activeRow}
                  copy={copies.get(activeRow.id)}
                  selected={selected.has(activeRow.id)}
                  onToggle={(c) => toggle(activeRow.id, c)}
                  onClose={() => setActiveId(null)}
                />
              </aside>
            )}
          </div>
        )}
      </div>

      <ConfirmDeletionSheet open={confirmOpen} rows={selectedRows} busy={deleting} onOpenChange={setConfirmOpen} onConfirm={confirmDeletion} />
    </AppLayout>
  );
}

export default withAuth(EliminarPaquetes, ["superadmin"] as unknown as UserRole[]);
