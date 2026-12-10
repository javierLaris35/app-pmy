import { axiosConfig } from "../axios-config";

export type ApprovalType =
  | "delete_consolidado"
  | "delete_route_dispatch"
  | "change_subsidiary_consolidado"
  | "change_date_consolidado"
  | "change_type_consolidado"
  | "undo_devolution";

/** Acciones sobre consolidado (borrar / cambiar sucursal / cambiar fecha). El cambio de tipo tiene su propio diálogo. */
export type ConsolidatedActionType = Extract<
  ApprovalType,
  "delete_consolidado" | "change_subsidiary_consolidado" | "change_date_consolidado"
>;

export interface ConsolidatedActionPayload {
  newSubsidiaryId?: string;
  newDate?: string; // yyyy-MM-dd
  /** Cambio de tipo */
  toType?: "carga" | "paquete";
  trackingNumbers?: string[];
  targetConsolidatedId?: string;
  destConsNumber?: string;
  isHalfTon?: boolean;
  /** Borrar: qué pasa con cada devolución activa (mover a donde vive la guía o borrarla). */
  devolutions?: Record<string, DevolutionResolution>;
}

/** Fila `consolidated` con el mismo número y sucursal (Datos técnicos, superadmin). */
export interface ConsolidatedFamilyRow {
  id: string;
  consNumber: string;
  type: string | null;
  carrier: string | null;
  date: string;
  createdAt: string;
  active: boolean;
  shipments: number;
  chargeShipments: number;
  isTarget: boolean;
}

export async function getConsolidatedFamily(consolidatedId: string): Promise<ConsolidatedFamilyRow[]> {
  const { data } = await axiosConfig.get(`/approvals/consolidated/${consolidatedId}/family`);
  return data;
}

/** Guías del consolidado para el diálogo "Cambiar tipo". */
export interface ConsolidatedTypeOptions {
  consNumber: string;
  subsidiaryId: string;
  packages: { trackingNumber: string; status: string | null }[];
  charges: { trackingNumber: string; status: string | null }[];
  hasCharge: boolean;
  isHalfTon: boolean | null;
}

export interface ConsolidatedPlanSummary {
  consolidated: number;
  shipments: number;
  chargeShipments: number;
  charges: number;
  devolutions: number;
  incomesAnnulled: number;
  incomesMoved: number;
  incomesRecosted: number;
  incomesRedated: number;
  converted?: number;
  incomesCreated?: number;
  amountBefore: number;
  amountAfter: number;
}

/** Consolidado activo donde vive hoy la guía de una devolución (a donde se puede mover). */
export interface DevolutionDestination {
  consolidatedId: string;
  consNumber: string;
  date: string | null;
  subsidiaryId: string | null;
  kind: "shipment" | "charge_shipment";
  packageId: string;
}

/** Devolución activa de una guía que se va a borrar: se mueve o se borra (con copia). */
export interface ActiveDevolution {
  id: string;
  trackingNumber: string;
  date: string | null;
  reason: string | null;
  options: DevolutionDestination[];
  /** consolidatedId sugerido; null = la guía ya no existe en ningún activo (solo se puede borrar). */
  suggested: string | null;
}

export type DevolutionResolution = { action: "move"; consolidatedId: string } | { action: "delete" };

/** Borrado definitivo de un consolidado: qué se borra, qué se conserva y si algo lo bloquea. */
export interface ConsolidatedDeletionPreview {
  consolidatedId: string;
  consNumber: string;
  subsidiaryId: string | null;
  subsidiaryName: string | null;
  date: string | null;
  counts: {
    shipments: number; chargeShipments: number; charges: number; events: number; inventories: number;
    dispatched: number; incomes: number; annulledAmount: number; activeDevolutions: number; others: number;
  };
  blocked: string | null;
  warnings: string[];
  deleted: string[];
  kept: string[];
  devolutions: ActiveDevolution[];
}

export interface ApprovalImpact {
  type: ApprovalType;
  targetId: string;
  label: string;
  createdByName?: string;
  subsidiaryId?: string | null;
  counts: {
    shipments: number;
    charges: number;
    enRuta: number;
    withIncome: number;
    withRoute?: number;
    devoluciones?: number;
    hasRouteClosure?: boolean;
  };
  approver?: { id: string; name: string } | null;
  // Solo en acciones de consolidado:
  consNumber?: string;
  subsidiaryName?: string;
  summary?: ConsolidatedPlanSummary;
  warnings?: string[];
  /** Borrar: otros consolidados activos con el mismo número que NO se eliminan. */
  siblings?: { id: string; shipments: number; chargeShipments: number }[];
  change?: { from: string; to: string } | null;
  /** Borrar consolidado: borrado definitivo. */
  deletion?: ConsolidatedDeletionPreview;
  // Solo al deshacer una devolución:
  trackingNumber?: string;
  records?: { kind: "shipment" | "charge"; id: string; consNumber: string | null; currentStatus: string; toStatus: string; willRevert: boolean }[];
  incomes?: { id: string; cost: number }[];
}

export interface ApprovalRequestItem {
  id: string;
  type: ApprovalType;
  targetId: string;
  requestedByName: string | null;
  approverName: string | null;
  status: "pendiente" | "aprobado" | "rechazado";
  reason: string | null;
  impactSnapshot: ApprovalImpact | null;
  createdAt: string;
  justification?: string | null;
  payload?: ConsolidatedActionPayload | null;
  targetLabel?: string | null;
  approverId?: string | null;
  requestedById?: string | null;
  resolvedAt?: string | null;
  executedAt?: string | null;
  executionError?: string | null;
  resultSummary?: ConsolidatedPlanSummary | null;
}

/** Un registro cambiado por una acción autorizada (bitácora). */
export interface ConsolidatedChangeLogItem {
  id: string;
  approvalRequestId: string | null;
  action: ApprovalType;
  consNumber: string | null;
  entityType: "consolidated" | "shipment" | "charge_shipment" | "charge" | "income" | "devolution" | "payment" | "shipment_status" | "package_dispatch_history";
  entityId: string;
  trackingNumber: string | null;
  field: string;
  oldValue: string | null;
  newValue: string | null;
  userId: string | null;
  userName: string | null;
  createdAt: string;
}

export async function getApprovalImpact(
  type: ApprovalType,
  targetId: string,
  payload?: ConsolidatedActionPayload,
): Promise<ApprovalImpact> {
  const { data } = await axiosConfig.get("/approvals/impact", { params: { type, targetId, ...(payload ?? {}) } });
  return data;
}

/** Impacto con el cambio en el cuerpo (cambio de tipo: la lista de guías puede ser larga). */
export async function postApprovalImpact(
  type: ApprovalType,
  targetId: string,
  payload: ConsolidatedActionPayload,
): Promise<ApprovalImpact> {
  const { data } = await axiosConfig.post("/approvals/impact", { type, targetId, payload });
  return data;
}

export async function getConsolidatedTypeOptions(targetId: string): Promise<ConsolidatedTypeOptions> {
  const { data } = await axiosConfig.get(`/approvals/consolidated/${targetId}/type-options`);
  return data;
}

export async function requestApproval(
  type: ApprovalType,
  targetId: string,
  opts: { justification?: string; payload?: ConsolidatedActionPayload } = {},
): Promise<ApprovalRequestItem> {
  const { data } = await axiosConfig.post("/approvals", { type, targetId, ...opts });
  return data;
}

export async function getConsolidatedHistory(
  consNumber: string,
  subsidiaryId: string,
): Promise<{ requests: ApprovalRequestItem[]; changes: ConsolidatedChangeLogItem[] }> {
  const { data } = await axiosConfig.get("/approvals/history/consolidated", { params: { consNumber, subsidiaryId } });
  return data;
}

/** Texto en llano de cada tipo de solicitud. */
export const APPROVAL_TYPE_LABEL: Record<ApprovalType, string> = {
  delete_consolidado: "Eliminar consolidado",
  delete_route_dispatch: "Eliminar salida a ruta",
  change_subsidiary_consolidado: "Cambiar sucursal del consolidado",
  change_date_consolidado: "Cambiar fecha del consolidado",
  change_type_consolidado: "Cambiar tipo (paquete ↔ carga)",
  undo_devolution: "Deshacer devolución",
};

export async function getMyApprovals(): Promise<ApprovalRequestItem[]> {
  const { data } = await axiosConfig.get("/approvals/mine");
  return data;
}

export async function approveRequest(id: string): Promise<void> {
  await axiosConfig.post(`/approvals/${id}/approve`);
}

export async function rejectRequest(id: string, reason: string): Promise<void> {
  await axiosConfig.post(`/approvals/${id}/reject`, { reason });
}
