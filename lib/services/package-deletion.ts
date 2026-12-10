import { axiosConfig } from "../axios-config";

/** "Eliminar paquetes" (solo superadmin). */

export type PackageType = "shipment" | "charge_shipment";
export type PackageTypeFilter = PackageType | "all";

export interface DeletionEvent {
  status: string;
  exceptionCode: string | null;
  timestamp: string;
}

export interface DeletionDetails {
  dispatches?: { id: string; trackingNumber: string; routeDate: string | null; createdAt: string; status: string | null; drivers: string | null }[];
  closures?: { id: string; closeDate: string }[];
  inventories?: { id: string; folio: string | null; date: string }[];
  income?: { count: number; total: number; date: string };
  lastEvent?: DeletionEvent;
  /** Los últimos movimientos, del más nuevo al más viejo (máx. 3). */
  recentEvents?: DeletionEvent[];
  devolutions?: { id: string; date: string; reason: string | null }[];
}

export interface DeletionRow {
  id: string;
  type: PackageType;
  trackingNumber: string;
  status: string | null;
  active: boolean;
  createdAt: string;
  consolidatedId: string | null;
  consNumber: string | null;
  subsidiaryId: string | null;
  subsidiaryName: string | null;
  /** 'tabla:acción' → cuántas filas. */
  counts: Record<string, number>;
  /** Resumen en llano: "1 salida · 4 eventos". */
  dependencies: string;
  blockedReason: string | null;
  details: DeletionDetails;
}

export interface DeletionPreview {
  searched: number;
  rows: DeletionRow[];
  notFound: string[];
  duplicated: { trackingNumber: string; count: number }[];
}

export interface DeletionResultItem {
  id: string;
  type: PackageType;
  trackingNumber: string | null;
  ok: boolean;
  error?: string;
  logId?: string;
  summary?: DeletionSummary;
}

export interface DeletionSummary {
  counts: Record<string, number>;
  dependencies: string;
  annulledAmount: number;
}

export interface DeletionLogItem {
  id: string;
  packageType: PackageType;
  packageId: string;
  trackingNumber: string;
  consolidatedId: string | null;
  consNumber: string | null;
  subsidiaryId: string | null;
  subsidiaryName: string | null;
  reason: string;
  deletedById: string | null;
  deletedByName: string | null;
  summary: DeletionSummary;
  createdAt: string;
  /** Solo en el detalle: `{ 'tabla' | 'tabla:acción': filas[] }`. */
  snapshot?: Record<string, Record<string, unknown>[]>;
}

export interface DeletionHistory {
  items: DeletionLogItem[];
  total: number;
  page: number;
  limit: number;
  totals: { shipments: number; chargeShipments: number; annulledAmount: number };
}

/** Nombre en llano de cada tabla del respaldo (espejo de las reglas del backend). */
export const TABLE_LABELS: Record<string, string> = {
  shipment: "Paquete",
  charge_shipment: "Guía de carga",
  "devolution:delete": "Devoluciones deshechas",
  "package_dispatch_history:delete": "Salida a ruta",
  "package_dispatch_change:delete": "Cambios en salida",
  "shipment_remittance:delete": "Remisiones",
  "route_closure_package:delete": "Cierre de ruta",
  "route_closure_manual_status:delete": "Estatus manual de cierre",
  "route_closure_pod_packages:delete": "POD de cierre",
  "route_closure_returned_packages:delete": "Devueltos en cierre",
  "shipment_status:delete": "Eventos",
  "inventory_shipment:delete": "Inventarios",
  "inventory_charge_shipments:delete": "Inventarios",
  "daily_ld:delete": "LD diario",
  "for-pick-up:delete": "Para recolección",
  "package_transfer:delete": "Traspasos",
  "warehouse_delivery:delete": "Entregas en bodega",
  "tracking_sync_observation:delete": "Observaciones de rastreo",
  "tracking_sync_income_observation:delete": "Observaciones de ingreso",
  "payment:delete": "Pagos",
  "income:annul": "Ingreso anulado",
};

export async function previewDeletion(body: {
  trackingNumbers: string;
  type: PackageTypeFilter;
  subsidiaryId?: string | null;
}): Promise<DeletionPreview> {
  const { data } = await axiosConfig.post("/package-deletion/preview", body);
  return data;
}

export async function executeDeletion(body: {
  items: { type: PackageType; id: string }[];
  reason: string;
}): Promise<{ deleted: number; total: number; results: DeletionResultItem[] }> {
  const { data } = await axiosConfig.post("/package-deletion/execute", body, { timeout: 5 * 60_000 });
  return data;
}

export async function getDeletionHistory(params: { from?: string; to?: string; q?: string; page?: number; limit?: number }): Promise<DeletionHistory> {
  const { data } = await axiosConfig.get("/package-deletion/history", { params });
  return data;
}

export async function getDeletionHistoryItem(id: string): Promise<DeletionLogItem> {
  const { data } = await axiosConfig.get(`/package-deletion/history/${id}`);
  return data;
}
