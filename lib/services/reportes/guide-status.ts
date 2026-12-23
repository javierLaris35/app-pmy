import { axiosConfig } from "@/lib/axios-config"
import type { GuideStatusReportData } from "@/lib/types/guide-status"

/** Último estatus, sucursal y responsables de una lista de guías. Solo lectura: no consulta FedEx ni DHL. */
export const fetchGuideStatusReport = async (trackingNumbers: string[]): Promise<GuideStatusReportData> => {
  const res = await axiosConfig.post<GuideStatusReportData>("package-dossier/status-report", { trackingNumbers })
  return res.data
}
