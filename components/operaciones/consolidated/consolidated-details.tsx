"use client";

import { useMemo, useState } from "react";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { pdf } from "@react-pdf/renderer";
import { IconPdf } from "@tabler/icons-react";
import { History, Layers3, MapPin, Plane, Sheet, Truck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/use-toast";
import { cn, mapToPackageInfo } from "@/lib/utils";
import type { Consolidated, PackageInfo, Shipment } from "@/lib/types";
import { getStatusBadge } from "@/utils/shipment-status.utils";
import { PackagesList } from "@/components/shared/packages-list";
import { StatusPill } from "@/components/shared/status-pill";
import { InventoryPackageToolbar, useInventoryPackageView } from "@/components/operaciones/inventory/inventory-package-view";
import { ShipmentHistoryModal } from "@/components/operaciones/envios/shipment-history-modal";
import { ConsolidatedSourceFiles } from "@/components/import-components/consolidated-source-files";
import { ConsolidatedTechData } from "@/components/operaciones/consolidated/consolidated-tech-data";
import { generateInventoryExcel, type InventoryDocReport } from "@/lib/services/inventory/inventory-excel-generator";
import { InventoryPDFReport } from "@/lib/services/inventory/inventory-pdf-generator";
import { downloadBlob } from "@/lib/inventory-files";

interface Props {
  consolidated: Consolidated;
  shipments: Shipment[];
  date: string;
  onClose: () => void;
}

/** Grupos de estatus con los que se filtra la lista (mismos buckets que los KPIs). */
type BucketKey = "entregados" | "dex" | "devueltos" | "en_ruta" | "en_bodega" | "pendientes";

const BUCKET_ORDER: BucketKey[] = ["entregados", "dex", "devueltos", "en_ruta", "en_bodega", "pendientes"];

const BUCKET_META: Record<BucketKey, { label: string; tone: string }> = {
  entregados: { label: "Entregados", tone: "text-emerald-700 dark:text-emerald-400" },
  dex: { label: "DEX", tone: "text-red-600" },
  devueltos: { label: "Devueltos", tone: "text-rose-600" },
  en_ruta: { label: "En ruta", tone: "text-purple-600" },
  en_bodega: { label: "En bodega", tone: "text-blue-600" },
  pendientes: { label: "Pendientes", tone: "text-amber-600" },
};

/** Devoluciones físicas (no son DEX, aunque compartan el semáforo rojo). */
const RETURN_STATUSES = new Set(["devuelto_a_fedex", "retorno_abandono_fedex"]);

/** El bucket sale del mismo semáforo de la app (getStatusBadge); así no se desfasa del StatusPill. */
const TONE_BUCKET: Record<string, BucketKey> = {
  "bg-green-50 text-green-700 ring-green-600/20": "entregados",
  "bg-red-50 text-red-700 ring-red-600/20": "dex",
  "bg-purple-50 text-purple-700 ring-purple-700/10": "en_ruta",
  "bg-blue-50 text-blue-700 ring-blue-700/10": "en_bodega",
  "bg-yellow-50 text-yellow-700 ring-yellow-600/20": "pendientes",
  "bg-gray-50 text-gray-700 ring-gray-700/10": "pendientes",
};

const bucketOf = (status?: string | null): BucketKey => {
  const s = (status ?? "").toLowerCase();
  if (RETURN_STATUSES.has(s)) return "devueltos";
  return TONE_BUCKET[getStatusBadge(s).color] ?? "pendientes";
};

/** Nombre base de los archivos: Consolidado-<sucursal>-<folio>. */
const fileBase = (c: Consolidated) =>
  `Consolidado-${(c.subsidiary?.name ?? "Sucursal").replace(/[^\p{L}\p{N} _-]/gu, "").trim().replace(/\s+/g, "_")}-${c.consNumber ?? c.code ?? c.id}`;

/**
 * Detalle de consolidado, con el mismo formato que el detalle de inventario y desembarque:
 * datos arriba, grupos que filtran (por estatus), la barra de paquetería/ciudad/orden, la lista
 * compartida con el estatus (semáforo) y el historial por guía al final, y las acciones (Excel/PDF,
 * con el mismo reporte de inventario, que incluye dirección y CP).
 */
export default function ConsolidatedDetails({ consolidated, shipments, date, onClose }: Props) {
  const { toast } = useToast();
  const [bucket, setBucket] = useState<BucketKey | "todos">("todos");
  const [busy, setBusy] = useState(false);

  // Un consolidado es de una sola paquetería; si el envío no trae shipmentType, lo tomamos del
  // consolidado para que el filtro/agrupado por paquetería funcione (si no, cae en "Otra paquetería").
  const consolidatedCarrier = (consolidated.carrier || "").toLowerCase();
  const packages = useMemo(() => {
    const fallback = consolidatedCarrier === "fedex" || consolidatedCarrier === "dhl" ? consolidatedCarrier : undefined;
    return mapToPackageInfo(shipments).map((p) =>
      p.shipmentType || !fallback ? p : { ...p, shipmentType: fallback as "fedex" | "dhl" },
    );
  }, [shipments, consolidatedCarrier]);

  // Conteo por bucket sobre TODOS los paquetes (no depende del filtro activo).
  const bucketCounts = useMemo(() => {
    const counts: Record<BucketKey, number> = {
      entregados: 0, dex: 0, devueltos: 0, en_ruta: 0, en_bodega: 0, pendientes: 0,
    };
    for (const p of packages) counts[bucketOf(p.status)]++;
    return counts;
  }, [packages]);

  const filteredPackages = useMemo(
    () => (bucket === "todos" ? packages : packages.filter((p) => bucketOf(p.status) === bucket)),
    [packages, bucket],
  );

  const view = useInventoryPackageView(filteredPackages);

  const isAereo = (consolidated.type?.toLowerCase() || "").includes("aereo");
  const carrierTone =
    consolidatedCarrier === "fedex"
      ? "bg-[#4D148C] text-white"
      : consolidatedCarrier === "dhl"
      ? "bg-[#FFE100] text-[#D40511]"
      : "bg-slate-500 text-white";
  const carrierLabel = consolidatedCarrier ? consolidatedCarrier.charAt(0).toUpperCase() + consolidatedCarrier.slice(1) : "—";

  // Estatus con el semáforo de la app (el historial va al final de la fila, vía renderTrailing).
  const renderExtra = (pkg: PackageInfo) => <StatusPill status={pkg.status} title="Estatus actual" />;

  // Historial por guía, al final de la fila y centrado.
  const renderTrailing = (pkg: PackageInfo) => (
    <ShipmentHistoryModal
      shipmentId={pkg.id as string}
      trackingNumber={pkg.trackingNumber ?? ""}
      isCharge={pkg.isCharge}
      trigger={
        <Button variant="ghost" size="sm" className="h-7 gap-1 text-xs text-muted-foreground">
          <History className="h-3.5 w-3.5" />
          Historial
        </Button>
      }
    />
  );

  // Reporte con el MISMO diseño de inventario (incluye Dirección y CP). Respeta el filtro/orden en pantalla.
  const report: InventoryDocReport = {
    subsidiary: consolidated.subsidiary ? { id: consolidated.subsidiary.id, name: consolidated.subsidiary.name } : null,
    inventoryDate: date || consolidated.date,
  };
  const reportOptions = { packages: view.visible, filterLabel: view.filterLabel, heading: "Consolidado" };

  const handleExcel = async () => {
    setBusy(true);
    try {
      const buffer = await generateInventoryExcel(report, false, reportOptions);
      downloadBlob(
        new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }),
        `${fileBase(consolidated)}.xlsx`,
      );
    } catch {
      toast({ title: "No se generó el Excel", description: "Intenta de nuevo.", variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  const handlePdf = async () => {
    setBusy(true);
    try {
      const blob = await pdf(<InventoryPDFReport report={report} {...reportOptions} />).toBlob();
      downloadBlob(blob, `${fileBase(consolidated)}.pdf`);
    } catch {
      toast({ title: "No se generó el PDF", description: "Intenta de nuevo.", variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="w-full space-y-3">
      {/* Encabezado */}
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-lg font-semibold">
            <Layers3 className="h-5 w-5" />
            <span>Detalle de consolidado</span>
            <Badge className={cn("gap-1", carrierTone)}>{carrierLabel}</Badge>
            <Badge variant="secondary" className="gap-1">
              {isAereo ? <Plane className="h-3.5 w-3.5" /> : <Truck className="h-3.5 w-3.5" />}
              {isAereo ? "Aéreo" : "Terrestre"}
            </Badge>
          </div>
          <div className="flex items-center gap-1 text-sm text-muted-foreground">
            <MapPin className="h-4 w-4" />
            <span>{consolidated.subsidiary?.name ?? "N/A"}</span>
          </div>
        </div>
        <div className="mt-1 flex flex-wrap gap-x-6 gap-y-1 text-sm text-muted-foreground">
          <span>
            Fecha: <span className="font-medium text-foreground">{date ? format(new Date(date), "dd/MM/yyyy", { locale: es }) : "Sin fecha"}</span>
          </span>
          <span>
            Folio: <span className="font-mono font-medium text-foreground">{consolidated.consNumber ?? consolidated.code ?? "N/A"}</span>
          </span>
          <span>
            Paquetes: <span className="font-medium text-foreground">{packages.length}</span>
          </span>
        </div>
      </div>

      {/* Solo superadmin: ID y consolidados con el mismo número */}
      <ConsolidatedTechData consolidatedId={consolidated.id} />

      {/* Archivo de origen (evidencia de lo que se subió) */}
      <ConsolidatedSourceFiles consolidatedId={consolidated.id} />

      {/* Grupos que filtran (por estatus) */}
      <div className="rounded-md border px-3 py-2">
        <p className="text-xs text-muted-foreground">Toca un grupo para ver esas guías.</p>
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          <Button
            size="sm"
            variant="outline"
            aria-pressed={bucket === "todos"}
            onClick={() => setBucket("todos")}
            className={cn("h-7 gap-1 text-xs font-normal", bucket === "todos" && "bg-muted font-medium")}
          >
            Todos <span className="font-semibold tabular-nums">{packages.length}</span>
          </Button>
          {BUCKET_ORDER.filter((b) => bucketCounts[b] > 0).map((b) => (
            <Button
              key={b}
              size="sm"
              variant="outline"
              aria-pressed={bucket === b}
              onClick={() => setBucket((cur) => (cur === b ? "todos" : b))}
              className={cn("h-7 gap-1 text-xs font-normal", bucket === b && "bg-muted font-medium")}
            >
              {BUCKET_META[b].label} <span className={cn("font-semibold tabular-nums", BUCKET_META[b].tone)}>{bucketCounts[b]}</span>
            </Button>
          ))}
        </div>
      </div>

      {/* Barra de paquetería/ciudad/orden + lista compartida */}
      <InventoryPackageToolbar view={view} />
      <PackagesList
        packages={view.visible}
        showFilters={false}
        groupBy={view.groupBy}
        showRowNumbers={view.showRowNumbers}
        renderExtra={renderExtra}
        renderTrailing={renderTrailing}
        maxHeightClass="max-h-[50vh]"
        emptyTitle="Sin paquetes"
        emptyDescription="Ningún paquete coincide con el grupo, la paquetería o la ciudad elegida."
      />

      {/* Acciones */}
      <div className="flex flex-wrap justify-end gap-2 border-t pt-4">
        <Button type="button" variant="outline" onClick={onClose}>
          Cerrar
        </Button>
        <Button onClick={handleExcel} disabled={busy || shipments.length === 0} variant="outline" className="gap-2">
          <Sheet className="h-4 w-4" />
          Excel
        </Button>
        <Button onClick={handlePdf} disabled={busy || shipments.length === 0} className="gap-2">
          <IconPdf className="h-4 w-4" />
          PDF
        </Button>
      </div>
    </div>
  );
}
