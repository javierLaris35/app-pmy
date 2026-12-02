import { axiosConfig } from "../axios-config";

/** Corrección de paquetes mal subidos de un consolidado (solo superadmin). */

export const CORRECTION_TIMEOUT_MS = 2 * 60_000;

export type CorrectableField =
  | "recipientName"
  | "recipientAddress"
  | "recipientCity"
  | "recipientZip"
  | "recipientPhone";

/** Etiquetas en español (espejo del backend). */
export const FIELD_LABELS: Record<CorrectableField, string> = {
  recipientName: "Nombre",
  recipientAddress: "Dirección",
  recipientCity: "Ciudad",
  recipientZip: "CP",
  recipientPhone: "Teléfono",
};

export interface CorrectionRow {
  id: string;
  trackingNumber: string;
  recipientName: string;
  recipientAddress: string;
  recipientCity: string;
  recipientZip: string;
  recipientPhone: string;
  status: string;
  missingFields: CorrectableField[];
}

export interface CorrectionByCons {
  consNumber: string;
  subsidiaryId: string | null;
  totalPackages: number;
  missingPackages: number;
  rows: CorrectionRow[];
}

export interface FieldChange {
  old: string;
  new: string;
}

export interface CorrectionChange {
  id: string;
  trackingNumber: string;
  recipientName: string;
  fields: Partial<Record<CorrectableField, FieldChange>>;
}

export interface CorrectionPlan {
  consNumber: string;
  subsidiaryId: string | null;
  totalPackages: number;
  matchedCount: number;
  changedCount: number;
  countsByField: Partial<Record<CorrectableField, number>>;
  changes: CorrectionChange[];
  unmatchedCount: number;
  unmatched: string[];
  overwrite: boolean;
}

export interface CorrectionApplyResult {
  consNumber: string;
  updated: number;
  countsByField: Partial<Record<CorrectableField, number>>;
  unmatchedCount: number;
}

/** Paquetes del consolidado + campos faltantes. */
export async function getCorrectionByCons(
  subsidiaryId: string,
  consNumber: string,
): Promise<CorrectionByCons> {
  const response = await axiosConfig.get<CorrectionByCons>("/shipments/correction/by-cons", {
    params: { subsidiaryId, consNumber },
  });
  return response.data;
}

function buildForm(file: File, subsidiaryId: string, consNumber: string, overwrite: boolean): FormData {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("subsidiaryId", subsidiaryId);
  formData.append("consNumber", consNumber);
  formData.append("overwrite", String(overwrite));
  return formData;
}

/** Vista previa del diff al re-subir el Excel (no persiste). */
export async function previewCorrection(
  file: File,
  subsidiaryId: string,
  consNumber: string,
  overwrite: boolean,
): Promise<CorrectionPlan> {
  const response = await axiosConfig.post<CorrectionPlan>(
    "/shipments/correction/preview",
    buildForm(file, subsidiaryId, consNumber, overwrite),
    { headers: { "Content-Type": "multipart/form-data" }, timeout: CORRECTION_TIMEOUT_MS },
  );
  return response.data;
}

/** Aplica el diff: actualiza solo las columnas detectadas. */
export async function applyCorrection(
  file: File,
  subsidiaryId: string,
  consNumber: string,
  overwrite: boolean,
): Promise<CorrectionApplyResult> {
  const response = await axiosConfig.post<CorrectionApplyResult>(
    "/shipments/correction/apply",
    buildForm(file, subsidiaryId, consNumber, overwrite),
    { headers: { "Content-Type": "multipart/form-data" }, timeout: CORRECTION_TIMEOUT_MS },
  );
  return response.data;
}
