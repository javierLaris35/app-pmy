"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Loader2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { DeletionRow } from "@/lib/services/package-deletion";

const MIN_REASON = 10;
const CONFIRM_WORD = "ELIMINAR";
const money = (n: number) => n.toLocaleString("es-MX", { style: "currency", currency: "MXN" });

/** Lo que se ve agrupado en "También se borra" (llave 'tabla:acción' → etiqueta). */
const GROUPS: [string, string[]][] = [
  ["Registros en salida a ruta", ["package_dispatch_history:delete", "package_dispatch_change:delete"]],
  ["Eventos de estatus", ["shipment_status:delete"]],
  ["Renglones de cierre de ruta", ["route_closure_package:delete", "route_closure_manual_status:delete", "route_closure_pod_packages:delete", "route_closure_returned_packages:delete"]],
  ["Inventarios", ["inventory_shipment:delete", "inventory_charge_shipments:delete"]],
  ["Pagos (COD)", ["payment:delete"]],
  ["Traspasos y entregas en bodega", ["package_transfer:delete", "warehouse_delivery:delete", "for-pick-up:delete"]],
  ["Otros (LD, remisiones, observaciones de rastreo)", ["daily_ld:delete", "shipment_remittance:delete", "tracking_sync_observation:delete", "tracking_sync_income_observation:delete", "devolution:delete"]],
];

interface Props {
  open: boolean;
  rows: DeletionRow[];
  busy: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (reason: string) => void;
}

export function ConfirmDeletionDialog({ open, rows, busy, onOpenChange, onConfirm }: Props) {
  const [reason, setReason] = useState("");
  const [word, setWord] = useState("");

  useEffect(() => {
    if (open) setWord("");
  }, [open]);

  const totals = useMemo(() => {
    const sum = (keys: string[]) => rows.reduce((s, r) => s + keys.reduce((a, k) => a + (r.counts[k] ?? 0), 0), 0);
    return {
      shipments: rows.filter((r) => r.type === "shipment").length,
      charges: rows.filter((r) => r.type === "charge_shipment").length,
      income: rows.reduce((s, r) => s + (r.details.income?.total ?? 0), 0),
      groups: GROUPS.map(([label, keys]) => [label, sum(keys)] as const).filter(([, n]) => n > 0),
    };
  }, [rows]);

  const inDispatch = rows.filter((r) => (r.details.dispatches ?? []).length > 0);
  const n = rows.length;
  const canConfirm = reason.trim().length >= MIN_REASON && word.trim() === CONFIRM_WORD && !busy;
  const title = `Eliminar ${n} registro${n === 1 ? "" : "s"}`;

  return (
    <Dialog open={open} onOpenChange={(o) => !busy && onOpenChange(o)}>
      <DialogContent className="max-h-[92vh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Trash2 className="h-5 w-5 text-destructive" />
            {title}
          </DialogTitle>
          <DialogDescription>Esto no se puede deshacer desde la app. Todo queda respaldado en el Historial.</DialogDescription>
        </DialogHeader>

        <div className="space-y-2 text-sm">
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-lg border px-3 py-2">
              <div className="text-xs text-muted-foreground">Paquetes</div>
              <div className="text-lg font-semibold">{totals.shipments}</div>
            </div>
            <div className="rounded-lg border px-3 py-2">
              <div className="text-xs text-muted-foreground">Guías de carga</div>
              <div className="text-lg font-semibold">{totals.charges}</div>
            </div>
            <div className="rounded-lg border px-3 py-2">
              <div className="text-xs text-muted-foreground">Ingreso anulado</div>
              <div className={totals.income > 0 ? "text-lg font-semibold text-rose-600" : "text-lg font-semibold"}>{money(totals.income)}</div>
            </div>
          </div>

          {totals.groups.length > 0 && (
            <div className="rounded-lg border">
              <div className="border-b bg-muted/40 px-3 py-1.5 text-xs font-medium text-muted-foreground">También se borra</div>
              <ul className="divide-y">
                {totals.groups.map(([label, count]) => (
                  <li key={label} className="flex justify-between px-3 py-1.5">
                    <span>{label}</span>
                    <span className="font-medium">{count}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {inDispatch.slice(0, 3).map((r) => (
            <p key={r.id} className="flex items-start gap-2 rounded-md bg-amber-50 px-3 py-2 text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                <span className="font-mono">{r.trackingNumber}</span> está en la salida{" "}
                <span className="font-mono">{r.details.dispatches!.map((d) => d.trackingNumber).join(", ")}</span>. La salida se queda; solo
                pierde esta guía.
              </span>
            </p>
          ))}
          {inDispatch.length > 3 && (
            <p className="text-xs text-muted-foreground">…y {inDispatch.length - 3} guía(s) más que están en salidas a ruta.</p>
          )}

          <div className="space-y-1.5 pt-1">
            <label htmlFor="deletion-reason" className="text-sm font-medium">
              Motivo <span className="text-destructive">*</span>
            </label>
            <Textarea
              id="deletion-reason"
              rows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Ej. Guía duplicada: se subió en el F2 y en el master"
            />
            <p className="text-xs text-muted-foreground">Mínimo {MIN_REASON} caracteres.</p>
          </div>
          <div className="space-y-1.5">
            <label htmlFor="deletion-word" className="text-sm font-medium">
              Escribe <span className="font-mono font-semibold">{CONFIRM_WORD}</span> para confirmar
            </label>
            <Input id="deletion-word" className="font-mono" value={word} onChange={(e) => setWord(e.target.value)} autoComplete="off" />
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
            Cancelar
          </Button>
          <Button variant="destructive" className="gap-2" disabled={!canConfirm} onClick={() => onConfirm(reason.trim())}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
            {title}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
