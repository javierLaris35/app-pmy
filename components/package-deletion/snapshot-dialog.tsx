"use client";

import { useEffect, useMemo, useState } from "react";
import { format } from "date-fns";
import { Archive, Check, Copy, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { getDeletionHistoryItem, tableLabel, type DeletionLogItem } from "@/lib/services/package-deletion";

const cell = (v: unknown) => {
  if (v === null || v === undefined) return <span className="text-muted-foreground">NULL</span>;
  if (typeof v === "object") return <span className="font-mono text-xs">{JSON.stringify(v)}</span>;
  const s = String(v);
  return /^[0-9a-f-]{36}$/i.test(s) || /^\d{9,}$/.test(s) ? <span className="font-mono text-xs">{s}</span> : s;
};

/** Respaldo de un registro eliminado: una pestaña por tabla, cada fila como lista campo → valor. */
/** Un consolidado trae miles de filas (eventos): se pintan solo las primeras. */
const MAX_ROWS = 50;

export function SnapshotDialog({ logId, onClose }: { logId: string | null; onClose: () => void }) {
  const [item, setItem] = useState<DeletionLogItem | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<string>("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!logId) return;
    setItem(null);
    setError(null);
    getDeletionHistoryItem(logId)
      .then((it) => {
        setItem(it);
        setTab(Object.keys(it.snapshot ?? {})[0] ?? "");
      })
      .catch(() => setError("No se pudieron cargar los datos guardados."));
  }, [logId]);

  const tabs = useMemo(() => Object.entries(item?.snapshot ?? {}), [item]);
  const rows = (item?.snapshot?.[tab] ?? []) as Record<string, unknown>[];

  const copy = async () => {
    if (!item) return;
    await navigator.clipboard.writeText(JSON.stringify(item.snapshot, null, 2));
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <Dialog open={!!logId} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Archive className="h-5 w-5" />
            Datos guardados {item && <span className="font-mono">· {item.trackingNumber}</span>}
          </DialogTitle>
          {item && (
            <DialogDescription>
              Eliminado el {format(new Date(item.createdAt), "dd/MM/yyyy HH:mm")} por {item.deletedByName ?? "—"} · Motivo: {item.reason}
            </DialogDescription>
          )}
        </DialogHeader>

        {!item && !error && (
          <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Cargando…
          </div>
        )}
        {error && <p className="text-sm text-rose-600">{error}</p>}

        {item && (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-1 rounded-md bg-muted p-1 text-sm">
              {tabs.map(([key, list]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setTab(key)}
                  className={cn("rounded-sm px-3 py-1", tab === key ? "bg-background font-medium shadow-sm" : "text-muted-foreground hover:text-foreground")}
                >
                  {tableLabel(key)}
                  {key !== item.packageType && ` (${list.length})`}
                </button>
              ))}
            </div>
            {rows.length > MAX_ROWS && (
              <p className="text-xs text-muted-foreground">Se muestran {MAX_ROWS} de {rows.length.toLocaleString("es-MX")}. Todas vienen en «Copiar JSON».</p>
            )}
            {rows.slice(0, MAX_ROWS).map((row, i) => (
              <div key={i} className="overflow-hidden rounded-xl border">
                <table className="w-full text-sm">
                  <tbody className="divide-y">
                    {Object.entries(row).map(([k, v]) => (
                      <tr key={k}>
                        <td className="w-48 bg-muted/40 px-3 py-1.5 align-top text-muted-foreground">{k}</td>
                        <td className="break-all px-3 py-1.5">{cell(v)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}
          </div>
        )}

        <DialogFooter className="gap-2 sm:justify-between">
          <Button variant="outline" className="gap-2" onClick={copy} disabled={!item}>
            {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
            Copiar JSON
          </Button>
          <Button variant="outline" onClick={onClose}>
            Cerrar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
