import { PackageX, PackageCheck, Boxes, EyeOff, ClipboardList, Truck, Route, Warehouse, MapPinned, ListChecks, type LucideIcon } from "lucide-react";
import { fmtDate, fmtDateTime } from "@/lib/audit-format";
import { daysWithPackage, daysWithPackageLabel } from "@/lib/days-with-package";
import {
  fetchPendientesJson, fetchPendientesExcel,
  fetchPendientesFedexStatus, updatePendingOne,
  fetchReceived67Json, fetchReceived67Excel,
  fetchInventario67Json, fetchInventario67Excel,
  fetchSin67Json, fetchSin67Excel,
  fetchVisibility67FedexCheck,
  fetchVisibilityCodeFedexCheck,
  fetchInventoryReportJson,
  fetchUnloadingReportJson,
  fetchRoutesReportJson,
} from "@/lib/services/reportes/reportes";
import { buildVisibility67Excel } from "@/lib/services/reportes/visibilidad67-excel";
import { buildInventoryReportExcel } from "@/lib/services/reportes/inventory-report-excel";
import { buildUnloadingReportExcel } from "@/lib/services/reportes/unloading-report-excel";
import { buildRoutesReportExcel } from "@/lib/services/reportes/routes-report-excel";

/** Etiqueta legible del tipo de inventario. */
const invTypeLabel = (t?: string) => {
  const v = String(t || "").toLowerCase();
  if (v === "initial") return "Inicial";
  if (v === "dex") return "DEX";
  if (v === "final") return "Final";
  return t || "";
};

export interface ReportRange { start?: string; end?: string }

/**
 * Columna de reporte (se convierte a ColumnDef de TanStack en el runner).
 * `id` se usa para orden/filtro/búsqueda; si coincide con un campo "buscable"
 * (trackingNumber, recipientName, recipientAddress, recipientCity, recipientZip)
 * entra en la búsqueda global del DataTable.
 */
export interface ReportColumn {
  id: string;
  label: string;
  accessor: (row: any) => any;
  cell?: (value: any, row: any) => React.ReactNode;
  mono?: boolean;
}

export interface ReportFilter {
  columnId: string;
  title: string;
}

export interface ReportDef {
  id: string;
  title: string;
  description: string;
  icon: LucideIcon;
  accent: string;
  columns: ReportColumn[];
  /** Filtros facetados (las opciones se calculan de los datos cargados). */
  filters?: ReportFilter[];
  /**
   * Estado inicial de filtros de columna. Útil para dejar ciertas categorías
   * "en background" por defecto (el usuario las reactiva desde el filtro).
   * Ej.: [{ id: "categoria", value: ["No entregado"] }].
   */
  defaultColumnFilters?: { id: string; value: any }[];
  /** Si true, el runner muestra controles de rango de fechas (start/end) + botones de preset. */
  dateRange?: boolean;
  /** Rango inicial por defecto cuando hay dateRange (si no, últimos 10 días). */
  defaultPreset?: "today" | "yesterday" | "week" | "month";
  /**
   * Capacidad opcional: comparar el estatus guardado contra el estatus actual de
   * FedEx. Habilita el botón "Consultar FedEx" (lote) en el runner; el resultado
   * se inyecta por fila como `__fedexStatus`/`__fedexRaw`.
   */
  compareFedex?: {
    fetch: (rows: any[]) => Promise<
      Record<string, { fedexStatus: string; fedexRaw?: string; derivedCode?: string; exceptionCode?: string }>
    >;
  };
  /**
   * Capacidad opcional: actualizar UNA fila (aparece un botón cuando el estatus
   * de FedEx difiere del guardado). Devuelve el nuevo estatus.
   */
  updateRow?: (subsidiaryId: string, row: any) => Promise<{ status: string | null }>;
  /**
   * Capacidad opcional: confirmar con FedEx la VISIBILIDAD 67 (días con/sin 67 y
   * días faltantes por guía). Habilita el botón "Confirmar 67 con FedEx" + el
   * switch "Incluir domingos" en el runner; el resultado se inyecta por fila.
   */
  fedex67Check?: {
    fetch: (
      rows: any[],
      includeSundays: boolean,
    ) => Promise<Record<string, {
      daysWith67: number; daysWithout67: number; missingDates: string[]; windowStart: string | null; windowEnd: string | null; delivered: boolean;
      events: { date: string; description: string; exceptionCode?: string }[];
      lastMovement: { date: string; description: string } | null;
      fedexStatus: string; fedexRaw?: string; derivedCode?: string; exceptionCode?: string;
    }>>;
  };
  /**
   * Exportación a Excel en el CLIENTE a partir de las filas actuales (incluye las
   * columnas inyectadas bajo demanda, p.ej. la confirmación de FedEx). Si se define,
   * el runner la usa en vez del Excel del backend.
   */
  exportClient?: (rows: any[]) => Promise<Blob>;
  /** Trae las filas + un resumen opcional (chips). */
  run: (subsidiaryId: string, range?: ReportRange) => Promise<{ rows: any[]; summary?: Record<string, any> }>;
  exportExcel: (subsidiaryId: string, range?: ReportRange) => Promise<Blob>;
  fileName: (subsidiaryId: string) => string;
  emptyHint?: string;
}

/**
 * Visibilidad del escaneo local de FedEx (44 o 67, el que haya dado FedEx — el backend ya no se
 * fija en la config de la sucursal). "Días sin código" = días completos sin escaneo en hora
 * Hermosillo: escaneada anoche = "Al día". Mismo criterio que el reporte "Sin código 44".
 */
const scanCodeLabel = (r: any) => (r.scanCode ? String(r.scanCode) : "—");
const daysWithoutCodeLabel = (r: any) =>
  r.daysSinceLast67 == null ? "Nunca" : r.daysSinceLast67 === 0 ? "Al día" : String(r.daysSinceLast67);
const visibilityLabel = (category?: string) =>
  category === "hoy" ? "Al día" : category === "nunca" ? "Nunca" : "Con días sin código";
/** Chips del resumen: las tres suman el total (el backend manda `sin67` con "nunca" incluido). */
const visibilitySummary = (summary: any) => ({
  "Al día": summary?.con67Hoy ?? 0,
  "Con días sin código": Math.max(0, (summary?.sin67 ?? 0) - (summary?.nunca ?? 0)),
  Nunca: summary?.nunca ?? 0,
});

/** Sí/No del escaneo 44/67; `null` (DHL, que no tiene 44/67) → "No aplica". */
const scanYesNo = (v: boolean | null | undefined) => (v == null ? "No aplica" : v ? "Sí" : "No");

/** Etiqueta de tipo de paquete a partir de shipmentType. */
const tipoLabel = (t?: string) => {
  const v = String(t || "").toLowerCase();
  if (v === "fedex") return "FedEx";
  if (v === "dhl") return "DHL";
  return v ? v.toUpperCase() : "Otro";
};
const isFedexRow = (r: any) => String(r?.shipmentType || "").toLowerCase() === "fedex";

const prettyStatus = (s?: string) =>
  !s ? "—" : s.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());

const ts = () => new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);

export const REPORTS: ReportDef[] = [
  {
    id: "estatusguias",
    title: "Estatus de guías",
    description: "Pega una lista de guías FedEx o DHL y obtén su último estatus, su sucursal, quién las movió y cuáles hay que revisar.",
    icon: ListChecks,
    accent: "bg-emerald-100 text-emerald-700",
    columns: [],
    // La UI real la renderiza <GuideStatusReport/> (caso especial en la página, igual que "sin44").
    run: async () => ({ rows: [] }),
    exportExcel: async () => new Blob(),
    fileName: () => `estatus_guias_${ts()}.xlsx`,
  },
  {
    id: "pendientes",
    title: "Pendientes",
    description: "Envíos sin entregar (la copia más reciente por guía).",
    icon: PackageX,
    accent: "bg-amber-100 text-amber-600",
    columns: [
      { id: "trackingNumber", label: "Guía", accessor: (r) => r.trackingNumber, mono: true },
      { id: "tipo", label: "Tipo", accessor: (r) => tipoLabel(r.shipmentType) },
      { id: "carga", label: "Carga", accessor: (r) => (r.isCharge ? "Carga" : "Normal") },
      { id: "status", label: "Estatus actual", accessor: (r) => r.status, cell: (v) => prettyStatus(v) },
      { id: "recipientName", label: "Destinatario", accessor: (r) => r.recipientName },
      { id: "recipientAddress", label: "Dirección", accessor: (r) => r.recipientAddress },
      { id: "recipientZip", label: "CP", accessor: (r) => r.recipientZip },
      { id: "commitDateTime", label: "Compromiso", accessor: (r) => r.commitDateTime, cell: (v) => fmtDate(v) },
    ],
    filters: [
      { columnId: "status", title: "Estatus" },
      { columnId: "tipo", title: "Tipo" },
      { columnId: "carga", title: "Carga" },
    ],
    compareFedex: {
      // Solo consultamos guías FedEx (DHL/otros no tienen estatus en FedEx).
      fetch: (rows) =>
        fetchPendientesFedexStatus(
          rows.filter(isFedexRow).map((r) => ({ trackingNumber: r.trackingNumber, fedexUniqueId: r.fedexUniqueId })),
        ),
    },
    updateRow: (subsidiaryId, row) => updatePendingOne(subsidiaryId, row.trackingNumber, !!row.isCharge),
    run: async (subsidiaryId) => {
      const { count, shipments } = await fetchPendientesJson(subsidiaryId);
      return { rows: shipments || [], summary: { Total: count ?? (shipments?.length || 0) } };
    },
    exportExcel: (subsidiaryId) => fetchPendientesExcel(subsidiaryId),
    fileName: (s) => `pendientes_${s}_${ts()}.xlsx`,
    emptyHint: "No hay envíos pendientes para esta sucursal.",
  },
  {
    id: "recibidas67",
    title: "Recibidas de FedEx (44 / 67)",
    description: "Guías con escaneo local de FedEx (código 44 o 67) en el rango. Ordena por 'Días desde el escaneo' para ver las atoradas.",
    icon: PackageCheck,
    accent: "bg-rose-100 text-rose-600",
    dateRange: true,
    columns: [
      { id: "trackingNumber", label: "Guía", accessor: (r) => r.trackingNumber, mono: true },
      { id: "scanCode", label: "Código", accessor: (r) => scanCodeLabel(r), mono: true },
      { id: "fecha67", label: "Fecha del escaneo", accessor: (r) => r.fecha67, cell: (v) => fmtDateTime(v) },
      { id: "diasDesde67", label: "Días desde el escaneo", accessor: (r) => Number(r.diasDesde67) },
      { id: "status", label: "Estatus", accessor: (r) => r.status, cell: (v) => prettyStatus(v) },
      { id: "recipientName", label: "Destinatario", accessor: (r) => r.recipientName },
      { id: "recipientCity", label: "Ciudad", accessor: (r) => r.recipientCity },
      { id: "recipientZip", label: "CP", accessor: (r) => r.recipientZip },
    ],
    filters: [{ columnId: "status", title: "Estatus" }, { columnId: "scanCode", title: "Código" }],
    run: async (subsidiaryId, range) => {
      const { summary, details } = await fetchReceived67Json(subsidiaryId, range?.start, range?.end);
      return { rows: details || [], summary: summary ?? { Total: details?.length || 0 } };
    },
    exportExcel: (subsidiaryId, range) => fetchReceived67Excel(subsidiaryId, range?.start, range?.end),
    fileName: (s) => `recibidas_67_${s}_${ts()}.xlsx`,
    emptyHint: "No hay guías con escaneo 44 o 67 en el rango para esta sucursal.",
  },
  {
    id: "visibilidad67",
    title: "Visibilidad 67 (escaneo 44 / 67)",
    description: "Paquetes activos (en bodega / pendientes) y sus días sin escaneo local de FedEx (cuenta el 44 o el 67, el que haya dado FedEx). Escaneada anoche = al día. Ordena por 'Días sin código' para priorizar.",
    icon: EyeOff,
    accent: "bg-orange-100 text-orange-600",
    columns: [
      { id: "trackingNumber", label: "Guía", accessor: (r) => r.trackingNumber, mono: true },
      { id: "tipo", label: "Tipo", accessor: (r) => tipoLabel(r.shipmentType) },
      { id: "status", label: "Estatus", accessor: (r) => r.status, cell: (v) => prettyStatus(v) },
      { id: "scanCode", label: "Código", accessor: (r) => scanCodeLabel(r), mono: true },
      { id: "createdAt", label: "Alta en sistema", accessor: (r) => r.createdAt, cell: (v) => fmtDate(v) },
      {
        id: "diasSin67",
        label: "Días sin código",
        accessor: (r) => (r.daysSinceLast67 == null ? Number.MAX_SAFE_INTEGER : Number(r.daysSinceLast67)),
        cell: (_v, r) => daysWithoutCodeLabel(r),
      },
      { id: "last67Date", label: "Último código", accessor: (r) => r.last67Date, cell: (v) => fmtDate(v) },
      {
        id: "categoria",
        label: "Visibilidad",
        accessor: (r) => visibilityLabel(r.category),
      },
      { id: "recipientName", label: "Destinatario", accessor: (r) => r.recipientName },
      { id: "recipientZip", label: "CP", accessor: (r) => r.recipientZip },
    ],
    filters: [
      { columnId: "categoria", title: "Visibilidad" },
      { columnId: "scanCode", title: "Código" },
      { columnId: "tipo", title: "Tipo" },
      { columnId: "status", title: "Estatus" },
    ],
    fedex67Check: {
      // Solo guías FedEx (el 44/67 vive en el historial de escaneos de FedEx).
      fetch: (rows, includeSundays) =>
        fetchVisibility67FedexCheck(
          rows.filter(isFedexRow).map((r) => ({ trackingNumber: r.trackingNumber, fedexUniqueId: r.fedexUniqueId })),
          includeSundays,
        ),
    },
    // Mismo "Actualizar" que en Pendientes: aplica el estatus de FedEx (con ingresos).
    updateRow: (subsidiaryId, row) => updatePendingOne(subsidiaryId, row.trackingNumber, !!row.isCharge),
    run: async (subsidiaryId) => {
      const { summary, details } = await fetchSin67Json(subsidiaryId);
      return {
        rows: details || [],
        summary: {
          Activos: summary?.totalActivos ?? (details?.length || 0),
          ...visibilitySummary(summary),
        },
      };
    },
    exportExcel: (subsidiaryId) => fetchSin67Excel(subsidiaryId),
    // Excel desde las filas en pantalla → incluye la confirmación FedEx, alta y movimientos.
    exportClient: (rows) => buildVisibility67Excel(rows),
    fileName: (s) => `visibilidad_67_${s}_${ts()}.xlsx`,
    emptyHint: "No hay paquetes activos para esta sucursal.",
  },
  {
    id: "inventarios",
    title: "Inventarios (visibilidad 44 / 67)",
    description: "Paquetes de los inventarios de la sucursal en el rango (default: ayer) que SIGUEN en bodega (estatus actual = en bodega), con días sin escaneo 44 o 67 y en qué inventarios estuvieron. Mismo motor que Visibilidad 67.",
    icon: ClipboardList,
    accent: "bg-indigo-100 text-indigo-600",
    dateRange: true,
    defaultPreset: "yesterday",
    columns: [
      { id: "trackingNumber", label: "Guía", accessor: (r) => r.trackingNumber, mono: true },
      { id: "tipo", label: "Tipo", accessor: (r) => tipoLabel(r.shipmentType) },
      { id: "status", label: "Estatus actual", accessor: (r) => r.status, cell: (v) => prettyStatus(v) },
      { id: "scanCode", label: "Código", accessor: (r) => scanCodeLabel(r), mono: true },
      {
        id: "inventarios",
        label: "Inventarios",
        accessor: (r) => (r.inventories || []).map((i: any) => invTypeLabel(i.type)).join(", ") || r.inventoryTypes || "",
        cell: (v, r) => {
          const txt = (r.inventories || []).map((i: any) => invTypeLabel(i.type)).join(", ") || r.inventoryTypes || "—";
          const n = r.inventoryCount ?? (r.inventories?.length || 0);
          return n > 1 ? `${txt} (${n})` : txt;
        },
      },
      { id: "createdAt", label: "Alta en sistema", accessor: (r) => r.createdAt, cell: (v) => fmtDate(v) },
      {
        id: "diasConPaquete",
        label: "Días con el paquete",
        accessor: (r) => { const d = daysWithPackage(r.createdAt); return d == null ? Number.MAX_SAFE_INTEGER : d; },
        cell: (_v, r) => daysWithPackageLabel(r.createdAt),
      },
      {
        id: "diasSin67",
        label: "Días sin código",
        accessor: (r) => (r.daysSinceLast67 == null ? Number.MAX_SAFE_INTEGER : Number(r.daysSinceLast67)),
        cell: (_v, r) => daysWithoutCodeLabel(r),
      },
      { id: "last67Date", label: "Último código", accessor: (r) => r.last67Date, cell: (v) => fmtDate(v) },
      {
        id: "categoria",
        label: "Visibilidad",
        accessor: (r) => visibilityLabel(r.category),
      },
      { id: "recipientName", label: "Destinatario", accessor: (r) => r.recipientName },
      { id: "recipientZip", label: "CP", accessor: (r) => r.recipientZip },
    ],
    filters: [
      { columnId: "categoria", title: "Visibilidad" },
      { columnId: "tipo", title: "Tipo" },
      { columnId: "inventarios", title: "Inventario" },
      { columnId: "status", title: "Estatus" },
    ],
    fedex67Check: {
      // Code-aware: usa 44 o 67 por sucursal (según `scanCode` de cada fila).
      fetch: (rows, includeSundays) => fetchVisibilityCodeFedexCheck(rows, includeSundays),
    },
    updateRow: (subsidiaryId, row) => updatePendingOne(subsidiaryId, row.trackingNumber, !!row.isCharge),
    run: async (subsidiaryId, range) => {
      const { summary, details } = await fetchInventoryReportJson(subsidiaryId, range?.start, range?.end);
      return {
        rows: details || [],
        summary: {
          Inventarios: summary?.inventarios ?? 0,
          Paquetes: summary?.paquetes ?? (details?.length || 0),
          ...visibilitySummary(summary),
        },
      };
    },
    exportExcel: async () => new Blob(), // no se usa: este reporte exporta en cliente.
    exportClient: (rows) => buildInventoryReportExcel(rows),
    fileName: (s) => `inventarios_${s}_${ts()}.xlsx`,
    emptyHint: "No hay inventarios para esa sucursal en el rango seleccionado.",
  },
  {
    id: "desembarques",
    title: "Desembarques (visibilidad 44 / 67)",
    description: "Paquetes de los desembarques de la sucursal en el rango (default: ayer), con su estatus ACTUAL (todos los estatus), días sin escaneo 44 o 67 y en qué desembarque(s) estuvieron. Mismo motor que Visibilidad 67.",
    icon: Truck,
    accent: "bg-sky-100 text-sky-600",
    dateRange: true,
    defaultPreset: "yesterday",
    columns: [
      { id: "trackingNumber", label: "Guía", accessor: (r) => r.trackingNumber, mono: true },
      { id: "tipo", label: "Tipo", accessor: (r) => tipoLabel(r.shipmentType) },
      { id: "status", label: "Estatus actual", accessor: (r) => r.status, cell: (v) => prettyStatus(v) },
      {
        id: "desembarques",
        label: "Desembarques",
        accessor: (r) => (r.unloadings || []).map((u: any) => fmtDate(u.date)).join(", "),
        cell: (v, r) => {
          const txt = (r.unloadings || []).map((u: any) => fmtDate(u.date)).join(", ") || "—";
          const n = r.unloadingCount ?? (r.unloadings?.length || 0);
          return n > 1 ? `${txt} (${n})` : txt;
        },
      },
      { id: "createdAt", label: "Alta en sistema", accessor: (r) => r.createdAt, cell: (v) => fmtDate(v) },
      {
        id: "diasSin67",
        label: "Días sin código",
        accessor: (r) => (r.daysSinceLast67 == null ? Number.MAX_SAFE_INTEGER : Number(r.daysSinceLast67)),
        cell: (_v, r) => daysWithoutCodeLabel(r),
      },
      { id: "last67Date", label: "Último código", accessor: (r) => r.last67Date, cell: (v) => fmtDate(v) },
      {
        id: "categoria",
        label: "Visibilidad",
        accessor: (r) => visibilityLabel(r.category),
      },
      { id: "recipientName", label: "Destinatario", accessor: (r) => r.recipientName },
      { id: "recipientZip", label: "CP", accessor: (r) => r.recipientZip },
    ],
    filters: [
      { columnId: "categoria", title: "Visibilidad" },
      { columnId: "tipo", title: "Tipo" },
      { columnId: "status", title: "Estatus" },
    ],
    fedex67Check: {
      fetch: (rows, includeSundays) =>
        fetchVisibility67FedexCheck(
          rows.filter(isFedexRow).map((r) => ({ trackingNumber: r.trackingNumber, fedexUniqueId: r.fedexUniqueId })),
          includeSundays,
        ),
    },
    updateRow: (subsidiaryId, row) => updatePendingOne(subsidiaryId, row.trackingNumber, !!row.isCharge),
    run: async (subsidiaryId, range) => {
      const { summary, details } = await fetchUnloadingReportJson(subsidiaryId, range?.start, range?.end);
      return {
        rows: details || [],
        summary: {
          Desembarques: summary?.desembarques ?? 0,
          Paquetes: summary?.paquetes ?? (details?.length || 0),
          ...visibilitySummary(summary),
        },
      };
    },
    exportExcel: async () => new Blob(),
    exportClient: (rows) => buildUnloadingReportExcel(rows),
    fileName: (s) => `desembarques_${s}_${ts()}.xlsx`,
    emptyHint: "No hay desembarques para esa sucursal en el rango seleccionado.",
  },
  {
    id: "rutas",
    title: "Rutas del día pasado",
    description:
      "Salidas a ruta AGRUPADAS por chofer: rutas, total enrutados, del día (vencen), DEV y LOCAL DELAY (LD) con la pérdida en $ por sucursal. 'Ver detalles' abre las guías. Botón 'Revisar con FedEx' recalcula el LD con los movimientos reales (03/07/08/17 o POD el día de vencimiento).",
    icon: Route,
    accent: "bg-sky-100 text-sky-600",
    dateRange: true,
    defaultPreset: "yesterday",
    // DEX y entregados en background: por defecto solo se ven los no entregados.
    defaultColumnFilters: [{ id: "categoria", value: ["No entregado"] }],
    columns: [
      { id: "trackingNumber", label: "Guía", accessor: (r) => r.trackingNumber, mono: true },
      { id: "tipo", label: "Tipo", accessor: (r) => tipoLabel(r.shipmentType) },
      {
        id: "categoria",
        label: "Categoría",
        accessor: (r) => (r.category === "entregado" ? "Entregado" : r.category === "dex" ? "DEX" : "No entregado"),
      },
      { id: "status", label: "Estatus actual", accessor: (r) => r.status, cell: (v) => prettyStatus(v) },
      { id: "driver", label: "Chofer", accessor: (r) => r.driver || "—" },
      { id: "commitDateTime", label: "Vencimiento", accessor: (r) => r.commitDateTime, cell: (v) => (v ? fmtDateTime(v) : "—") },
      { id: "movidoAyer", label: "¿Movido ayer?", accessor: (r) => (r.movedYesterday ? "Sí" : "No") },
      // El escaneo 44/67 es solo de FedEx: en DHL el backend manda null → "No aplica".
      { id: "s67Ayer", label: "Escaneo 44/67 ayer", accessor: (r) => scanYesNo(r.has67Yesterday) },
      { id: "s67Hoy", label: "Escaneo 44/67 hoy", accessor: (r) => scanYesNo(r.has67Today) },
      { id: "enInvAyer", label: "En inv. de ayer", accessor: (r) => (r.inLastInventoryYesterday ? "Sí" : "No") },
      { id: "recipientName", label: "Destinatario", accessor: (r) => r.recipientName },
      { id: "recipientAddress", label: "Dirección", accessor: (r) => r.recipientAddress },
      { id: "recipientZip", label: "CP", accessor: (r) => r.recipientZip },
    ],
    filters: [
      { columnId: "categoria", title: "Categoría" },
      { columnId: "tipo", title: "Tipo" },
      { columnId: "movidoAyer", title: "¿Movido ayer?" },
      { columnId: "enInvAyer", title: "En inv. de ayer" },
      { columnId: "s67Ayer", title: "Escaneo ayer" },
      { columnId: "s67Hoy", title: "Escaneo hoy" },
      { columnId: "status", title: "Estatus" },
    ],
    fedex67Check: {
      fetch: (rows, includeSundays) =>
        fetchVisibility67FedexCheck(
          rows.filter(isFedexRow).map((r) => ({ trackingNumber: r.trackingNumber, fedexUniqueId: r.fedexUniqueId })),
          includeSundays,
        ),
    },
    updateRow: (subsidiaryId, row) => updatePendingOne(subsidiaryId, row.trackingNumber, !!row.isCharge),
    run: async (subsidiaryId, range) => {
      const { summary, details } = await fetchRoutesReportJson(subsidiaryId, range?.start, range?.end);
      return {
        rows: details || [],
        summary: {
          Salidas: summary?.salidas ?? 0,
          Paquetes: summary?.paquetes ?? (details?.length || 0),
          "No entregados": summary?.noEntregados ?? 0,
          "Sin inv. ayer": summary?.sinInventarioAyer ?? 0,
          "Movidos ayer": summary?.movidosAyer ?? 0,
          "Escaneo ayer": summary?.con67Ayer ?? 0,
          "Escaneo hoy": summary?.con67Hoy ?? 0,
          DEX: summary?.dex ?? 0,
          Entregados: summary?.entregados ?? 0,
        },
      };
    },
    exportExcel: async () => new Blob(), // no se usa: este reporte exporta en cliente.
    exportClient: (rows) => buildRoutesReportExcel(rows),
    fileName: (s) => `rutas_dia_pasado_${s}_${ts()}.xlsx`,
    emptyHint: "No hay salidas a ruta para esa sucursal en el rango seleccionado.",
  },
  {
    id: "bodega",
    title: "Inventario sin movimiento (LD)",
    description:
      "Guías del ÚLTIMO inventario del día (default: ayer) que NO se movieron y causan Local Delay, con la pérdida en $ por sucursal. Vista Lista o agrupado por consolidado. 'Revisar con FedEx' recalcula el movimiento/LD real.",
    icon: Warehouse,
    accent: "bg-indigo-100 text-indigo-600",
    columns: [],
    // La UI real la renderiza <InventoryLDReport/> (caso especial en la página).
    run: async () => ({ rows: [] }),
    exportExcel: async () => new Blob(),
    fileName: (s) => `inventario_sin_mov_${s}_${ts()}.xlsx`,
  },
  {
    id: "inventario67",
    title: "Último inventario sin código (44/67)",
    description: "Paquetes del último inventario que nunca han tenido escaneo local de FedEx (ni 44 ni 67). Confirma con FedEx.",
    icon: Boxes,
    accent: "bg-indigo-100 text-indigo-600",
    columns: [
      { id: "trackingNumber", label: "Guía", accessor: (r) => r.trackingNumber, mono: true },
      { id: "status", label: "Estatus", accessor: (r) => r.currentStatus ?? r.status, cell: (v) => prettyStatus(v) },
      { id: "scanCode", label: "Código", accessor: (r) => String(r.scanCode ?? "67"), mono: true },
      {
        id: "diasConPaquete",
        label: "Días con el paquete",
        accessor: (r) => { const d = daysWithPackage(r.createdAt); return d == null ? Number.MAX_SAFE_INTEGER : d; },
        cell: (_v, r) => daysWithPackageLabel(r.createdAt),
      },
      { id: "recipientName", label: "Destinatario", accessor: (r) => r.recipientName },
      { id: "comment", label: "Comentario", accessor: (r) => r.comment },
    ],
    filters: [{ columnId: "status", title: "Estatus" }, { columnId: "scanCode", title: "Código" }],
    fedex67Check: {
      // Code-aware: usa 44 o 67 por sucursal (según `scanCode` de cada fila).
      fetch: (rows, includeSundays) => fetchVisibilityCodeFedexCheck(rows, includeSundays),
    },
    updateRow: (subsidiaryId, row) => updatePendingOne(subsidiaryId, row.trackingNumber, !!row.isCharge),
    run: async (subsidiaryId) => {
      const { summary, details } = await fetchInventario67Json(subsidiaryId);
      return { rows: details || [], summary };
    },
    exportExcel: (subsidiaryId) => fetchInventario67Excel(subsidiaryId),
    fileName: (s) => `ultimo_inventario_sin_codigo_${s}_${ts()}.xlsx`,
    emptyHint: "No hay inventario reciente o todo tiene el código.",
  },
  {
    id: "sin44",
    title: "Sin código 44 (por sucursal/zona)",
    description:
      "Igual que Inventarios (visibilidad 67), pero revisando el código 44 — el que usan algunas sucursales en vez del 67. Selecciona varias sucursales o una zona completa. Revisa primero localmente y luego confirma con FedEx.",
    icon: MapPinned,
    accent: "bg-teal-100 text-teal-600",
    columns: [],
    // La UI real la renderiza <Sin44Report/> (caso especial en la página, igual que "bodega").
    run: async () => ({ rows: [] }),
    exportExcel: async () => new Blob(),
    fileName: (s) => `sin_44_${s}_${ts()}.xlsx`,
  },
];
