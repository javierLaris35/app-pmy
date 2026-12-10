"use client";

import { useEffect, useState } from "react";
import { format } from "date-fns";
import { Archive, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getDeletionHistory, type DeletionHistory } from "@/lib/services/package-deletion";
import { TypeBadge } from "./deletion-results";
import { SnapshotDialog } from "./snapshot-dialog";

const money = (n: number) => n.toLocaleString("es-MX", { style: "currency", currency: "MXN" });
const PAGE = 25;

function Metric({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div className="rounded-xl border bg-card p-4">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className={`mt-1 text-xl font-semibold ${tone ?? ""}`}>{value}</div>
    </div>
  );
}

/** Historial de eliminaciones. Los filtros (fechas, búsqueda) viven en el header de la página. */
export function DeletionHistoryView({ from, to, q, types = [] }: { from: string; to: string; q: string; types?: string[] }) {
  const [data, setData] = useState<DeletionHistory | null>(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [logId, setLogId] = useState<string | null>(null);

  const type = types.join(",");
  useEffect(() => setPage(1), [from, to, q, type]);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError(null);
    const t = setTimeout(() => {
      getDeletionHistory({ from: from || undefined, to: to || undefined, q: q || undefined, type: type || undefined, page, limit: PAGE })
        .then((d) => alive && setData(d))
        .catch(() => alive && setError("No se pudo cargar el historial."))
        .finally(() => alive && setLoading(false));
    }, 250);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [from, to, q, type, page]);

  const pages = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1;
  const first = data && data.total ? (data.page - 1) * data.limit + 1 : 0;
  const last = data ? Math.min(data.page * data.limit, data.total) : 0;

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <Metric label="Eliminados en el periodo" value={data ? String(data.total) : "—"} />
        <Metric label="Consolidados" value={data ? String(data.totals.consolidated ?? 0) : "—"} />
        <Metric label="Paquetes" value={data ? String(data.totals.shipments) : "—"} />
        <Metric label="Guías de carga F2" value={data ? String(data.totals.chargeShipments) : "—"} />
        <Metric label="Ingresos anulados" value={data ? money(data.totals.annulledAmount) : "—"} tone={data?.totals.annulledAmount ? "text-amber-600" : ""} />
      </div>

      {error && <p className="text-sm text-rose-600">{error}</p>}

      <div className="relative overflow-x-auto rounded-xl border">
        {loading && (
          <div className="absolute inset-0 z-10 grid place-items-center bg-background/60">
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
          </div>
        )}
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="bg-muted/50 text-left">
              <th className="px-3 py-2 font-medium">Fecha</th>
              <th className="px-3 py-2 font-medium">Tipo</th>
              <th className="px-3 py-2 font-medium">Guía</th>
              <th className="px-3 py-2 font-medium">Consolidado</th>
              <th className="px-3 py-2 font-medium">Qué se borró</th>
              <th className="px-3 py-2 font-medium">Sucursal</th>
              <th className="px-3 py-2 font-medium">Eliminó</th>
              <th className="px-3 py-2 font-medium">Motivo</th>
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody>
            {data?.items.map((h) => (
              <tr key={h.id} className="border-t">
                <td className="whitespace-nowrap px-3 py-2 text-muted-foreground">{format(new Date(h.createdAt), "dd/MM/yyyy HH:mm")}</td>
                <td className="px-3 py-2">
                  <TypeBadge type={h.packageType} />
                </td>
                <td className="px-3 py-2 font-mono text-xs">{h.packageType === "consolidated" ? "—" : h.trackingNumber}</td>
                <td className="px-3 py-2 font-mono text-xs">{h.consNumber ?? "—"}</td>
                <td className="max-w-[260px] truncate px-3 py-2 text-muted-foreground" title={h.summary?.dependencies}>{h.summary?.dependencies ?? "—"}</td>
                <td className="whitespace-nowrap px-3 py-2">{h.subsidiaryName ?? "—"}</td>
                <td className="whitespace-nowrap px-3 py-2">{h.deletedByName ?? "—"}</td>
                <td className="max-w-[320px] truncate px-3 py-2 text-muted-foreground" title={h.reason}>
                  {h.reason}
                </td>
                <td className="px-3 py-2 text-right">
                  <Button variant="ghost" size="sm" className="h-8 gap-1.5 whitespace-nowrap text-xs" onClick={() => setLogId(h.id)}>
                    <Archive className="h-3.5 w-3.5" />
                    Datos guardados
                  </Button>
                </td>
              </tr>
            ))}
            {data && data.items.length === 0 && (
              <tr>
                <td colSpan={9} className="px-3 py-10 text-center text-muted-foreground">
                  No hay eliminaciones en este periodo.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {data && data.total > 0 && (
        <div className="flex items-center justify-between text-sm text-muted-foreground">
          <span>
            Mostrando {first}–{last} de {data.total}
          </span>
          <div className="flex items-center gap-1">
            <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
              Anterior
            </Button>
            <span className="px-2">
              {page} / {pages}
            </span>
            <Button variant="outline" size="sm" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>
              Siguiente
            </Button>
          </div>
        </div>
      )}

      <SnapshotDialog logId={logId} onClose={() => setLogId(null)} />
    </div>
  );
}
