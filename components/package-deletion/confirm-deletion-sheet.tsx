"use client";

import { useEffect, useMemo, useState } from "react";
import { Loader2, Trash2, Truck, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { deleteGroups, money } from "@/lib/package-deletion/groups";
import type { DeletionRow } from "@/lib/services/package-deletion";

const MIN_REASON = 10;
const OTHER = "Otro";
const REASONS = ["Guía duplicada", "Se subió por error", "Va en otro consolidado", OTHER];

/** El motivo que se guarda: la opción elegida más el detalle (con "Otro", solo el detalle). */
export function buildReason(choice: string, detail: string) {
  const d = detail.trim();
  if (choice === OTHER) return d;
  return d ? `${choice}: ${d}` : choice;
}

interface Props {
  open: boolean;
  rows: DeletionRow[];
  busy: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (reason: string) => void;
}

export function ConfirmDeletionSheet({ open, rows, busy, onOpenChange, onConfirm }: Props) {
  const [choice, setChoice] = useState(REASONS[0]);
  const [detail, setDetail] = useState("");

  useEffect(() => {
    if (open) {
      setChoice(REASONS[0]);
      setDetail("");
    }
  }, [open]);

  const summary = useMemo(() => {
    const groups = deleteGroups(rows);
    const dispatches = new Set(rows.flatMap((r) => (r.details.dispatches ?? []).map((d) => d.id)));
    return {
      groups,
      dispatches: dispatches.size,
      income: rows.reduce((s, r) => s + (r.details.income?.total ?? 0), 0),
    };
  }, [rows]);

  const n = rows.length;
  const reason = buildReason(choice, detail);
  const canConfirm = reason.length >= MIN_REASON && !busy;
  const groups = summary.groups;

  return (
    <Sheet open={open} onOpenChange={(o) => !busy && onOpenChange(o)}>
      <SheetContent side="right" className="flex w-full flex-col gap-0 p-0 sm:max-w-[440px]">
        <SheetHeader className="border-b px-5 py-4 text-left">
          <SheetTitle>
            Eliminar {n} registro{n === 1 ? "" : "s"}
          </SheetTitle>
          <SheetDescription>Queda respaldo en el Historial</SheetDescription>
        </SheetHeader>

        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5">
          <div className="max-h-48 space-y-2 overflow-y-auto">
            {rows.map((r) => (
              <div key={r.id} className="flex items-center justify-between gap-2 rounded-lg bg-muted/60 px-3 py-2 text-sm">
                <span className="font-mono">{r.trackingNumber}</span>
                <span className="truncate text-xs text-muted-foreground">
                  {r.type === "charge_shipment" ? "Carga F2" : "Paquete"} · {r.subsidiaryName ?? "—"}
                </span>
              </div>
            ))}
          </div>

          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Qué pasa</p>
            <ul className="space-y-1.5 text-sm">
              <li className="flex gap-2">
                <Trash2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                <div className="min-w-0 flex-1">
                  <span>
                    Se borra{n === 1 ? "" : "n"} {n} guía{n === 1 ? "" : "s"}
                    {groups.length ? " y con ella" + (n === 1 ? "" : "s") + ":" : "."}
                  </span>
                  {groups.length > 0 && (
                    <ul className="mt-1.5 divide-y rounded-lg border text-[13px]">
                      {groups.map(([label, c]) => (
                        <li key={label} className="flex justify-between px-3 py-1.5">
                          <span className="text-muted-foreground">{label}</span>
                          <b>{c}</b>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </li>
              {summary.dispatches > 0 && (
                <li className="flex gap-2">
                  <Truck className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                  <span>
                    {summary.dispatches === 1 ? "La salida a ruta" : `Las ${summary.dispatches} salidas a ruta`} <b>se queda{summary.dispatches === 1 ? "" : "n"}</b>; solo pierde
                    {summary.dispatches === 1 ? "" : "n"} {n === 1 ? "esta guía" : "estas guías"}.
                  </span>
                </li>
              )}
              {summary.income > 0 && (
                <li className="flex gap-2">
                  <Wallet className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                  <span>El ingreso de {money(summary.income)} se anula.</span>
                </li>
              )}
            </ul>
          </div>

          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Motivo</p>
            <div className="flex flex-wrap gap-2">
              {REASONS.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setChoice(r)}
                  className={cn(
                    "rounded-full border px-3 py-1.5 text-sm transition-colors",
                    choice === r ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted",
                  )}
                  aria-pressed={choice === r}
                >
                  {r === OTHER ? "Otro…" : r}
                </button>
              ))}
            </div>
            <Textarea
              className="mt-2"
              rows={2}
              value={detail}
              onChange={(e) => setDetail(e.target.value)}
              placeholder={choice === OTHER ? "Escribe el motivo (mínimo 10 caracteres)" : "Detalle opcional"}
            />
            {choice === OTHER && detail.trim().length < MIN_REASON && <p className="mt-1 text-xs text-muted-foreground">Mínimo {MIN_REASON} caracteres.</p>}
          </div>
        </div>

        <div className="border-t p-5">
          <Button variant="destructive" className="w-full gap-2" disabled={!canConfirm} onClick={() => onConfirm(reason)}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
            Sí, eliminar {n} registro{n === 1 ? "" : "s"}
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
