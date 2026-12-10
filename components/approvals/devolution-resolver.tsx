"use client";

import { format } from "date-fns";
import { cn } from "@/lib/utils";
import type { ActiveDevolution, DevolutionResolution } from "@/lib/services/approvals";

export type Resolutions = Record<string, DevolutionResolution>;

const DELETE = "__delete__";
const MAX_ROWS = 200;
const day = (d: string | null) => (d ? format(new Date(`${d}T12:00:00`), "dd/MM") : "—");

/** Lo sugerido: mover a donde vive hoy la guía; si ya no existe en ningún activo, borrar con copia. */
export function suggestedResolutions(devolutions: ActiveDevolution[]): Resolutions {
  return Object.fromEntries(
    devolutions.map((d) => [d.id, d.suggested ? { action: "move", consolidatedId: d.suggested } : { action: "delete" }]),
  ) as Resolutions;
}

/** Resumen en llano: [["39 pasan a 305821198046 · 30/09", …], ["1 se borra con copia"]]. */
export function resolutionSummary(devolutions: ActiveDevolution[], value: Resolutions): string[] {
  const moves = new Map<string, { label: string; n: number }>();
  let deleted = 0;
  for (const d of devolutions) {
    const r = value[d.id];
    if (!r) continue;
    if (r.action === "delete") {
      deleted++;
      continue;
    }
    const o = d.options.find((x) => x.consolidatedId === r.consolidatedId);
    const label = o ? `${o.consNumber} · ${day(o.date)}` : r.consolidatedId;
    const cur = moves.get(r.consolidatedId) ?? { label, n: 0 };
    cur.n++;
    moves.set(r.consolidatedId, cur);
  }
  const out = [...moves.values()].map((m) => `${m.n} ${m.n === 1 ? "pasa" : "pasan"} a ${m.label}`);
  if (deleted) out.push(`${deleted} se ${deleted === 1 ? "borra" : "borran"} con copia`);
  return out;
}

/**
 * Decide qué pasa con cada devolución activa antes de borrar su consolidado, sin salir de la pantalla:
 * moverla al consolidado activo donde vive hoy la guía (sugerido) o borrarla (queda en la copia).
 */
export function DevolutionResolver({ devolutions, value, onChange }: {
  devolutions: ActiveDevolution[];
  value: Resolutions;
  onChange: (v: Resolutions) => void;
}) {
  const movable = devolutions.filter((d) => d.options.length);
  const allSuggested = devolutions.every((d) => {
    const r = value[d.id];
    return d.suggested ? r?.action === "move" && r.consolidatedId === d.suggested : r?.action === "delete";
  });
  const allDeleted = devolutions.every((d) => value[d.id]?.action === "delete");
  const set = (id: string, v: string) => onChange({ ...value, [id]: v === DELETE ? { action: "delete" } : { action: "move", consolidatedId: v } });

  return (
    <div className="space-y-3 text-sm">
      {movable.length > 0 && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200">
          <p className="font-semibold">Sugerencia: {resolutionSummary(devolutions, suggestedResolutions(devolutions)).join(" · ")}</p>
          <p className="mt-0.5 text-emerald-800 dark:text-emerald-300">
            Esas guías siguen vivas en otro consolidado activo: la devolución queda igual, solo cambia de consolidado.
          </p>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Devoluciones ({devolutions.length})</p>
        <div className="flex items-center gap-1.5 text-xs">
          <span className="text-muted-foreground">Todas:</span>
          <button
            type="button"
            onClick={() => onChange(suggestedResolutions(devolutions))}
            className={cn("rounded-full border px-2.5 py-1", allSuggested ? "border-primary bg-primary/10 font-medium text-primary" : "hover:bg-muted")}
          >
            Lo sugerido
          </button>
          <button
            type="button"
            onClick={() => onChange(Object.fromEntries(devolutions.map((d) => [d.id, { action: "delete" }])) as Resolutions)}
            className={cn("rounded-full border px-2.5 py-1", allDeleted ? "border-primary bg-primary/10 font-medium text-primary" : "hover:bg-muted")}
          >
            Borrar con copia
          </button>
        </div>
      </div>

      <div className="max-h-[50vh] overflow-y-auto rounded-lg border">
        <table className="w-full text-xs">
          <thead className="sticky top-0 bg-muted text-left text-muted-foreground">
            <tr>
              <th className="px-3 py-2 font-medium">Guía</th>
              <th className="px-3 py-2 font-medium">Devuelta</th>
              <th className="px-3 py-2 font-medium">Código</th>
              <th className="px-3 py-2 font-medium">Qué pasa</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {devolutions.slice(0, MAX_ROWS).map((d) => {
              const r = value[d.id];
              const current = !r ? "" : r.action === "delete" ? DELETE : r.consolidatedId;
              return (
                <tr key={d.id}>
                  <td className="px-3 py-2 font-mono">{d.trackingNumber}</td>
                  <td className="px-3 py-2">{day(d.date)}</td>
                  <td className="px-3 py-2">{d.reason ?? "—"}</td>
                  <td className="px-3 py-1.5">
                    <select
                      value={current}
                      onChange={(e) => set(d.id, e.target.value)}
                      className="h-8 w-full rounded-md border bg-background px-2 text-xs"
                      aria-label={`Qué pasa con la devolución de ${d.trackingNumber}`}
                    >
                      {!r && <option value="">Elige…</option>}
                      {d.options.map((o) => (
                        <option key={o.consolidatedId} value={o.consolidatedId}>
                          Mover a {o.consNumber} · {day(o.date)}
                          {o.consolidatedId === d.suggested ? " (sugerido)" : ""}
                        </option>
                      ))}
                      <option value={DELETE}>Borrar con copia</option>
                    </select>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {devolutions.length > MAX_ROWS && (
          <p className="px-3 py-2 text-center text-xs text-muted-foreground">… y {devolutions.length - MAX_ROWS} más con «Todas».</p>
        )}
      </div>
      <p className="text-xs text-muted-foreground">
        Si una guía ya no existe en ningún consolidado activo, su devolución solo se puede borrar (queda en la copia del Historial).
      </p>
    </div>
  );
}
