"use client";

import { useEffect, useMemo, useState } from "react";
import { format } from "date-fns";
import { AlertTriangle, Check, CheckCircle2, Info, Loader2, Trash2, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import { getInactiveConsolidated, purgeConsolidated, type InactiveConsolidated } from "@/lib/services/package-deletion";
import { buildReason } from "./confirm-deletion-sheet";
import { DevolutionResolver, resolutionSummary, suggestedResolutions, type Resolutions } from "@/components/approvals/devolution-resolver";

const MIN_REASON = 10;
const OTHER = "Otro";
const REASONS = ["Purga de dados de baja", OTHER];
const n = (x: number) => x.toLocaleString("es-MX");
const money = (x: number) => x.toLocaleString("es-MX", { style: "currency", currency: "MXN" });

const guides = (c: InactiveConsolidated) =>
  [c.counts.shipments && `${n(c.counts.shipments)} guías`, c.counts.chargeShipments && `${n(c.counts.chargeShipments)} F2`].filter(Boolean).join(" · ") || "0";

/**
 * Consolidados dados de baja (active = 0) que siguen en la base: se eligen y se purgan
 * (borrado definitivo con copia en el Historial). Las devoluciones activas se resuelven aquí mismo
 * (moverlas a donde vive hoy la guía o borrarlas) antes de purgar.
 * `subsidiaryId` filtra por sucursal (vacío = todas).
 */
export function InactiveConsolidatedView({ subsidiaryId, onLoaded, onShowHistory }: {
  subsidiaryId: string;
  onLoaded?: (count: number) => void;
  onShowHistory: () => void;
}) {
  const [items, setItems] = useState<InactiveConsolidated[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ ok: number; total: number; guides: number; errors: string[] } | null>(null);
  const [resolved, setResolved] = useState<Record<string, Resolutions>>({});
  const [resolving, setResolving] = useState<InactiveConsolidated | null>(null);
  const needsResolution = (c: InactiveConsolidated) => c.devolutions.length > 0 && !resolved[c.consolidatedId];

  const load = () => {
    setError(null);
    getInactiveConsolidated()
      .then((list) => {
        setItems(list);
        onLoaded?.(list.length);
        // Se marcan solos los que se pueden purgar sin avisos.
        setSelected(new Set(list.filter((c) => !c.devolutions.length && !c.warnings.length).map((c) => c.consolidatedId)));
      })
      .catch(() => setError("No se pudieron cargar los consolidados dados de baja."));
  };
  useEffect(load, []); // eslint-disable-line react-hooks/exhaustive-deps

  const rows = useMemo(() => (items ?? []).filter((c) => !subsidiaryId || c.subsidiaryId === subsidiaryId), [items, subsidiaryId]);
  const chosen = rows.filter((c) => selected.has(c.consolidatedId));
  const selectable = rows.filter((c) => !needsResolution(c));
  const allOn = selectable.length > 0 && selectable.every((c) => selected.has(c.consolidatedId));
  const totalGuides = chosen.reduce((s, c) => s + c.counts.shipments + c.counts.chargeShipments, 0);

  const toggle = (id: string, on: boolean) =>
    setSelected((prev) => {
      const next = new Set(prev);
      on ? next.add(id) : next.delete(id);
      return next;
    });

  const purge = async (reason: string) => {
    setBusy(true);
    try {
      const devolutions = Object.assign({}, ...chosen.map((c) => resolved[c.consolidatedId] ?? {}));
      const res = await purgeConsolidated({ ids: chosen.map((c) => c.consolidatedId), reason, devolutions });
      const byId = new Map(chosen.map((c) => [c.consolidatedId, c]));
      const okIds = res.results.filter((r) => r.ok).map((r) => r.id);
      setDone({
        ok: res.deleted,
        total: res.total,
        guides: okIds.reduce((s, id) => s + (byId.get(id)?.counts.shipments ?? 0) + (byId.get(id)?.counts.chargeShipments ?? 0), 0),
        errors: res.results.filter((r) => !r.ok).map((r) => `${byId.get(r.id)?.consNumber ?? r.id}: ${r.error}`),
      });
      setConfirmOpen(false);
      setItems((prev) => (prev ?? []).filter((c) => !okIds.includes(c.consolidatedId)));
      onLoaded?.((items?.length ?? 0) - okIds.length);
      setSelected(new Set());
      if (res.deleted === res.total) toast.success(`Se purgaron ${res.deleted} consolidado(s).`);
      else toast.warning(`Se purgaron ${res.deleted} de ${res.total}. Revisa los que fallaron.`);
    } catch (e: any) {
      toast.error(e?.response?.data?.message || "No se pudo purgar.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex items-start gap-3 rounded-xl border bg-muted/30 px-4 py-3 text-sm">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
        <p className="text-muted-foreground">
          Consolidados que se eliminaron <strong className="text-foreground">antes</strong> del borrado definitivo: ya no se ven en ninguna pantalla, pero siguen en la base con
          sus guías. Al purgarlos se guarda una copia en el Historial y se borran de verdad.
        </p>
      </div>

      {done && (
        <div className={cn("flex flex-wrap items-center gap-4 rounded-xl border px-5 py-4", done.ok === done.total ? "border-emerald-200 bg-emerald-50 dark:border-emerald-900 dark:bg-emerald-950/30" : "border-amber-200 bg-amber-50 dark:border-amber-900 dark:bg-amber-950/30")}>
          <CheckCircle2 className={cn("h-7 w-7", done.ok === done.total ? "text-emerald-600" : "text-amber-600")} />
          <div className="min-w-0 flex-1">
            <p className="font-semibold">
              Se purgaron {done.ok} de {done.total} consolidado{done.total === 1 ? "" : "s"} y {n(done.guides)} guías
            </p>
            <p className="text-sm text-muted-foreground">La copia de cada uno quedó en el Historial. Se avisó en la campana a los superadmins y a los admins de cada sucursal.</p>
            {done.errors.map((e) => <p key={e} className="text-sm text-red-600">{e}</p>)}
          </div>
          <Button variant="outline" className="bg-background" onClick={onShowHistory}>Ver en Historial</Button>
        </div>
      )}

      {error && <p className="text-sm text-rose-600">{error}</p>}

      <div className="relative overflow-x-auto rounded-xl border bg-card">
        {!items && !error && (
          <div className="grid place-items-center py-16 text-muted-foreground">
            <Loader2 className="h-5 w-5 animate-spin" />
            <span className="mt-2 text-sm">Revisando qué tiene cada consolidado…</span>
          </div>
        )}
        {items && (
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
              <tr>
                <th className="w-10 px-4 py-2.5">
                  <Checkbox checked={allOn} disabled={!selectable.length} onCheckedChange={(v) => setSelected(new Set(v ? selectable.map((c) => c.consolidatedId) : []))} aria-label="Elegir todos" />
                </th>
                <th className="px-2 py-2.5 font-medium">Consolidado</th>
                <th className="px-4 py-2.5 font-medium">Sucursal</th>
                <th className="px-4 py-2.5 font-medium">Fecha</th>
                <th className="px-4 py-2.5 font-medium">Dado de baja</th>
                <th className="px-4 py-2.5 text-right font-medium">Guías</th>
                <th className="px-4 py-2.5 font-medium">Se puede purgar</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {rows.map((c) => (
                <tr key={c.consolidatedId} className={cn(needsResolution(c) && "bg-amber-50/40 dark:bg-amber-950/10")}>
                  <td className="px-4 py-3">
                    <Checkbox checked={selected.has(c.consolidatedId)} disabled={needsResolution(c)} onCheckedChange={(v) => toggle(c.consolidatedId, !!v)} aria-label={`Elegir ${c.consNumber}`} />
                  </td>
                  <td className="whitespace-nowrap px-2 py-3 font-mono font-medium">{c.consNumber}</td>
                  <td className="px-4 py-3">{c.subsidiaryName ?? "—"}</td>
                  <td className="whitespace-nowrap px-4 py-3">{c.date ? format(new Date(`${c.date}T12:00:00`), "dd/MM/yyyy") : "—"}</td>
                  <td className="whitespace-nowrap px-4 py-3">{c.removedAt ? `${format(new Date(c.removedAt), "dd/MM")} · ${c.removedBy ?? "—"}` : "Sin registro"}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-right">{guides(c)}</td>
                  <td className="px-4 py-3 text-xs font-medium">
                    {c.devolutions.length > 0 ? (
                      resolved[c.consolidatedId] ? (
                        <span className="inline-flex items-start gap-1 text-emerald-700">
                          <Check className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                          <span>
                            Listo · {resolutionSummary(c.devolutions, resolved[c.consolidatedId]).join(" · ")}{" "}
                            <button type="button" className="font-semibold underline" onClick={() => setResolving(c)}>Cambiar</button>
                          </span>
                        </span>
                      ) : (
                        <span className="inline-flex flex-wrap items-center gap-2 text-amber-700">
                          <Undo2 className="h-3.5 w-3.5" />
                          {c.devolutions.length} {c.devolutions.length === 1 ? "devolución activa" : "devoluciones activas"}
                          <Button size="sm" variant="outline" className="h-7 border-amber-300 bg-amber-50 px-2 text-xs font-semibold text-amber-800 hover:bg-amber-100" onClick={() => setResolving(c)}>
                            Resolver aquí
                          </Button>
                        </span>
                      )
                    ) : c.warnings.length ? (
                      <span className="inline-flex items-start gap-1 text-amber-700"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />Sí · {c.warnings.join(" ")}</span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-emerald-700"><CheckCircle2 className="h-3.5 w-3.5" />Sí</span>
                    )}
                  </td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center text-muted-foreground">No hay consolidados dados de baja. La base está limpia.</td>
                </tr>
              )}
            </tbody>
          </table>
        )}
      </div>

      {chosen.length > 0 && (
        <div className="sticky bottom-4 z-20 flex items-center gap-4 rounded-xl border bg-neutral-900 px-5 py-3 text-white shadow-2xl">
          <span className="min-w-0 truncate text-sm">
            <b>{chosen.length} consolidado{chosen.length === 1 ? "" : "s"} seleccionado{chosen.length === 1 ? "" : "s"}</b>{" "}
            <span className="text-white/60">· {n(totalGuides)} guías</span>
          </span>
          <Button variant="ghost" className="ml-auto whitespace-nowrap text-white/70 hover:bg-white/10 hover:text-white" onClick={() => setSelected(new Set())}>
            Quitar selección
          </Button>
          <Button variant="destructive" className="shrink-0 gap-2" onClick={() => setConfirmOpen(true)}>
            <Trash2 className="h-4 w-4" />
            Purgar seleccionados
          </Button>
        </div>
      )}

      <ResolveSheet
        item={resolving}
        initial={resolving ? resolved[resolving.consolidatedId] : undefined}
        onClose={() => setResolving(null)}
        onApply={(id, value) => {
          setResolved((prev) => ({ ...prev, [id]: value }));
          toggle(id, true);
          setResolving(null);
        }}
      />

      <PurgeSheet open={confirmOpen} items={chosen} resolved={resolved} busy={busy} onOpenChange={setConfirmOpen} onConfirm={purge} />
    </div>
  );
}

function ResolveSheet({ item, initial, onClose, onApply }: {
  item: InactiveConsolidated | null;
  initial?: Resolutions;
  onClose: () => void;
  onApply: (consolidatedId: string, value: Resolutions) => void;
}) {
  const [value, setValue] = useState<Resolutions>({});
  useEffect(() => {
    if (item) setValue(initial ?? suggestedResolutions(item.devolutions));
  }, [item]); // eslint-disable-line react-hooks/exhaustive-deps

  const devs = item?.devolutions ?? [];
  const complete = devs.every((d) => value[d.id]);
  const moves = devs.filter((d) => value[d.id]?.action === "move").length;

  return (
    <Sheet open={!!item} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="right" className="flex w-full flex-col gap-0 p-0 sm:max-w-[580px]">
        <SheetHeader className="border-b px-5 py-4 text-left">
          <SheetTitle className="flex items-center gap-2">
            <Undo2 className="h-5 w-5 text-amber-600" />
            Resolver devoluciones · <span className="font-mono">{item?.consNumber}</span>
          </SheetTitle>
          <SheetDescription>
            {devs.length} {devs.length === 1 ? "guía de este consolidado tiene" : "guías de este consolidado tienen"} una devolución activa. Decide qué pasa con cada una antes de purgarlo; no tienes que ir a Devoluciones.
          </SheetDescription>
        </SheetHeader>
        <div className="flex-1 overflow-y-auto px-5 py-5">
          <DevolutionResolver devolutions={devs} value={value} onChange={setValue} />
        </div>
        <div className="flex items-center justify-between gap-2 border-t px-5 py-4">
          <span className="text-xs text-muted-foreground">
            {moves} se mueven · {devs.length - moves} se borran
          </span>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={onClose}>Cancelar</Button>
            <Button className="gap-2" disabled={!complete} onClick={() => item && onApply(item.consolidatedId, value)}>
              <Check className="h-4 w-4" />
              Aplicar y dejar listo
            </Button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}

function PurgeSheet({ open, items, resolved, busy, onOpenChange, onConfirm }: {
  open: boolean;
  items: InactiveConsolidated[];
  resolved: Record<string, Resolutions>;
  busy: boolean;
  onOpenChange: (o: boolean) => void;
  onConfirm: (reason: string) => void;
}) {
  const [choice, setChoice] = useState(REASONS[0]);
  const [detail, setDetail] = useState("");
  const [understood, setUnderstood] = useState(false);

  useEffect(() => {
    if (open) {
      setChoice(REASONS[0]);
      setDetail("");
      setUnderstood(false);
    }
  }, [open]);

  const reason = buildReason(choice, detail);
  const dispatched = items.reduce((s, c) => s + c.counts.dispatched, 0);
  const total = items.reduce((s, c) => s + c.counts.shipments + c.counts.chargeShipments, 0);
  const incomes = items.reduce((s, c) => s + c.counts.incomes, 0);
  const annulled = items.reduce((s, c) => s + c.counts.annulledAmount, 0);
  const devolutionLines = items.flatMap((c) =>
    c.devolutions.length ? resolutionSummary(c.devolutions, resolved[c.consolidatedId] ?? {}).map((l) => `${c.consNumber}: ${l}`) : [],
  );
  const canConfirm = reason.length >= MIN_REASON && understood && !busy;
  const k = items.length;

  return (
    <Sheet open={open} onOpenChange={(o) => !busy && onOpenChange(o)}>
      <SheetContent side="right" className="flex w-full flex-col gap-0 p-0 sm:max-w-[460px]">
        <SheetHeader className="border-b px-5 py-4 text-left">
          <SheetTitle className="flex items-center gap-2 text-rose-600">
            <Trash2 className="h-5 w-5" />
            Purgar {k} consolidado{k === 1 ? "" : "s"}
          </SheetTitle>
          <SheetDescription>Ya estaban dados de baja. Se borran definitivamente; antes se guarda una copia de cada uno en el Historial.</SheetDescription>
        </SheetHeader>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-5 text-sm">
          <div className="overflow-hidden rounded-lg border">
            <table className="w-full text-xs">
              <thead className="bg-muted/50 text-left text-muted-foreground">
                <tr><th className="px-3 py-2 font-medium">Consolidado</th><th className="px-3 py-2 font-medium">Sucursal</th><th className="px-3 py-2 text-right font-medium">Guías</th></tr>
              </thead>
              <tbody className="divide-y">
                {items.map((c) => (
                  <tr key={c.consolidatedId}><td className="px-3 py-2 font-mono">{c.consNumber}</td><td className="px-3 py-2">{c.subsidiaryName ?? "—"}</td><td className="px-3 py-2 text-right">{guides(c)}</td></tr>
                ))}
              </tbody>
              <tfoot className="border-t bg-muted/30 font-semibold"><tr><td className="px-3 py-2" colSpan={2}>Total</td><td className="px-3 py-2 text-right">{n(total)}</td></tr></tfoot>
            </table>
          </div>
          {incomes > 0 ? (
            <p className="flex items-start gap-2 rounded-md bg-amber-50 px-3 py-2 text-amber-800">
              <Info className="mt-0.5 h-4 w-4 shrink-0" />
              Se anulan {n(incomes)} ingresos que seguían activos ({money(annulled)}); el resto ya estaba anulado.
            </p>
          ) : (
            <p className="flex items-start gap-2 rounded-md bg-muted/50 px-3 py-2 text-muted-foreground">
              <Info className="mt-0.5 h-4 w-4 shrink-0" />
              Sus ingresos ya estaban anulados: no cambia ningún total ni reporte.
            </p>
          )}
          {devolutionLines.length > 0 && (
            <div className="flex items-start gap-2 rounded-md bg-muted/50 px-3 py-2 text-muted-foreground">
              <Undo2 className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <p>Devoluciones activas:</p>
                {devolutionLines.map((l) => <p key={l} className="text-foreground">{l}</p>)}
              </div>
            </div>
          )}
          {dispatched > 0 && (
            <p className="flex items-start gap-2 rounded-md bg-amber-50 px-3 py-2 text-amber-800">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              {n(dispatched)} guías salieron a ruta: se quitan de esas salidas.
            </p>
          )}

          <div className="space-y-2">
            <p className="text-sm font-medium">Motivo</p>
            <div className="flex flex-wrap gap-1.5">
              {REASONS.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setChoice(r)}
                  className={cn("rounded-full border px-3 py-1 text-xs", choice === r ? "border-primary bg-primary/10 font-medium text-primary" : "hover:bg-muted")}
                >
                  {r}
                </button>
              ))}
            </div>
            <Textarea
              value={detail}
              onChange={(e) => setDetail(e.target.value)}
              placeholder={choice === OTHER ? "Escribe el motivo (mínimo 10 caracteres)" : "Detalle (opcional)"}
              className="min-h-[70px]"
            />
          </div>

          <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-rose-200 bg-rose-50/50 p-3 text-rose-900 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-200">
            <Checkbox checked={understood} onCheckedChange={(v) => setUnderstood(!!v)} className="mt-0.5" />
            Entiendo que se borran de la base y solo quedan en el Historial.
          </label>
        </div>

        <div className="flex justify-end gap-2 border-t px-5 py-4">
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={busy}>Cancelar</Button>
          <Button variant="destructive" className="gap-2" disabled={!canConfirm} onClick={() => onConfirm(reason)}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
            Purgar {k} consolidado{k === 1 ? "" : "s"}
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
