"use client";

import { useEffect, useState } from "react";
import { Check, ChevronRight, Copy, Eye, EyeOff, Wrench } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/store/auth.store";
import { isSuperRole } from "@/lib/access/permissions";
import { getConsolidatedFamily, type ConsolidatedFamilyRow } from "@/lib/services/approvals";

const STORAGE_KEY = "pmy:consolidated-tech-data:open";

const kindOf = (r: ConsolidatedFamilyRow) =>
  r.chargeShipments > 0 ? "F2" : r.shipments > 0 ? "Master" : (r.type ?? "—");

function CopyId({ id }: { id: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    await navigator.clipboard.writeText(id);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  return (
    <Button type="button" variant="ghost" size="icon" className="h-6 w-6" onClick={copy} aria-label="Copiar ID">
      {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
    </Button>
  );
}

/**
 * Datos técnicos del consolidado (solo superadmin): su ID y las demás filas con el mismo número
 * en la sucursal (master + F2 o duplicados). Sirve para saber qué fila se va a eliminar.
 */
export function ConsolidatedTechData({ consolidatedId }: { consolidatedId: string }) {
  const role = useAuthStore((s) => s.user?.role);
  const isSuper = isSuperRole(role);
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<ConsolidatedFamilyRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isSuper) setOpen(localStorage.getItem(STORAGE_KEY) === "1");
  }, [isSuper]);

  useEffect(() => {
    if (!isSuper || !open) return;
    let alive = true;
    setError(null);
    getConsolidatedFamily(consolidatedId)
      .then((r) => alive && setRows(r))
      .catch(() => alive && setError("No se pudieron cargar los consolidados con el mismo número."));
    return () => {
      alive = false;
    };
  }, [isSuper, open, consolidatedId]);

  if (!isSuper) return null;

  const toggle = () => {
    const next = !open;
    setOpen(next);
    localStorage.setItem(STORAGE_KEY, next ? "1" : "0");
  };
  const others = (rows ?? []).filter((r) => !r.isTarget);

  return (
    <div className="rounded-lg border border-dashed bg-muted/30 text-sm">
      <div className="flex items-center justify-between gap-2 px-3 py-1.5">
        <button type="button" onClick={toggle} className="flex items-center gap-1.5 font-medium text-muted-foreground hover:text-foreground">
          <ChevronRight className={cn("h-4 w-4 transition-transform", open && "rotate-90")} />
          <Wrench className="h-3.5 w-3.5" />
          Datos técnicos
        </button>
        <Button type="button" variant="ghost" size="sm" className="h-7 gap-1.5 text-xs" onClick={toggle}>
          {open ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
          {open ? "Ocultar ID" : "Mostrar ID"}
        </Button>
      </div>

      {open && (
        <div className="space-y-2 border-t px-3 py-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-muted-foreground">ID consolidado</span>
            <code className="rounded bg-background px-1.5 py-0.5 font-mono text-xs">{consolidatedId}</code>
            <CopyId id={consolidatedId} />
          </div>

          {error && <p className="text-rose-600">{error}</p>}
          {!error && rows === null && <p className="text-muted-foreground">Buscando consolidados con el mismo número…</p>}
          {rows !== null && others.length === 0 && (
            <p className="text-muted-foreground">No hay otros consolidados con este número en la sucursal.</p>
          )}
          {others.length > 0 && (
            <div className="space-y-1">
              <p className="text-muted-foreground">Otros con el mismo número en la sucursal:</p>
              <ul className="space-y-1">
                {others.map((r) => (
                  <li key={r.id} className="flex flex-wrap items-center gap-2">
                    <code className="rounded bg-background px-1.5 py-0.5 font-mono text-xs">{r.id}</code>
                    <CopyId id={r.id} />
                    <Badge variant="secondary">{kindOf(r)}</Badge>
                    <span className="text-muted-foreground">
                      {r.shipments} guía(s) · {r.chargeShipments} carga(s)
                    </span>
                    <Badge variant={r.active ? "outline" : "destructive"}>{r.active ? "Activo" : "Dado de baja"}</Badge>
                  </li>
                ))}
              </ul>
              <p className="text-xs text-muted-foreground">Eliminar este consolidado NO borra los de esta lista.</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
